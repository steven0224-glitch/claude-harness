# 2026-07-28 — Node의 `readdirSync(dir,{withFileTypes:true})` + `isDirectory()` 가 NTFS 정션/심링크를 디렉터리로 세지 않는다

`C:/Users/<you>\.claude\skills\` 의 활성 스킬 수를 세는데 Node는 **187**, PowerShell `Get-ChildItem -Directory` 는 **203** 을 반환했다. 차이 16개는 정확히 superpowers 프로세스 스킬 정션 수와 일치했다.

## 1. 두 번 같은 함정에 걸렸다

검수 에이전트가 먼저 218 이라는 잘못된 수를 냈고, 이후 내가 같은 방식으로 187 을 냈다. 둘 다 정션 누락이었다.

- Node 도구: 187개 (정션 미포함)
- PowerShell: 203개 (정션 포함)
- 차이: 16개 = superpowers 정션 정확히 일치

두 경우 모두 같은 구조로 실패했다 — `Dirent.isDirectory()` 는 reparse point 를 디렉터리로 보고하지 않는다.

## 2. 원인: reparse point 불감지

`readdirSync(dir, {withFileTypes:true})` 의 반환 값 `Dirent` 클래스는 다음과 같이 동작한다:

```javascript
const entries = fs.readdirSync(dir, {withFileTypes:true});
entries.filter(e => e.isDirectory()) // 정션은 탈락한다
```

- `isDirectory()` = `(stat.mode & constants.S_IFDIR) !== 0`
- NTFS 정션은 `S_IFDIR` 플래그를 가진 stat을 반환하지 않음
- 결과: 정션 폴더가 통째로 사라진다

## 3. Windows 환경에서의 영향

이 환경에서 특히 중요한 이유: superpowers 스킬 16개가 전부 `~\.claude\skills` 아래 정션이다. 스킬 수를 Node로 세면 항상 16개 적게 나온다.

- 첫 실측: Haiku 에이전트가 187개로 집계
- 두 번째 실측: Sonnet 에이전트가 218개로 집계
- 정답: 203개 (PowerShell 확인)

## 4. 확실한 세기 방법

**규칙: Windows에서 디렉터리를 세거나 열거할 때는 PowerShell을 쓸 것.**

```powershell
Get-ChildItem -Path $dir -Directory -Force | Measure-Object | Select-Object -ExpandProperty Count
```

정션 여부 확인:

```powershell
Get-ChildItem -Path $dir -Force | Where-Object {$_.LinkType -eq "Junction"}
```

**Node로 세야 한다면 보정할 것:**

```javascript
const entries = fs.readdirSync(dir, {withFileTypes:true});
const count = entries.filter(e => e.isDirectory() || e.isSymbolicLink()).length;
```

또는 `fs.statSync(path)` (심링크 follow) 로 판정:

```javascript
const isDir = fs.statSync(path).isDirectory();
```

## 재사용 룰

- **`Dirent.isDirectory()` 는 Windows 정션을 디렉터리로 보지 않는다.** 이것은 Node.js의 문제가 아니라 stat 시맨틱이다.
- 디렉터리 수를 정확히 세야 한다면 PowerShell을 믿어라. 이 환경에서 superpowers 정션 16개가 영속적이므로 Node로 세면 항상 편향이 생긴다.
- 개개 파일 타입을 판정할 때는 `isDirectory() || isSymbolicLink()` 로 보정하거나, `stat(follow=true)` 를 쓸 것.

관련: [[2026-07-28-graphify-update-silent-noop]] · [[2026-07-28-pipe-tail-swallows-tool-output]] (공통 주제: 측정 도구가 조용히 틀린 수를 준다)
