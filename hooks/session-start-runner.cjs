#!/usr/bin/env node
'use strict';
// session-start-runner — one node process for the cheap SessionStart hooks (2026-09-07).
// Why: at app launch ~15 hook processes + MCP servers start at once; a 190ms node script
// took 6-14s and hit the 5s timeout (lessons/2026-09-07-sessionstart-hooks-timeout-*).
// Each hook exports run(input) -> string|null; this runner applies the per-hook source
// matcher (the same one each hook had in settings.json), calls them in order, joins the
// non-empty outputs, and emits a single additionalContext. Fail-open per hook: an error in
// one hook never hides the others. Trace timings: SESSION_RUNNER_TRACE=1 (stderr).
const { readStdin, parseInput, emit } = require('./_hooklib.cjs');

// Order matters only for readability of the injected context. gptaku last: it may hit git.
const HOOKS = [
  { name: 'skill-update-notice', when: /^(startup|resume)$/,                mod: './skill-update-notice.cjs' },
  { name: 'daily-pulse',         when: /^(startup|resume)$/,                mod: './daily-pulse.cjs' },
  { name: 'harvest-signals',     when: /^(startup|clear|compact)$/,         mod: './self-improve/harvest-signals.cjs' },
  { name: 'wip-status',          when: /^(startup|resume|clear|compact)$/,  mod: './wip-status.cjs' },
  { name: 'lessons-index',       when: /^(startup|resume|clear|compact)$/,  mod: './lessons-index.cjs' },
  { name: 'cross-pc-guard',      when: /^(startup|resume|clear|compact)$/,  mod: './cross-pc-guard/cross-pc-guard.cjs' },
  { name: 'docs-drift',          when: /^(startup|resume)$/,                mod: './docs-drift.cjs' },
  { name: 'dataless-guard',      when: /^(startup|resume)$/,                mod: './dataless-guard.cjs' },
  { name: 'harness-selftest',    when: /^(startup|resume)$/,                mod: './harness-selftest.cjs' },
  { name: 'gptaku-update-check', when: /./,                                 mod: './gptaku-update-check.cjs' },
];

const input = parseInput(readStdin());
if (!input.hook_event_name) input.hook_event_name = 'SessionStart';
const source = input.source || 'startup';
const trace = process.env.SESSION_RUNNER_TRACE === '1';
// SESSION_RUNNER_SKIP=name1,name2 — run those hooks elsewhere (e.g. one that can block on OneDrive on-demand files; 2026-09-25)
const skip = new Set((process.env.SESSION_RUNNER_SKIP || '').split(',').map((s) => s.trim()).filter(Boolean));

const parts = [];
for (const h of HOOKS) {
  if (!h.when.test(source) || skip.has(h.name)) continue;
  const t0 = Date.now();
  let out = null;
  try { out = require(h.mod).run(input); } catch (e) { if (trace) process.stderr.write(`[runner] ${h.name} error: ${e && e.message}\n`); }
  if (trace) process.stderr.write(`[runner] ${h.name} ${Date.now() - t0}ms ${out ? out.length + ' chars' : 'silent'}\n`);
  if (out) parts.push(String(out));
}

emit('SessionStart', parts.length ? parts.join('\n\n') : null);
process.exit(0);
