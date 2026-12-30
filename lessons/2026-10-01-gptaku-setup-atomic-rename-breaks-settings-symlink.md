# 맥 `~/.claude/settings.json` 심링크는 "임시파일 + rename" 으로 쓰는 설치 스크립트가 조용히 실파일로 바꿔 놓는다 (2026-10-01, gptaku)

증상: 맥은 `~/.claude/settings.json` → `claude-shared/settings.mac.json` 심링크 구조인데, 10-01 확인해 보니 `~/.claude/settings.json` 이 실파일이었다. `settings.mac.json` 을 고쳐도 실제 설정엔 반영되지 않았고, 두 파일이 SessionStart 훅 1개(`gptaku-update-check.cjs`)만큼 갈라져 있었다.
원인: gptaku 플러그인들의 `setup/setup.sh`(goaljaby·ddiring·tikeytaka·insane-design 공통)가 훅이 없을 때 `fs.writeFileSync(tmp)` → `fs.renameSync(tmp, settings.json)` 로 원자적 쓰기를 한다. rename 은 심링크를 따라가지 않고 링크 자체를 실파일로 교체한다. 시점은 스크립트 설치 시각(09-29 13:02)과 일치한다. 이후 세션에서 settings 를 고친 작업(10-01 transcript-mirror 해제)은 두 파일을 따로 고쳐 증상이 가려졌다.
조치: 실파일에만 있던 훅을 `settings.mac.json` 에 합치고, 실파일은 `~/.claude/settings.json.bak-20261001-relink` 로 백업한 뒤 `ln -s` 로 재연결했다. 정규화 비교(`_comment` 제외)로 내용이 동일함을 확인했다. 스크립트는 `gptaku-update-check` 훅이 이미 있으면 쓰지 않으므로, 합친 뒤에는 같은 경로로 다시 끊기지 않는다.
점검: settings 를 고치기 전에 `ls -l ~/.claude/settings.json` 으로 링크인지 먼저 본다. 실파일이면 새 플러그인/설치 스크립트가 rename 쓰기를 한 것이다. rename 쓰기를 하는 다른 도구도 같은 식으로 링크를 끊는다(Claude Code 자체 settings 쓰기가 그런지는 미확인).

추가 사례 (2026-10-12): `Heoooooon/lazy-starter-kit` 의 `scripts/ai/install-shell-guard.js` 도 `writeJson()` 에서 `~/.claude/settings.json` 을 `.tmp-<pid>` → `renameSync` 로 쓴다. 이 맥에서 그 설치기(`install.sh --profile ai` 의 agents 단계 포함)를 돌리면 같은 식으로 링크가 끊긴다. 그 키트의 rm 가드는 실행하지 않고 rule-guard 룰(`ask-recursive-delete.json`)로 이식했다.

추가 사례·결론 (2026-11-12): 세 번째로 끊긴 것을 발견. 11-07 achird 백업(`settings.json.achird-backup-20261107-094025`)에 이미 `logi-claude-desktop` 훅 10개가 들어 있었으므로 11-05~06에 설치된 Logi Options+ 가 범인으로 추정(achird notch 는 `HookInstaller.swift:121` 에서 심링크면 쓰기를 거부하므로 아님). 끊긴 뒤 실파일만 고쳐져 mac.json 은 11-04 상태로 남았다(live 가 상위집합 — achird·logi 훅, `achird-bridge` 플러그인).
**설계 변경**: 심링크 폐기. 정본 = `~/.claude/settings.json` 실파일, `claude-shared/settings.mac.json` = 백업 사본. `ConfigChange`(matcher `user_settings`)와 `SessionStart`(matcher `startup`) 훅이 `jq empty` 통과 시 `cp -p` 로 복사한다 — 둘 다 실측으로 복사 확인. `scripts/mac-setup-links.sh` 는 실파일이 없거나 옛 심링크일 때만 사본에서 복원한다. 백업: `settings.mac.json.bak-20261112-pre-unlink`.
점검법도 바뀜: `ls -l` 링크 확인 대신 `cmp ~/.claude/settings.json claude-shared/settings.mac.json`. mac.json 을 직접 고치면 다음 복사 때 덮인다.
