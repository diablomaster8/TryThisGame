#!/usr/bin/env node
/* global process, console */
/**
 * Offload remaining local Director / Local LLM asset packs to Google Drive (`gdrive` CLI)
 * and prune verified local copies to free disk space.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const LOCAL_LLM = 'C:\\Users\\Port-o-screen\\Documents\\ChatGPT\\Local LLM';
const DIRECTOR = path.join(LOCAL_LLM, 'Director');
const INDEX_PATH = path.join('tools', 'digi-assets', 'gdrive-archive-index.json');

const args = new Set(process.argv.slice(2));
const doUpload = args.has('--upload');
const doPrune = args.has('--prune-local');
const allCats = args.has('--all');
const directorOnly = args.has('--director-only');
const catArg = [...args].find((a) => a.startsWith('--category='))?.slice(11) ?? null;

function resolveGdrive() {
  if (process.env.GDRIVE_BIN) return process.env.GDRIVE_BIN;
  try {
    execFileSync(process.platform === 'win32' ? 'where.exe' : 'which', ['gdrive'], { stdio: 'ignore' });
    return 'gdrive';
  } catch {}
  const shimsDir = path.join(
    process.env.USERPROFILE || 'C:\\Users\\Port-o-screen',
    '.gemini',
    'antigravity',
    'plugin_cli_shims',
  );
  if (fs.existsSync(shimsDir)) {
    const dirs = fs
      .readdirSync(shimsDir)
      .map((d) => ({ d, m: fs.statSync(path.join(shimsDir, d)).mtimeMs }))
      .sort((a, b) => b.m - a.m);
    for (const { d } of dirs) {
      const cand = path.join(shimsDir, d, 'gdrive.cmd');
      if (fs.existsSync(cand)) return cand;
    }
  }
  return 'gdrive';
}

const GDRIVE_BIN = resolveGdrive();

function sleepMs(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function parseDriveId(out) {
  try {
    const j = JSON.parse(out);
    if (Array.isArray(j)) return j[0]?.id || null;
    if (j && j.id) return j.id;
  } catch {}
  const m = out.match(/\(ID:\s*([a-zA-Z0-9_-]+)\)/) || out.match(/\bid\s*[:=]\s*([a-zA-Z0-9_-]+)/i);
  return m ? m[1] : null;
}

function gdrive(cmdArgs) {
  const safeArgs =
    process.platform === 'win32'
      ? cmdArgs.map((a) => (/\s/.test(a) && !a.startsWith('"') ? `"${a}"` : a))
      : cmdArgs;
  let delay = 5000;
  for (let attempt = 0; attempt < 15; attempt++) {
    try {
      return execFileSync(GDRIVE_BIN, safeArgs, {
        encoding: 'utf8',
        shell: process.platform === 'win32',
        stdio: ['ignore', 'pipe', 'pipe'],
      }).trim();
    } catch (err) {
      const outStr = String(err.stdout || '').trim();
      if (outStr && parseDriveId(outStr)) return outStr;
      const msg = String(err.stderr || err.message || '');
      if (
        /RATE_LIMIT_EXCEEDED|rateLimitExceeded|HTTP response code (408|429|50[0234])|ECONNRESET|ETIMEDOUT|temporarily unavailable|context deadline exceeded/i.test(
          msg,
        )
      ) {
        console.warn(`Transient Drive API error; sleeping ${Math.round(delay / 1000)}s...`);
        sleepMs(delay);
        delay = Math.min(delay * 2, 120000);
        continue;
      }
      throw err;
    }
  }
  throw new Error('Exceeded Drive API rate-limit retries');
}

function ensureDriveFolder(name, parentId) {
  const q = ['readonly', 'search', '--name-contains', name, '--type', 'folder'];
  if (parentId) q.push('--parent-id', parentId);
  const out = gdrive([...q, '--json']);
  const rows = JSON.parse(out || '[]');
  const exact = rows.find((r) => r.name === name);
  if (exact) return exact.id;
  const mk = ['mutate', 'mkdir', name];
  if (parentId) mk.push('--parent', parentId);
  const id = parseDriveId(gdrive([...mk, '--json']));
  if (!id) throw new Error('Could not parse folder ID');
  return id;
}

function dirSize(p) {
  if (!fs.existsSync(p)) return 0;
  let total = 0;
  for (const e of fs.readdirSync(p, { withFileTypes: true })) {
    const fp = path.join(p, e.name);
    if (e.isDirectory()) total += dirSize(fp);
    else if (e.isFile()) total += fs.statSync(fp).size;
  }
  return total;
}

function listArchiveTargets() {
  const targets = [];
  if (fs.existsSync(DIRECTOR)) {
    const cats = new Map();
    for (const d of fs.readdirSync(DIRECTOR, { withFileTypes: true })) {
      if (!d.isDirectory()) continue;
      if (d.name === 'tide-preservation') {
        const subDirs = [];
        for (const sub of fs.readdirSync(path.join(DIRECTOR, d.name), { withFileTypes: true })) {
          if (sub.isDirectory()) subDirs.push(path.join(DIRECTOR, d.name, sub.name));
        }
        if (subDirs.length) cats.set('tide-preservation', subDirs);
        continue;
      }
      const cat = d.name.replace(/\d+$/, '');
      if (!cats.has(cat)) cats.set(cat, []);
      cats.get(cat).push(path.join(DIRECTOR, d.name));
    }
    for (const [cat, dirs] of cats) {
      const bytes = dirs.reduce((s, p) => s + dirSize(p), 0);
      targets.push({ category: cat, dirs, mb: Math.round(bytes / (1024 * 1024)) });
    }
  }
  if (!directorOnly) {
    for (const extra of ['Farm200', 'Farm200B', 'Farm200C', 'Blender200', 'PerfKit', 'TideLaunch']) {
      const p = path.join(LOCAL_LLM, extra);
      if (fs.existsSync(p)) {
        targets.push({ category: extra, dirs: [p], mb: Math.round(dirSize(p) / (1024 * 1024)) });
      }
    }
  }
  return targets.sort((a, b) => b.mb - a.mb);
}

const targets = listArchiveTargets();
if (!doUpload) {
  console.log('Google Drive offload plan (MB by category):');
  for (const t of targets) {
    if (t.mb < 5) continue;
    console.log(`  ${t.category.padEnd(22)} ${String(t.dirs.length).padStart(4)} dirs  ${String(t.mb).padStart(6)} MB`);
  }
  process.exit(0);
}

const selected = allCats || directorOnly ? targets : targets.filter((t) => t.category === catArg);
if (!selected.length) {
  console.error('No matching category found.');
  process.exit(1);
}

const index = fs.existsSync(INDEX_PATH)
  ? JSON.parse(fs.readFileSync(INDEX_PATH, 'utf8'))
  : { folders: {}, files: {} };
const rootId = ensureDriveFolder('TryThisGame-Assets');
index.folders.root = rootId;

for (const t of selected) {
  const catId = ensureDriveFolder(t.category, rootId);
  index.folders[t.category] = catId;
  for (const dir of t.dirs) {
    if (!fs.existsSync(dir)) continue;
    if (index.files[dir]?.driveId) {
      if (doPrune) fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
      continue;
    }
    const base = path.basename(dir);
    const tarPath = path.join(process.env.TEMP || '.', `${t.category}_${base}.tar`);
    try {
      execFileSync('tar', ['--exclude=*.log', '-cf', tarPath, '-C', path.dirname(dir), base], { stdio: 'inherit' });
    } catch {
      console.warn(`Skipping ${dir} (tar failed, e.g. locked file)`);
      try { if (fs.existsSync(tarPath)) fs.unlinkSync(tarPath); } catch {}
      continue;
    }
    const upId = parseDriveId(gdrive(['mutate', 'upload', tarPath, '--parent', catId, '--json']));
    try { fs.unlinkSync(tarPath); } catch {}
    if (!upId) throw new Error('Could not parse upload ID');
    index.files[dir] = { driveId: upId, name: `${t.category}_${base}.tar`, uploadedAt: new Date().toISOString() };
    fs.writeFileSync(INDEX_PATH, JSON.stringify(index, null, 2) + '\n');
    if (doPrune) {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
      console.log(`Offloaded & pruned: ${dir}`);
    } else {
      console.log(`Offloaded: ${dir} -> Drive ${upId}`);
    }
  }
}
