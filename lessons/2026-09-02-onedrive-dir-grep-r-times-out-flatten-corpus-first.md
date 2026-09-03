# OneDrive 대용량 디렉터리에 `grep -r` 을 반복하면 2분 타임아웃 — 코퍼스를 먼저 한 파일로 펼쳐라

발견 2026-09-02 (ARS 공백 매트릭스, 키워드 24개 × 디렉터리 3개).

## 증상

`grep -rliE <pat> "<OneDrive>/Projects/서강" --include='*.md'` 를 키워드마다 돌리는 스크립트가
Bash 도구 2분 한도에서 `Exit code 143` 으로 죽는다. 결과 0건.

## 원인

OneDrive 동기화 디렉터리는 파일 수가 많고 온디맨드 파일 접근이 느리다.
키워드 N개면 디렉터리 순회가 N번 반복된다 — 순회 비용이 매치 비용을 압도한다.

## 대응

디렉터리 순회는 **한 번만**: 대상 파일을 `find ... -exec cat {} +` 로 단일 텍스트에 이어붙인 뒤
그 파일에 `grep -icE` 를 N번 건다. 2.2MB 코퍼스 × 28 키워드가 1초 안에 끝났다.

```bash
find "$DIR" -type f \( -name '*.md' -o -name '*.py' \) -exec cat {} + > corpus.txt
grep -icE "$pat" corpus.txt
```

파일 단위 매치 수가 필요하면 `cat` 대신 `awk '{print FILENAME": "$0}'` 로 파일명을 붙여 둔다.
