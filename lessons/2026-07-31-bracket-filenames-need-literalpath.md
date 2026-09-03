# 대괄호 파일명은 PowerShell `-Path`에서 와일드카드로 죽는다 — `-LiteralPath` 필수

## 증상

vault 링크 커버리지를 세려고 전 노트를 훑는 한 줄을 돌렸더니, 존재하는 파일 수십 개가
한꺼번에 "does not exist" 로 튀었다:

```
Get-Content: An object at the specified path
C:\...\01_Wiki\Research\[Kim-2024] Recovery of methyl methacrylate ....md
does not exist, or has been filtered by the -Include or -Exclude parameter.
```

`Test-Path` 로 같은 경로를 찍으면 `True`. 파일은 멀쩡히 있다.

## 원인

`Get-Content`/`Get-Item`/`Get-FileHash`/`Remove-Item` 의 기본 파라미터 `-Path` 는
**와일드카드를 해석한다.** `[...]` 는 문자 클래스다 — `[Kim-2024] 제목.md` 는
"K,i,m,-,2,0,2,4 중 한 글자 + ` 제목.md`" 라는 패턴으로 읽히고, 매치가 없으니
"필터링됐거나 없다" 는 저 메시지가 나온다. 파일명에 `[`·`]`·`?`·`*` 가 들어가면
전부 같은 함정이다.

논문 노트 명명 규칙이 `[저자-연도] 제목.md` 라서 **이 vault에서는 사실상 상시 발동**한다.

## 해법

`-LiteralPath` 를 쓴다. 파이프로 넘길 때도 `$_.FullName` 을 그대로 `-Path` 에
꽂지 말고 명시할 것:

```powershell
# 죽는다
Get-ChildItem $v -Recurse -Filter *.md | Where-Object { (Get-Content $_.FullName -Raw) -match '\[\[' }

# 산다
Get-ChildItem $v -Recurse -Filter *.md | Where-Object { (Get-Content -LiteralPath $_.FullName -Raw) -match '\[\[' }
```

## 왜 위험한가 (이게 진짜 교훈)

에러가 stderr 로 나가고 파이프라인은 **계속 돈다.** 위 케이스에서 카운트 결과가
그대로 출력됐다 — 실패한 파일들이 조용히 빠진 채로. 즉 **틀린 숫자가 정상처럼
보인다.** 링크 커버리지를 28/88(31.8%)로 읽을 뻔했고, `-LiteralPath` 로 다시 세니
57/88(64.8%)이었다. 절반이 유령이었다.

집계·감사 스크립트에서 특히 치명적이다. 카운트가 예상보다 낮으면 인코딩이나 로직을
의심하기 전에 **stderr에 경로 오류가 섞였는지 먼저 보라.**

## 재사용 룰

한글·공백·대괄호가 섞인 경로를 다루는 모든 PowerShell 파일 명령은 `-LiteralPath`.
서브에이전트에 파일 순회를 시킬 때도 프롬프트에 이 한 줄을 박아 둘 것 —
실제로 이번에 verifier 프롬프트에 넣어서 같은 사고를 막았다.
