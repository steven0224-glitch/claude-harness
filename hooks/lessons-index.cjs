#!/usr/bin/env node
// SessionStart hook: inject the lessons/ filename index so past mistakes are
// visible before similar work starts (CLAUDE.md §3 made deterministic).
// Filenames ARE the index — every file is YYYY-MM-DD-<one-line-lesson>.md,
// so names alone are enough to know a relevant lesson exists; open on match.
// Fail-open: any error -> null. Silent when lessons/ is empty.
// Exports run() for session-start-runner.cjs; standalone via cli().
const fs = require('fs');
const path = require('path');
const { cli } = require('./_hooklib.cjs');

const LESSONS = path.join(path.resolve(__dirname, '..'), 'lessons');

function run() {
  if (!fs.existsSync(LESSONS)) return null;
  const names = fs.readdirSync(LESSONS)
    .filter((f) => f.endsWith('.md') && f.toLowerCase() !== 'readme.md')
    .map((f) => f.replace(/\.md$/, ''))
    .sort()
    .reverse(); // newest first — date-prefixed names sort chronologically
  if (names.length === 0) return null;

  return `[lessons] 과거 삽질 ${names.length}건 색인 — 파일명 = 교훈 한 줄. 착수하는 작업과 겹치는 이름이 보이면 lessons/<이름>.md 를 먼저 읽는다(같은 함정 재발 방지):
${names.join('\n')}`;
}

module.exports = { run };
if (require.main === module) cli(run);
