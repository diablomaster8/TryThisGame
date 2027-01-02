import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

/**
 * TECH-43: `public/sw.js` run against a hand-made ServiceWorkerGlobalScope (Node already has
 * Request, Response and URL). The fakes keep only what the worker touches: a Map-backed
 * CacheStorage, a fetch spy, and events that record `respondWith` and `waitUntil`.
 */
const ORIGIN = 'https://grove.test';
const SRC = readFileSync(join(__dirname, '..', '..', 'public', 'sw.js'), 'utf8').replaceAll(
  '__GROVE_BUILD_ID__',
  'new',
);
const HASHED_URL = `${ORIGIN}/assets/index-B2x9fQ1a.js`;

const urlOf = (r: Request | string): string =>
  typeof r === 'string' ? new URL(r, `${ORIGIN}/`).href : r.url;

class FakeCache {
  readonly store = new Map<string, Response>();
  match(r: Request | string): Promise<Response | undefined> {
    return Promise.resolve(this.store.get(urlOf(r))?.clone());
  }
  put(r: Request | string, res: Response): Promise<void> {
    this.store.set(urlOf(r), res);
    return Promise.resolve();
  }
  addAll(rs: Request[]): Promise<void> {
    for (const r of rs) this.store.set(urlOf(r), new Response('shell'));
    return Promise.resolve();
  }
  keys(): Promise<Request[]> {
    return Promise.resolve([...this.store.keys()].map((u) => new Request(u)));
  }
}

function boot(
  opts: { active?: boolean; network?: (req: Request) => Promise<Response>; src?: string } = {},
) {
  const caches = new Map<string, FakeCache>();
  const storage = {
    open: (n: string) => {
      if (!caches.has(n)) caches.set(n, new FakeCache());
      return Promise.resolve(caches.get(n)!);
    },
    keys: () => Promise.resolve([...caches.keys()]),
    delete: (n: string) => Promise.resolve(caches.delete(n)),
  };
  const listeners = new Map<string, (e: unknown) => void>();
  const self = {
    location: { origin: ORIGIN },
    registration: { active: opts.active ? {} : null },
    skipWaiting: vi.fn(() => Promise.resolve()),
    clients: { claim: vi.fn(() => Promise.resolve()) },
    addEventListener: (type: string, fn: (e: unknown) => void) => listeners.set(type, fn),
  };
  const fetch = vi.fn(
    (r: Request | string) =>
      opts.network?.(typeof r === 'string' ? new Request(r) : r) ??
      Promise.resolve(new Response('net')),
  );
  // A worker resolves relative URLs against its own location; Node's Request needs a base.
  class ScopedRequest extends Request {
    constructor(url: string, init?: RequestInit) {
      super(new URL(url, `${ORIGIN}/`).href, init);
    }
  }
  new Function('self', 'caches', 'fetch', 'Request', opts.src ?? SRC)(
    self,
    storage,
    fetch,
    ScopedRequest,
  );

  /** Fires one event; resolves once every waitUntil and respondWith promise has settled. */
  async function fire(type: string, extra: Record<string, unknown> = {}) {
    const waits: Promise<unknown>[] = [];
    let response: Promise<Response> | undefined;
    listeners.get(type)!({
      ...extra,
      waitUntil: (p: Promise<unknown>) => waits.push(p),
      respondWith: (p: Promise<Response>) => (response = p),
    });
    const res = response ? await response : undefined;
    await Promise.allSettled(waits);
    return res;
  }
  const get = (url: string, init: RequestInit = {}, mode = 'no-cors') => {
    const request = new Request(url, init);
    Object.defineProperty(request, 'mode', { value: mode });
    return fire('fetch', { request });
  };
  return { caches, self, fetch, fire, get };
}

describe('service worker (TECH-43)', () => {
  it('names its cache after the build and takes over at once only as the first worker', async () => {
    const first = boot();
    await first.fire('install');
    expect([...first.caches.keys()]).toEqual(['grove-new']);
    expect(first.caches.get('grove-new')!.store.has(`${ORIGIN}/index.html`)).toBe(true);
    expect(first.self.skipWaiting).toHaveBeenCalledTimes(1);

    const update = boot({ active: true });
    await update.fire('install');
    expect(update.self.skipWaiting).not.toHaveBeenCalled();
    await update.fire('message', { data: { type: 'skip-waiting' } });
    expect(update.self.skipWaiting).toHaveBeenCalledTimes(1);
  });

  it('serves navigations network first, and the cached shell only when offline', async () => {
    let online = true;
    const sw = boot({
      network: () =>
        online ? Promise.resolve(new Response('fresh')) : Promise.reject(new Error()),
    });
    await sw.fire('install');
    expect(await (await sw.get(`${ORIGIN}/`, {}, 'navigate'))!.text()).toBe('fresh');
    online = false;
    const offline = await sw.get(`${ORIGIN}/?debug`, {}, 'navigate');
    expect(await offline!.text()).toBe('shell');
  });

  it('answers a slow navigation from the held page, and stores the late one', async () => {
    vi.useFakeTimers();
    try {
      let answer: (r: Response) => void = () => undefined;
      const sw = boot({ network: () => new Promise<Response>((r) => (answer = r)) });
      await sw.fire('install');
      const pending = sw.get(`${ORIGIN}/`, {}, 'navigate');
      await vi.advanceTimersByTimeAsync(2600);
      answer(new Response('late'));
      expect(await (await pending)!.text()).toBe('shell');
      const stored = await sw.caches.get('grove-new')!.match(`${ORIGIN}/`);
      expect(await stored!.text()).toBe('late');
    } finally {
      vi.useRealTimers();
    }
  });

  it('serves hashed chunks cache first, without touching the network', async () => {
    const sw = boot();
    const cache = new FakeCache();
    await cache.put(HASHED_URL, new Response('cached chunk'));
    sw.caches.set('grove-new', cache);
    const res = await sw.get(HASHED_URL);
    expect(await res!.text()).toBe('cached chunk');
    expect(sw.fetch).not.toHaveBeenCalled();
  });

  it('cuts range requests from a whole cached file, else passes them to the network', async () => {
    // TECH-20: a clip kept for offline play is answered with a 206 slice of the cached body.
    const sw = boot();
    await sw.fire('install');
    sw.caches.get('grove-new')!.store.set(`${ORIGIN}/audio/a.mp3`, new Response('0123456789'));
    const part = await sw.get(`${ORIGIN}/audio/a.mp3`, { headers: { range: 'bytes=2-5' } });
    expect(part?.status).toBe(206);
    expect(part?.headers.get('Content-Range')).toBe('bytes 2-5/10');
    expect(await part?.text()).toBe('2345');
    const net = await sw.get(`${ORIGIN}/music/theme.ogg`, { headers: { range: 'bytes=0-' } });
    expect(await net?.text()).toBe('net');
    expect(sw.caches.get('grove-new')!.store.has(`${ORIGIN}/music/theme.ogg`)).toBe(false);
  });

  it('leaves other origins and non-GETs to the browser', async () => {
    const sw = boot();
    expect(await sw.get('https://elsewhere.test/a.js')).toBe(undefined);
    expect(await sw.get(`${ORIGIN}/x`, { method: 'POST' })).toBe(undefined);
    expect(sw.fetch).not.toHaveBeenCalled();
  });

  it('never stores a partial (206) answer', async () => {
    const sw = boot({ network: () => Promise.resolve(new Response('part', { status: 206 })) });
    await sw.get(HASHED_URL);
    expect(sw.caches.get('grove-new')?.store.has(HASHED_URL)).toBe(false);
  });

  it('carries hashed chunks over from the old cache, drops it, and spares foreign caches', async () => {
    const sw = boot({ active: true });
    const old = new FakeCache();
    await old.put(HASHED_URL, new Response('old chunk'));
    await old.put(`${ORIGIN}/index.html`, new Response('old shell'));
    sw.caches.set('grove-old', old);
    sw.caches.set('someone-else', new FakeCache());
    await sw.fire('activate');
    expect([...sw.caches.keys()].sort()).toEqual(['grove-new', 'someone-else']);
    const now = sw.caches.get('grove-new')!;
    expect(await (await now.match(HASHED_URL))!.text()).toBe('old chunk');
    expect(now.store.has(`${ORIGIN}/index.html`)).toBe(false);
    expect(sw.self.clients.claim).toHaveBeenCalled();
  });

  it('carries over only the chunks the new build still has', async () => {
    // As the `sw-build-id` plugin writes it in: this build's files under assets/.
    const src = SRC.replace(
      '/*__GROVE_BUILD_FILES__*/ null',
      JSON.stringify(['assets/index-B2x9fQ1a.js']),
    );
    const sw = boot({ active: true, src });
    const old = new FakeCache();
    const gone = `${ORIGIN}/TryThisGame/assets/hud-Zz9yX8wV.js`;
    const font = `${ORIGIN}/assets/noto-sans-jp-12-400-normal-Ab12Cd34.woff2`;
    await old.put(HASHED_URL, new Response('kept chunk'));
    await old.put(gone, new Response('replaced chunk'));
    await old.put(font, new Response('font slice'));
    sw.caches.set('grove-old', old);
    await sw.fire('activate');
    const now = sw.caches.get('grove-new')!;
    expect(await (await now.match(HASHED_URL))!.text()).toBe('kept chunk');
    expect(now.store.has(gone)).toBe(false);
    // Font slices are never listed and always carried over.
    expect(now.store.has(font)).toBe(true);
    expect([...sw.caches.keys()]).toEqual(['grove-new']);
  });

  it('caches digi-sfx clips and asset manifests via cache-urls while rejecting unallowed paths', async () => {
    const sw = boot();
    await sw.fire('install');
    const port = { postMessage: vi.fn() };
    await sw.fire('message', {
      data: {
        type: 'cache-urls',
        urls: [
          `${ORIGIN}/audio/digi-sfx/click.wav`,
          `${ORIGIN}/models/manifest.json`,
          `${ORIGIN}/models/props/manifest.json`,
          `${ORIGIN}/audio/digi-sfx/manifest.json`,
          `${ORIGIN}/secret/config.json`,
          'https://elsewhere.test/audio/digi-sfx/click.wav',
        ],
      },
      ports: [port],
    });
    const store = sw.caches.get('grove-new')!.store;
    expect(store.has(`${ORIGIN}/audio/digi-sfx/click.wav`)).toBe(true);
    expect(store.has(`${ORIGIN}/models/manifest.json`)).toBe(true);
    expect(store.has(`${ORIGIN}/models/props/manifest.json`)).toBe(true);
    expect(store.has(`${ORIGIN}/audio/digi-sfx/manifest.json`)).toBe(true);
    expect(store.has(`${ORIGIN}/secret/config.json`)).toBe(false);
    expect(store.has('https://elsewhere.test/audio/digi-sfx/click.wav')).toBe(false);
    expect(port.postMessage).toHaveBeenCalledWith({ type: 'cached', held: 4, of: 6 });
  });

  it('fetches cache-urls with bounded concurrency and answers has-urls for exact and stem matches', async () => {
    let inFlight = 0;
    let peak = 0;
    const sw = boot({
      network: async (req) => {
        inFlight++;
        peak = Math.max(peak, inFlight);
        await Promise.resolve();
        inFlight--;
        return new Response(`body:${req.url}`);
      },
    });
    await sw.fire('install');
    const urls = Array.from({ length: 12 }, (_, i) => `${ORIGIN}/assets/chunk${i}-Ab12Cd34.js`);
    const cachePort = { postMessage: vi.fn() };
    await sw.fire('message', { data: { type: 'cache-urls', urls }, ports: [cachePort] });
    expect(cachePort.postMessage).toHaveBeenCalledWith({ type: 'cached', held: 12, of: 12 });
    expect(peak).toBeGreaterThan(1);
    expect(peak).toBeLessThanOrEqual(6);

    const hasPort = { postMessage: vi.fn() };
    await sw.fire('message', {
      data: {
        type: 'has-urls',
        urls: [
          `${ORIGIN}/assets/chunk0-Ab12Cd34.js`,
          `${ORIGIN}/assets/chunk11-`,
          `${ORIGIN}/assets/missing-`,
          `${ORIGIN}/assets/missing-Ab12Cd34.js`,
        ],
      },
      ports: [hasPort],
    });
    expect(hasPort.postMessage).toHaveBeenCalledWith({
      type: 'has-urls',
      has: [true, true, false, false],
    });
  });

  it('falls back to the cached shell when navigation gets a 5xx server error', async () => {
    const sw = boot({
      network: () => Promise.resolve(new Response('bad gateway', { status: 502 })),
    });
    await sw.fire('install');
    const res = await sw.get(`${ORIGIN}/`, {}, 'navigate');
    expect(await res!.text()).toBe('shell');
  });

  it('carries over multiple hashed chunks from old caches in parallel on activate', async () => {
    const sw = boot({ active: true });
    const oldCache = new FakeCache();
    const urls = Array.from({ length: 10 }, (_, i) => `${ORIGIN}/assets/mod${i}-Ab12Cd34.js`);
    for (const u of urls) await oldCache.put(u, new Response(`body:${u}`));
    await oldCache.put(`${ORIGIN}/plain.txt`, new Response('skip-me'));
    sw.caches.set('grove-old', oldCache);
    await sw.fire('activate');
    const nextCache = sw.caches.get('grove-new')!;
    for (const u of urls) expect(nextCache.store.has(u)).toBe(true);
    expect(nextCache.store.has(`${ORIGIN}/plain.txt`)).toBe(false);
    expect(sw.caches.has('grove-old')).toBe(false);
  });

  it('reuses the opened cache handle across repeated fetch events', async () => {
    const caches = new Map<string, FakeCache>();
    const cache = new FakeCache();
    await cache.put(HASHED_URL, new Response('cached'));
    caches.set('grove-new', cache);
    const open = vi.fn((n: string) => {
      if (!caches.has(n)) caches.set(n, new FakeCache());
      return Promise.resolve(caches.get(n)!);
    });
    const listeners = new Map<string, (e: unknown) => void>();
    const self = {
      location: { origin: ORIGIN },
      registration: { active: null },
      skipWaiting: vi.fn(() => Promise.resolve()),
      clients: { claim: vi.fn(() => Promise.resolve()) },
      addEventListener: (type: string, fn: (e: unknown) => void) => listeners.set(type, fn),
    };
    const fetch = vi.fn(() => Promise.resolve(new Response('net')));
    class ScopedRequest extends Request {
      constructor(url: string, init?: RequestInit) {
        super(new URL(url, `${ORIGIN}/`).href, init);
      }
    }
    new Function('self', 'caches', 'fetch', 'Request', SRC)(
      self,
      {
        open,
        keys: () => Promise.resolve([...caches.keys()]),
        delete: (n: string) => Promise.resolve(caches.delete(n)),
      },
      fetch,
      ScopedRequest,
    );
    for (let i = 0; i < 5; i++) {
      let response: Promise<Response> | undefined;
      listeners.get('fetch')!({
        request: new Request(HASHED_URL),
        waitUntil: () => undefined,
        respondWith: (p: Promise<Response>) => (response = p),
      });
      await response;
    }
    expect(open).toHaveBeenCalledTimes(1);
  });
});
