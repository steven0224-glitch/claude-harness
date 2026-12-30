'use strict';
// Shared helpers for SessionStart-style hooks. Each hook exports run(input) -> string|null
// and stays runnable standalone via cli(run). session-start-runner.cjs calls run() in-process.
const fs = require('fs');

function readStdin() { try { return fs.readFileSync(0, 'utf8'); } catch (_) { return ''; } }
function parseInput(raw) { try { return JSON.parse(raw || '{}') || {}; } catch (_) { return {}; } }

function emit(event, ctx) {
  const obj = ctx ? { hookSpecificOutput: { hookEventName: event, additionalContext: ctx } } : {};
  try { process.stdout.write(JSON.stringify(obj)); } catch (_) {}
}

// Standalone entry: read hook JSON from stdin, run, emit. Never throws, always exit 0.
function cli(run, defaultEvent) {
  const input = parseInput(readStdin());
  let ctx = null;
  try { ctx = run(input); } catch (_) { ctx = null; }
  emit(input.hook_event_name || defaultEvent || 'SessionStart', ctx);
  process.exit(0);
}

module.exports = { readStdin, parseInput, emit, cli };
