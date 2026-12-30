// memory-bank-refresh.cjs (2026-10-30) — Stop hook.
// Re-indexes conversations mid-session so memory-bank search/inject see this
// session's latest exchanges before it ends. Only sync runs here: fact
// extraction is once-per-session (extraction_log completion marker locks the
// session out of pending for good), so triggering it mid-session would drop
// every later exchange from fact extraction — leave that to SessionEnd.
// Throttled to one run per REFRESH_MIN; the sync script has its own singleton
// lock, so an overlapping SessionStart sync is safe. Fail-open, always exit 0.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const REFRESH_MIN = 15;
const STAMP = path.join(os.homedir(), '.claude', 'run-locks', 'memory-bank-refresh.last');
const SYNC = path.join(__dirname, 'memory-bank-sync-multi.mjs');

try {
  let age = Infinity;
  try { age = (Date.now() - fs.statSync(STAMP).mtimeMs) / 60000; } catch (_) {}
  if (age >= REFRESH_MIN) {
    fs.mkdirSync(path.dirname(STAMP), { recursive: true });
    fs.writeFileSync(STAMP, String(Date.now()));
    if (process.platform === 'win32') {
      // Windows: a detached node child pops a console (lessons/2026-07-08,
      // HARD rule no-detached-spawn-js). Wait on the GUI-subsystem wscript
      // launcher instead — fire-and-forget gets it killed with our job.
      spawnSync('wscript.exe', ['//B', '//Nologo',
        path.join(__dirname, 'memory-bank-sync-invisible.vbs'), '--skip-summaries'],
        { stdio: 'ignore', windowsHide: true });
      process.exit(0);
    }
    const child = spawn(process.execPath, [SYNC, '--skip-summaries'],
      { detached: true, stdio: 'ignore', windowsHide: true });
    child.unref();
  }
} catch (_) {}
process.exit(0);
