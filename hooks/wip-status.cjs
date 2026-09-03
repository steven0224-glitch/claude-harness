#!/usr/bin/env node
// SessionStart hook: surface open WIP workstreams so nobody has to say "이어서 진행".
// One workstream = one wip/<slug>.md (title line + '다음:' line). Convention: wip/README.md.
// Fail-open: any error -> emit {} and exit 0. Silent when wip/ is empty (no noise).
const fs = require('fs');
const path = require('path');

const WIP = path.join(path.resolve(__dirname, '..'), 'wip');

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
    if (!fs.existsSync(WIP)) return emit(null);
    const files = fs.readdirSync(WIP)
      .filter((f) => f.endsWith('.md') && f.toLowerCase() !== 'readme.md')
      .slice(0, 10);
    if (files.length === 0) return emit(null);

    const rows = files.map((f) => {
      const p = path.join(WIP, f);
      const lines = fs.readFileSync(p, 'utf8').split('\n').filter((l) => l.trim());
      const title = (lines[0] || f).replace(/^#\s*/, '').slice(0, 80);
      const next = (lines.find((l) => /^다음\s*:/.test(l)) || '').slice(0, 140);
      const day = fs.statSync(p).mtime.toISOString().slice(0, 10);
      return `  - [wip/${f}] ${title} (갱신 ${day})${next ? '\n    ' + next : ''}`;
    }).join('\n');

    emit(
`[wip] 열린 멀티세션 작업 ${files.length}건 — 사용자가 "이어서"라고 말하기 전에 아는 상태로 시작:
${rows}
재개 시 해당 wip 파일을 먼저 읽을 것. 진행 후 '다음:' 갱신, 완료 시 파일 삭제. 규약: wip/README.md`
    );
  } catch (_) {
    emit(null);
  }
});
