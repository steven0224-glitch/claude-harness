# onedrive-redesign-88eslua.ps1 — 런북 §4 자동화 (DESKTOP-88ESLUA 전용)
# 근거: claude-shared\plans\onedrive-shared-redesign.md
# 전제(순서대로): ① claude-shared 동기화 완료(탐색기 초록 체크) ② 플레이스홀더 hydrate
#                 ③ OneDrive 일시중지 ④ 모든 Claude 세션 종료 ⑤ 관리자 PowerShell
# 사용: 관리자 pwsh 에서  .\onedrive-redesign-88eslua.ps1        (검사만: -DryRun)
param([switch]$DryRun)
$ErrorActionPreference = 'Stop'
if ($env:COMPUTERNAME -eq 'DESKTOP-TSEG3ND') { throw '이 스크립트는 88ESLUA용. TSEG3ND는 07-11 완료·검증됨.' }

$od     = Join-Path $env:OneDrive '문서\Claude_backup'
$src    = Join-Path $od '.claude'
$shared = Join-Path $od 'claude-shared'
$local  = Join-Path $env:USERPROFILE '.claude_real'
$cl     = Join-Path $env:USERPROFILE '.claude'
$shareDirs  = 'skills','agents','commands','hooks','rules','lessons','plans','workflows','skillsets','scripts','superpowers'
$shareFiles = 'CLAUDE.md','settings.json','.mcp.json','.graphifyignore','statusline-badges.ps1','skills-lock.json','FABLE5-HANDOFF.md','SKILL-AGENT-AUDIT.md'

# --- 가드레일 ---
if (-not (Test-Path $shared)) { throw "claude-shared 미동기화: $shared 없음" }
foreach($d in $shareDirs){ if(-not(Test-Path (Join-Path $shared $d))){ throw "claude-shared 불완전: $d 없음 — 동기화 대기" } }
$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $admin) { throw '관리자 PowerShell 필요 (파일 symlink 생성)' }
$procs = Get-Process node,claude -ErrorAction SilentlyContinue
if ($procs) { $procs | Format-Table Id,ProcessName | Out-String | Write-Host; throw 'Claude/node 프로세스 실행 중 — 전부 종료 후 재실행' }
if (Get-Process OneDrive -ErrorAction SilentlyContinue) { throw 'OneDrive 실행 중 — 트레이에서 일시중지 후 재실행' }

# --- Checkpoint A: 토폴로지 분기 (런북 §4) ---
$i = Get-Item $cl -Force
"현재: LinkType=$($i.LinkType) Target=$($i.Target)"
if ($i.LinkType -eq 'Junction' -and $i.Target -like '*Claude_backup\.claude') { $branch = 1 }
elseif (-not $i.LinkType) { $branch = 2 }
else { throw "분기3: 예상 밖 토폴로지 ($($i.LinkType) -> $($i.Target)) — 멈추고 사람이 판단" }
"분기$branch 로 진행"

# --- hydrate 검사 (분기1: src 전체를 로컬로 복사하므로 스텁이 있으면 안 됨) ---
if ($branch -eq 1) {
  $stub = Get-ChildItem $src -Recurse -File -Force -ErrorAction SilentlyContinue |
    Where-Object { $_.Attributes -band [IO.FileAttributes]::ReparsePoint } | Select-Object -First 5
  if ($stub) { $stub | ForEach-Object { $_.FullName } | Write-Host
    throw "플레이스홀더 잔존 — OneDrive 켠 상태에서 '$src' 우클릭 → '이 장치에 항상 유지' → 초록 체크 후, OneDrive 다시 일시중지하고 재실행" }
}
if ($DryRun) { 'DryRun: 가드레일 전부 통과 — 실행 가능'; return }

# --- 본 작업 ---
if ($branch -eq 1) {
  robocopy $src $local /MIR /COPY:DAT /DCOPY:DAT /R:1 /W:1 /XJD /NFL /NDL /NP | Out-Null
  if ($LASTEXITCODE -ge 8) { throw "robocopy 실패: exit=$LASTEXITCODE" }
  foreach($d in $shareDirs){  Remove-Item (Join-Path $local $d) -Recurse -Force -ErrorAction SilentlyContinue }
  foreach($f in $shareFiles){ Remove-Item (Join-Path $local $f) -Force -ErrorAction SilentlyContinue }
  if (-not (Test-Path (Join-Path $local '.credentials.json'))) {
    Copy-Item (Join-Path $src '.credentials.json') (Join-Path $local '.credentials.json') -Force }
  Get-Content (Join-Path $local '.credentials.json') -Raw | ConvertFrom-Json | Out-Null
  cmd /c rmdir "$cl"                        # junction만 제거 (Remove-Item -Recurse 금지)
  if (Test-Path $cl) { throw 'junction 제거 실패 — 중단' }
  cmd /c mklink /J "$cl" "$local" | Out-Null
} else {
  # 분기2: 이미 로컬 실디렉토리 — 공유셋만 링크로 교체, 기존 항목은 .pre-share.bak 보존
  foreach($x in ($shareDirs + $shareFiles)){
    $p = Join-Path $cl $x
    if (Test-Path $p) { Move-Item $p "$p.pre-share.bak" -Force }
  }
}
foreach($d in $shareDirs){  cmd /c mklink /J "$(Join-Path $cl $d)" "$(Join-Path $shared $d)" | Out-Null }
foreach($f in $shareFiles){ cmd /c mklink "$(Join-Path $cl $f)" "$(Join-Path $shared $f)" | Out-Null }

# --- 검증 (런북 §7) ---
$fail = @()
if ($branch -eq 1 -and (Get-Item $cl -Force).Target -ne $local) { $fail += 'root junction' }
if ((Get-Item (Join-Path $cl 'skills') -Force).Target -notlike '*claude-shared\skills') { $fail += 'skills junction' }
if ((Get-Item (Join-Path $cl 'CLAUDE.md') -Force).LinkType -ne 'SymbolicLink') { $fail += 'CLAUDE.md symlink' }
$cred = Get-Item (Join-Path $cl '.credentials.json') -Force -ErrorAction SilentlyContinue
if (-not $cred -or ($cred.Attributes -band [IO.FileAttributes]::ReparsePoint)) { $fail += 'credentials 로컬 실파일 아님' }
foreach($d in 'projects','plugins'){ if((Get-Item (Join-Path $cl $d) -Force -ErrorAction SilentlyContinue).LinkType){ $fail += "$d 가 링크(로컬 실디렉토리여야)" } }
if ($fail) { throw ("검증 실패: " + ($fail -join ', ') + " — 롤백: cmd /c rmdir `"$cl`" ; cmd /c mklink /J `"$cl`" `"$src`"") }

Set-Content (Join-Path $shared '.migration-88eslua-verified') "verified $(Get-Date -Format s) branch=$branch host=$env:COMPUTERNAME" -Encoding utf8
@'
완료. 이어서:
1. OneDrive 재개 → 마커(.migration-88eslua-verified) 동기화 확인
2. 새 터미널에서 claude 기동 — 재로그인 없이 뜨고 공유 스킬 로드되면 성공
3. /logout → 재로그인 (토큰 로테이션 권장 — 클라우드 노출 이력)
4. 아무 PC에서 onedrive-redesign-joint-finish.ps1 실행 (§5)
'@
