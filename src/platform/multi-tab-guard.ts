/**
 * Multi-user / multi-tab save write-fencing guard.
 *
 * When two browser tabs or two users sharing a device open the same save slot, an idle
 * autosave in the older tab must never silently overwrite the newer tab's progress. Each tab
 * gets a unique session ID and records a monotonic revision lease per slot key in
 * localStorage (`grove.lease.<slotKey>`). If another tab writes a strictly newer revision,
 * stale writes are refused until this tab re-reads the slot (`claimSlotLease`).
 *
 * Pure browser-safe TypeScript: zero Three.js imports, never throws when storage or
 * BroadcastChannel is unavailable (Node/Vitest, Safari private mode, blocked site data).
 */
export interface SlotLease {
  owner: string;
  rev: number;
  atWallMs: number;
}

export interface SlotConflictEvent {
  key: string;
  owner: string;
  rev: number;
}

const LEASE_PREFIX = 'grove.lease.';
const CHANNEL_NAME = 'grove-multi-tab';

function makeTabId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `tab-${crypto.randomUUID()}`;
    }
  } catch {
    // Fall through to time/counter fallback.
  }
  return `tab-${Date.now().toString(36)}-${Math.floor(Math.random() * 1_000_000).toString(36)}`;
}

let tabId = makeTabId();
const knownRev = new Map<string, number>();

export function tabSessionId(): string {
  return tabId;
}

function leaseKey(slotKey: string): string {
  return `${LEASE_PREFIX}${slotKey}`;
}

function readLease(slotKey: string): SlotLease | null {
  try {
    const raw = localStorage.getItem(leaseKey(slotKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SlotLease> | null;
    if (
      !parsed ||
      typeof parsed.owner !== 'string' ||
      typeof parsed.rev !== 'number' ||
      !Number.isFinite(parsed.rev)
    ) {
      return null;
    }
    return {
      owner: parsed.owner,
      rev: parsed.rev,
      atWallMs: typeof parsed.atWallMs === 'number' ? parsed.atWallMs : 0,
    };
  } catch {
    return null;
  }
}

function writeLease(slotKey: string, lease: SlotLease): void {
  try {
    localStorage.setItem(leaseKey(slotKey), JSON.stringify(lease));
  } catch {
    // Quota or blocked storage: write fencing degrades gracefully.
  }
}

function broadcastWrite(info: SlotConflictEvent): void {
  try {
    if (typeof BroadcastChannel !== 'function') return;
    const ch = new BroadcastChannel(CHANNEL_NAME);
    ch.postMessage({ type: 'slot-write', ...info });
    ch.close();
  } catch {
    // Unsupported or restricted context.
  }
}

/** Record the slot's current revision as known to this tab and claim ownership when safe. */
export function claimSlotLease(slotKey: string): number {
  const existing = readLease(slotKey);
  const rev = existing ? existing.rev : 0;
  knownRev.set(slotKey, rev);
  if (!existing || existing.owner === tabId) {
    writeLease(slotKey, { owner: tabId, rev, atWallMs: Date.now() });
  }
  return rev;
}

/** True unless another tab has written a strictly newer revision since this tab claimed/wrote. */
export function canWriteSlot(slotKey: string): boolean {
  const existing = readLease(slotKey);
  if (!existing || existing.owner === tabId) return true;
  const mine = knownRev.get(slotKey) ?? 0;
  return existing.rev <= mine;
}

/** True when another tab has superseded this tab's copy of `slotKey`. */
export function isSlotSuperseded(slotKey: string): boolean {
  return !canWriteSlot(slotKey);
}

/** Bump the monotonic revision after a successful save write and notify sibling tabs. */
export function noteSlotWrite(slotKey: string): number {
  const existing = readLease(slotKey);
  const nextRev = Math.max(existing?.rev ?? 0, knownRev.get(slotKey) ?? 0) + 1;
  knownRev.set(slotKey, nextRev);
  writeLease(slotKey, { owner: tabId, rev: nextRev, atWallMs: Date.now() });
  broadcastWrite({ key: slotKey, owner: tabId, rev: nextRev });
  return nextRev;
}

/** Drop the lease if this tab owns it, and clear this tab's remembered revision. */
export function releaseSlotLease(slotKey: string): void {
  knownRev.delete(slotKey);
  const existing = readLease(slotKey);
  if (existing && existing.owner !== tabId) return;
  try {
    localStorage.removeItem(leaseKey(slotKey));
  } catch {
    // Blocked storage: nothing to release.
  }
}

/** Subscribe to external tab writes affecting any slot key. Returns an unsubscribe callback. */
export function onSlotConflict(fn: (info: SlotConflictEvent) => void): () => void {
  const cleanups: Array<() => void> = [];
  try {
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      const onStorage = (e: StorageEvent): void => {
        if (!e.key || !e.key.startsWith(LEASE_PREFIX) || !e.newValue) return;
        try {
          const parsed = JSON.parse(e.newValue) as Partial<SlotLease>;
          if (
            typeof parsed.owner === 'string' &&
            parsed.owner !== tabId &&
            typeof parsed.rev === 'number'
          ) {
            fn({
              key: e.key.slice(LEASE_PREFIX.length),
              owner: parsed.owner,
              rev: parsed.rev,
            });
          }
        } catch {
          // Ignore malformed lease payloads.
        }
      };
      window.addEventListener('storage', onStorage);
      cleanups.push(() => window.removeEventListener('storage', onStorage));
    }
  } catch {
    // Ignore non-browser globals.
  }
  try {
    if (typeof BroadcastChannel === 'function') {
      const ch = new BroadcastChannel(CHANNEL_NAME);
      const onMsg = (e: MessageEvent): void => {
        const d = e.data as Partial<SlotConflictEvent & { type: string }> | null;
        if (
          d?.type === 'slot-write' &&
          typeof d.key === 'string' &&
          typeof d.owner === 'string' &&
          d.owner !== tabId &&
          typeof d.rev === 'number'
        ) {
          fn({ key: d.key, owner: d.owner, rev: d.rev });
        }
      };
      ch.addEventListener('message', onMsg);
      cleanups.push(() => {
        ch.removeEventListener('message', onMsg);
        ch.close();
      });
    }
  } catch {
    // Unsupported context.
  }
  return () => {
    for (const stop of cleanups) stop();
  };
}

/** Test-only helper to simulate multiple distinct tabs inside a single Node process. */
export function resetMultiTabGuardForTests(newTabId?: string): void {
  tabId = newTabId ?? makeTabId();
  knownRev.clear();
}
