#!/usr/bin/env node
// SessionStart hook: inject the lessons/ filename index so past mistakes are
// visible before similar work starts (CLAUDE.md §3 made deterministic).
// Filenames ARE the index — every file is YYYY-MM-DD-<one-line-lesson>.md,
// so names alone are enough to know a relevant lesson exists; open on match.
// Fail-open: any error -> emit {} and exit 0. Silent when lessons/ is empty.
const fs = require('fs');
const path = require('path');

const LESSONS = path.join(path.resolve(__dirname, '..'), 'lessons');

function emit(ctx) {
  const obj = ctx
    ? { hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: ctx } }
    : {};
  try { process.stdout.write(JSON.stringify(obj)); } catch (_) {}
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => (buf += c));
process.stdin.on('end', () => {
  try {
    if (!fs.existsSync(LESSONS)) return emit(null);
    const names = fs.readdirSync(LESSONS)
      .filter((f) => f.endsWith('.md') && f.toLowerCase() !== 'readme.md')
      .map((f) => f.replace(/\.md$/, ''))
      .sort()
      .reverse(); // newest first — date-prefixed names sort chronologically
    if (names.length === 0) return emit(null);

    emit(
`[lessons] 과거 삽질 ${names.length}건 색인 — 파일명 = 교훈 한 줄. 착수하는 작업과 겹치는 이름이 보이면 반드시 lessons/<이름>.md 를 먼저 읽을 것:
${names.join('\n')}`
    );
  } catch (_) {
    emit(null);
  }
});
