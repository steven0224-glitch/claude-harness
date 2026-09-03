# onedrive-redesign-joint-finish.ps1 — 런북 §5 합동 마무리 (양 PC 검증 후, 아무 PC에서 1회)
# 고아 OneDrive .claude 삭제 = 클라우드·반대 PC에서도 사라짐. 마커 2개 없으면 실행 거부.
$ErrorActionPreference = 'Stop'
# $env:OneDrive 사용 금지 — OneDrive 계정 2개인 PC(노트북: 개인 + Sogang 업무)에서 업무 쪽을 가리킴.
# 이 스크립트는 Claude_backup\claude-shared\scripts\ 안에 있으므로 자기 위치에서 루트 역산.
$od     = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$shared = Join-Path $od 'claude-shared'

foreach($m in '.migration-tseg3nd-verified','.migration-88eslua-verified'){
  if (-not (Test-Path (Join-Path $shared $m))) { throw "마커 없음: $m — 해당 PC §4 검증 미완. 중단." } }
$cl = Get-Item (Join-Path $env:USERPROFILE '.claude') -Force
if ($cl.Target -like '*Claude_backup\.claude*') { throw '이 PC ~/.claude 가 아직 고아를 가리킴 — 이 PC의 §4 먼저.' }
if (-not (Test-Path (Join-Path $od '.claude'))) { '고아 .claude 이미 없음 — 이하 수동 잔여만 확인.' }
else {
  Remove-Item -LiteralPath (Join-Path $od '.claude') -Recurse -Force
  '고아 .claude 삭제 완료 (클라우드 전파는 OneDrive 재개 후).'
}
Remove-Item -LiteralPath (Join-Path $od '.claude.json') -Force -ErrorAction SilentlyContinue

@'
수동 잔여 (런북 §5):
1. OneDrive 온라인 휴지통 비우기 + 버전 기록 정리 — 클라우드의 자격증명 잔재 제거
2. 양 PC 각각 /logout → 재로그인 — 과거 클라우드 보존분 토큰 무력화
3. 세션 launch cwd: Claude_backup\.claude 는 사라짐 → 다른 디렉토리에서 claude 실행
   (기존 auto-memory 는 각 PC ~/.claude/projects/ 아래 로컬 보존, 삭제 아님)
4. 크로스머신 충돌 잔재(*-DESKTOP-88ESLUA*)는 이제 각자 로컬 — 내용 확인 후 개별 정리
'@
