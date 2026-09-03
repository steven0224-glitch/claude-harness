#!/usr/bin/env node
// SessionStart hook: surface skill auto-update changes once, then consume.
// Counterpart of update_skills.ps1's pending-notice write (human door for the
// auto-merge loop — comprehension-rot countermeasure). Fail-open: any error
// must never block session start.
const fs = require('fs');
const path = require('path');
const os = require('os');
try {
  const p = path.join(os.homedir(), '.claude', '.pending-skill-updates.md');
  if (fs.existsSync(p)) {
    const t = fs.readFileSync(p, 'utf8').trim();
    fs.unlinkSync(p); // consume: shown once, log remains in update_skills.log
    if (t) {
      console.log(
        '[skill-update-notice] 자동 스킬 업데이트가 아래 변경을 적용했다 (아직 미열람). ' +
        '첫 응답에서 사용자에게 한두 줄로 알릴 것. 상세: Claude_backup/update_skills.log\n' + t
      );
    }
  }
} catch (e) { /* fail-open */ }
