# vm_ssh.ps1 — ustrade VM(<vm-tailscale-ip>) SSH 래퍼
# 목적: 서브에이전트(Bash 툴만 보유)가 VM을 읽기 확인할 수 있는 유일한 정상 경로.
#   Git MSYS ssh는 한글 홈 known_hosts를 CP949로 오독해 GUI TOFU 행 — System32
#   OpenSSH를 명시 호출한다(deploy_push.ps1:91과 동일 근거,
#   lessons/2026-07-24-git-msys-ssh-korean-home-mojibake.md).
# 호출(Bash): powershell.exe -NoProfile -File C:/Users/Public/claude-shared/scripts/vm_ssh.ps1 "git -C C:\ustrade rev-parse --short HEAD"
# ponytail: 인자 검증만 있는 passthrough — 원격 명령 제한은 SSH 키 권한이 경계.
param([Parameter(Position = 0)][string]$Command)
if (-not $Command) { Write-Error 'usage: vm_ssh.ps1 "<remote command>"'; exit 2 }
& "$env:SystemRoot\System32\OpenSSH\ssh.exe" `
    -o BatchMode=yes -o StrictHostKeyChecking=accept-new -o ConnectTimeout=10 `
    Administrator@<vm-tailscale-ip> $Command
exit $LASTEXITCODE
