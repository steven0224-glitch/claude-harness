#!/usr/bin/env node
/**
 * memory-bank summary backfill — parallel, DB-safe, non-self-feeding.
 *
 * Why this exists (2026-07-29):
 *   `index-cli.js repair` -> `verify.js repairIndex(issues)` takes NO concurrency
 *   parameter; its `for (const conversationPath of toReindex)` loop awaits one
 *   `summarizeConversation()` (an LLM call) at a time. `--concurrency 8` is silently
 *   ignored.
 *
 *   repairIndex ALSO re-generates embeddings and re-inserts every exchange
 *   (verify.js:129-133). That is pure waste for a summary backfill — summaries are
 *   stored as `<conversation>-summary.txt` on disk, never in the DB (the exchanges
 *   table has no summary column). Worse, those re-inserts go through
 *   db.js:441 `exchange.codingAgent || 'claude-code'`, and indexer/verify never set
 *   codingAgent — so every re-indexed desktop conversation gets relabeled to
 *   'claude-code', destroying cross-PC attribution. Measured damage: 3,984 rows.
 *
 *   This caller does the summary work only: parse -> summarize -> write .txt.
 *   No embeddings, no DB writes, therefore no label corruption at all.
 *
 * Self-feeding fix (2026-07-29, second pass):
 *   The summarizer calls `@anthropic-ai/claude-agent-sdk` `query()`, which persists
 *   a transcript under `~/.claude/projects/<cwd-slug>/` per call (dist/llm.js:6).
 *   Long conversations are chunked 8-at-a-time plus a synthesis call
 *   (summarizer.js:130) — a 100-exchange conversation costs 14 transcripts.
 *   Those get archived and looked like "unsummarized conversations" to v1 of this
 *   script, which then summarized them, generating more. Measured: 515 summaries
 *   written, backlog grew 11,572 -> 12,899.
 *
 *   Two independent defenses, mirroring what sync.js already does and this script
 *   did not:
 *     (1) cwd isolation — chdir to a dedicated directory so our own transcripts
 *         land in one predictable project slug, and register that slug in
 *         conversation-index/exclude.txt so sync.js:82 never archives them.
 *     (2) marker filter — skip any conversation containing SUMMARIZER_CONTEXT_MARKER
 *         (constants.js:6), exactly like sync.js:106 `!shouldSkipConversation(...)`.
 *         This also cleans up the transcripts already archived before fix (1).
 *   Plus `archiveFileExists()` instead of `fs.existsSync()` so a compressed
 *   `-summary.txt.zst` is not mistaken for a missing summary.
 *
 * Lives outside plugins/memory-bank/ on purpose: dist/ is git-tracked and reverts
 * on reinstall. Only coupling is the dist/*.js import paths below.
 *
 * Usage:
 *   node memory-bank-summary-backfill.mjs [--concurrency N] [--limit N] [--dry-run]
 */

import fs from 'fs';
import path from 'path';
import os from 'os';
import { pathToFileURL } from 'url';

const PLUGIN = path.join(os.homedir(), '.claude', 'plugins', 'memory-bank', 'dist');
const imp = (f) => import(pathToFileURL(path.join(PLUGIN, f)).href);

function arg(name, dflt) {
  const i = process.argv.indexOf(name);
  if (i === -1 || !process.argv[i + 1]) return dflt;
  const v = parseInt(process.argv[i + 1], 10);
  return Number.isFinite(v) ? v : dflt;
}

const CONCURRENCY = Math.max(1, Math.min(16, arg('--concurrency', 4)));
const LIMIT = arg('--limit', 0);
const DRY = process.argv.includes('--dry-run');

// --- singleton lock: same path the sync wrapper uses, so the two never overlap ---
const lockDir = path.join(os.homedir(), '.claude', 'run-locks', 'memory-bank-summary.lock');
function acquireLock() {
  try {
    fs.mkdirSync(lockDir, { recursive: false });
  } catch {
    let holder = NaN;
    try { holder = parseInt(fs.readFileSync(path.join(lockDir, 'pid'), 'utf8').trim(), 10); } catch {}
    const alive = Number.isFinite(holder) && (() => {
      try { process.kill(holder, 0); return true; } catch (e) { return !!e && e.code === 'EPERM'; }
    })();
    if (alive) return false;
    try { fs.rmSync(lockDir, { recursive: true, force: true }); fs.mkdirSync(lockDir, { recursive: false }); }
    catch { return false; }
  }
  try { fs.writeFileSync(path.join(lockDir, 'pid'), String(process.pid)); } catch {}
  return true;
}

// --- fix (1): cwd isolation -------------------------------------------------
// Claude Code names a project dir by replacing every non-alphanumeric char in the
// cwd with '-'. Verified against two live slugs on this machine:
//   C:\Users\<laptop-user>\OneDrive\문서\Claude_backup
//     -> C--Users-<laptop-user>-OneDrive----Claude-backup
//   C:\Users\<laptop-user>\.claude_real\plugins\memory-bank
//     -> C--Users-<laptop-user>--claude-real-plugins-memory-bank
function slugForCwd(cwd) {
  return cwd.replace(/[^A-Za-z0-9]/g, '-');
}

function isolateCwd() {
  const dir = path.join(os.homedir(), '.claude', 'summary-backfill-cwd');
  fs.mkdirSync(dir, { recursive: true });
  process.chdir(dir);
  // The slug must come from the REAL path, not process.cwd(). ~/.claude is an NTFS
  // junction to .claude_real on this box; process.cwd() keeps the junction path but
  // the agent SDK records the resolved one. Measured 2026-07-29 with a one-call probe:
  //   process.cwd()      C:\Users\<laptop-user>\.claude\summary-backfill-cwd
  //   fs.realpathSync()  C:\Users\<laptop-user>\.claude_real\summary-backfill-cwd
  //   dir created        C--Users-<laptop-user>--claude-real-summary-backfill-cwd  <- realpath
  let real = process.cwd();
  try { real = fs.realpathSync(dir); } catch {}
  return { cwd: process.cwd(), real, slug: slugForCwd(real) };
}

function registerExcludedSlug(slug, getIndexDir) {
  const notes = [];
  if (process.env.CONVERSATION_SEARCH_EXCLUDE_PROJECTS) {
    notes.push(
      'WARNING: CONVERSATION_SEARCH_EXCLUDE_PROJECTS is set — it overrides exclude.txt ' +
      '(paths.js:128). Add "' + slug + '" to that env var or unset it, or our own ' +
      'transcripts will be archived again.'
    );
  }
  const file = path.join(getIndexDir(), 'exclude.txt');
  let lines = [];
  try { lines = fs.readFileSync(file, 'utf-8').split('\n').map((l) => l.trim()); } catch {}
  if (lines.includes(slug)) {
    notes.push(`exclude.txt already lists ${slug}`);
    return notes;
  }
  const header = fs.existsSync(file)
    ? ''
    : '# Project dirs excluded from archiving/indexing (paths.js getExcludedProjects)\n';
  fs.appendFileSync(
    file,
    `${header}# summary-backfill self-transcripts — added ${new Date().toISOString().slice(0, 10)}\n${slug}\n`,
    'utf-8'
  );
  notes.push(`exclude.txt += ${slug}  (${file})`);
  return notes;
}

// --- fix (2): summarizer-marker filter, mirroring sync.js shouldSkipConversation
// Cheap pre-filter: the marker sits in the first user message of a summarizer
// session, i.e. at the top of the file. Reading a 128 KiB head catches it without
// pulling multi-MB transcripts into memory. The worker re-checks authoritatively
// on the full (possibly compressed) file before spending an LLM call.
const HEAD_BYTES = 128 * 1024;

function headOfFile(file) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const buf = Buffer.alloc(HEAD_BYTES);
    const n = fs.readSync(fd, buf, 0, HEAD_BYTES, 0);
    return buf.subarray(0, n).toString('utf-8');
  } catch {
    return null;
  } finally {
    if (fd !== undefined) { try { fs.closeSync(fd); } catch {} }
  }
}

function makeSkipCheck(markers, readArchiveFile) {
  // Fast: plain-file head scan. Returns true only on a positive hit.
  const fast = (file) => {
    const head = headOfFile(file);
    if (head === null) return false; // compressed or unreadable — let the slow path decide
    return markers.some((m) => head.includes(m));
  };
  // Authoritative: whole file, transparently decompressing .zst.
  const full = (file) => {
    try {
      const content = readArchiveFile(file);
      return markers.some((m) => content.includes(m));
    } catch {
      return false; // unreadable — same as sync.js: don't skip
    }
  };
  return { fast, full };
}

function findPending(archiveDir, excludedProjects, archiveFileExists, skip) {
  const out = [];
  const stats = { excludedProject: 0, markerFast: 0 };
  for (const project of fs.readdirSync(archiveDir)) {
    if (excludedProjects.includes(project)) { stats.excludedProject++; continue; }
    const pdir = path.join(archiveDir, project);
    let st;
    try { st = fs.statSync(pdir); } catch { continue; }
    if (!st.isDirectory()) continue;
    for (const f of fs.readdirSync(pdir)) {
      if (!f.endsWith('.jsonl')) continue;
      const jsonl = path.join(pdir, f);
      const summary = jsonl.replace(/\.jsonl$/, '-summary.txt');
      if (archiveFileExists(summary)) continue;
      if (skip.fast(jsonl)) { stats.markerFast++; continue; }
      out.push({ jsonl, summary, project });
    }
  }
  return { pending: out, stats };
}

async function main() {
  if (!acquireLock()) {
    console.log('Another summary backfill is running — skip (singleton lock).');
    process.exit(0);
  }
  process.on('exit', () => { try { fs.rmSync(lockDir, { recursive: true, force: true }); } catch {} });

  const { getArchiveDir, getIndexDir, getExcludedProjects } = await imp('paths.js');
  const { archiveFileExists, readArchiveFile } = await imp('archive-io.js');
  const { SUMMARIZER_CONTEXT_MARKER } = await imp('constants.js');
  const { parseConversation } = await imp('parser.js');
  const { summarizeConversation } = await imp('summarizer.js');

  // Same three markers sync.js:6-10 uses.
  const MARKERS = [
    '<INSTRUCTIONS-TO-EPISODIC-MEMORY>DO NOT INDEX THIS CHAT</INSTRUCTIONS-TO-EPISODIC-MEMORY>',
    'Only use NO_INSIGHTS_FOUND',
    SUMMARIZER_CONTEXT_MARKER,
  ];
  const skip = makeSkipCheck(MARKERS, readArchiveFile);

  const archiveDir = getArchiveDir();
  const { cwd, real, slug } = isolateCwd();
  const notes = DRY ? [] : registerExcludedSlug(slug, getIndexDir);

  const excludedProjects = getExcludedProjects();
  const { pending: all, stats } = findPending(archiveDir, excludedProjects, archiveFileExists, skip);
  const total = all.length;
  const pending = LIMIT > 0 ? all.slice(0, LIMIT) : all;

  console.log(`Archive: ${archiveDir}`);
  console.log(`Isolated cwd: ${cwd}`);
  if (real !== cwd) console.log(`  realpath:     ${real}`);
  console.log(`  project slug: ${slug}`);
  for (const n of notes) console.log(`  ${n}`);
  console.log(`Skipped by filter: ${stats.markerFast} summarizer/no-index transcripts, ` +
              `${stats.excludedProject} excluded project dir(s)`);
  console.log(`Missing summaries: ${total}${LIMIT ? ` (processing first ${pending.length})` : ''}`);
  console.log(`Concurrency: ${CONCURRENCY}${DRY ? '  [DRY RUN — no writes]' : ''}\n`);
  if (pending.length === 0) { console.log('Nothing to do.'); return; }

  const started = Date.now();
  let done = 0, wrote = 0, skipped = 0, skippedMarker = 0, failed = 0;
  let lastReportAt = started, lastReportDone = 0;

  // ponytail: plain index cursor over a shared array is the whole scheduler.
  let cursor = 0;
  async function worker() {
    for (;;) {
      const i = cursor++;
      if (i >= pending.length) return;
      const { jsonl, summary, project } = pending[i];
      try {
        // Authoritative marker check — catches .zst files and anything whose
        // marker sat past the 128 KiB head. Must run before the LLM call.
        if (skip.full(jsonl)) { skippedMarker++; done++; continue; }
        const exchanges = await parseConversation(jsonl, project, jsonl);
        if (!exchanges || exchanges.length === 0) { skipped++; done++; continue; }
        const text = await summarizeConversation(exchanges);
        if (!DRY) fs.writeFileSync(summary, text, 'utf-8');
        wrote++;
      } catch (e) {
        failed++;
        // Print immediately. v1 buffered errors and printed them only at exit, so
        // killing the run mid-flight lost every failure detail.
        console.log(`  FAIL ${path.basename(jsonl)}: ${e && e.message ? e.message : e}`);
      }
      done++;
      if (done % 25 === 0) {
        const now = Date.now();
        const el = (now - started) / 1000;
        const rate = done / el;
        // Interval rate too: the cumulative average lags badly once the
        // subscription throttle kicks in, which made v1's ETA read ~3x optimistic.
        const iRate = (done - lastReportDone) / Math.max(0.001, (now - lastReportAt) / 1000);
        lastReportAt = now; lastReportDone = done;
        const left = pending.length - done;
        console.log(
          `  ${done}/${pending.length}  ${rate.toFixed(3)}/s cum  ${iRate.toFixed(3)}/s now  ` +
          `elapsed ${(el / 60).toFixed(1)}m  eta ${(left / iRate / 60).toFixed(1)}m  ` +
          `(wrote ${wrote}, empty ${skipped}, marker ${skippedMarker}, failed ${failed})`
        );
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

  const el = (Date.now() - started) / 1000;
  console.log(`\nDone in ${(el / 60).toFixed(1)} min`);
  console.log(`  processed: ${done}`);
  console.log(`  summaries written: ${wrote}`);
  console.log(`  skipped (no exchanges): ${skipped}`);
  console.log(`  skipped (summarizer/no-index marker): ${skippedMarker}`);
  console.log(`  failed: ${failed}`);
  console.log(`  rate: ${(done / el).toFixed(3)}/s`);
  console.log(`  remaining after this run: ${total - wrote - skippedMarker}`);

  // Did the slug guess hold? If our transcripts landed elsewhere, the exclude.txt
  // entry is useless and the run is still self-feeding — say so loudly.
  const projDir = path.join(os.homedir(), '.claude', 'projects', slug);
  console.log(`\nSlug check: ~/.claude/projects/${slug} exists = ${fs.existsSync(projDir)}`);
  if (!DRY && !fs.existsSync(projDir)) {
    console.log('  WARNING: expected slug dir absent — cwd isolation may not be working.');
    console.log('  Inspect ~/.claude/projects for dirs modified during this run.');
  }
  console.log('\nNo DB writes were made — coding_agent labels are untouched by design.');
}

main().catch((e) => { console.error('Fatal:', e); process.exit(1); });
