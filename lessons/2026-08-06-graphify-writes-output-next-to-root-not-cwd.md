# 2026-08-06 — graphify 재빌드가 92노드로 끝난 이유: root 오류 + `graphify-out` 은 cwd 가 아니라 root 옆에 생긴다

`~/.claude` 그래프를 재빌드하려고 WIP 노트의 레시피를 그대로 돌렸다.

```bash
cd ~/.claude && mv graph.json graph.json.bak && python -m graphify update . --force
```

exit 0. 그런데 **92노드**(정상 29,549). 두 번 돌려도 92.

## 1. `python -m graphify` 가 아예 없었다 — 패키지명 ≠ 모듈명

첫 실행은 `No module named graphify`. `pip show graphify` → not found, dist-info 없음. site-packages 에는 `graphify_eval`·`graphify_test`·`graphify-benchmark` **데이터 디렉터리만** 남아 패키지가 있는 것처럼 보였다.

**PyPI 배포명은 `graphifyy`(y 두 개), import 명은 `graphify`.** `pip install graphify` 는 다른 패키지다. 스킬 Step 1 에 `pip install graphifyy` 로 적혀 있다.

`~/.claude/.graphify_python` 핀(`C:\Python314\python.exe`)은 인터프리터 경로만 기록할 뿐 **모듈 존재를 보장하지 않는다.** 파이썬을 올리면 핀은 유효한 채로 모듈만 사라진다.

## 2. 진짜 원인 — root 를 `~/.claude` 로 주면 정션 팜이 통째로 스킵된다

`GRAPH_REPORT.md` 가 자백했다:

```
## Corpus Check
- 79 files · ~52,900 words
```

79 파일. 실제 코퍼스는 1,805 파일 / 1.88M 단어다. graphify 0.9.x 는 **out-of-root 심링크/정션 타깃을 인덱스하지 않는다.** `~/.claude` 는 `.claude_real` 정션이고 그 아래 `skills`·`lessons`·`hooks` 가 전부 `claude-shared` 로의 정션이라, root 를 `~/.claude` 로 주면 로컬 잔여물 79개만 남는다. (2026-07-23 lesson 이 이미 지적한 것 — WIP 노트의 명령 블록이 root 를 생략해 재발했다.)

올바른 root = **실경로** `C:\Users\<u>\OneDrive\문서\Claude_backup\claude-shared`. 바꾸자마자 28,716 노드.

**진단법: 노드 수를 의심하기 전에 `GRAPH_REPORT.md` 의 `Corpus Check` 파일 수를 봐라.** 스캔이 코퍼스를 못 봤으면 파이프라인 뒷단은 전부 정상 동작하면서 빈 결과를 낸다.

## 3. `graphify-out` 은 cwd 가 아니라 **root 옆**에 생긴다

`cd ~/.claude && python -m graphify update <claude-shared>` 로 돌렸더니 출력이 `~/.claude/graphify-out` 이 아니라 `claude-shared/graphify-out` 에 떨어졌다. 0.9.33 은 `_GRAPHIFY_OUT` 이 상대경로면 `Path(root).resolve() / _out` 으로 해석한다(`cache.py: _stat_index_file`).

결과로 **graphify-out 이 두 벌** 생긴다. 옛 경로에 92노드 쓰레기가 남아 있으면 다음 세션이 그걸 읽는다. root 를 바꾼 재빌드 뒤에는 반드시 옛 위치를 정리할 것.

## 4. semantic 캐시는 옮겨도 안 먹었다

옛 `cache/semantic/` 841 엔트리를 새 위치로 복사했으나 **히트 0**. 엔트리는 같은 트리(`lessons/*`·`skills/*`) 것이었는데 해시 키가 하나도 안 맞았다. 0.9.33 은 semantic 캐시를 프롬프트 지문으로 네임스페이스한다(`cache/semantic/p{fingerprint}/`) — 플랫 레이아웃 엔트리는 vintage 불명이라 graphify 자신이 "옛 프롬프트 결과 재생" 위험으로 취급한다(#1939).

**교훈: 캐시 이전은 레이아웃이 같은 버전 사이에서만 의미가 있다.** 히트율은 추측하지 말고 `check_semantic_cache` 로 재고 나서 팬아웃 규모를 정하라.

## 5. `update` 는 코드만 한다 — 문서는 서브에이전트 팬아웃

`update` 출력 끝줄: `Code graph updated. For doc/paper/image changes run /graphify --update in your AI assistant.` 문서 semantic 추출은 Claude Code **Agent 툴**로 돈다(Gemini API 아님 — 스킬 Step 3 Part B 가 `subagent_type="general-purpose"` 를 강제). 즉 문서 패스 비용 = 세션 토큰.

실측(772 문서/논문, 22개씩 36청크, haiku): 청크당 60~175초 · 청크당 ~80–160k 토큰 · 산출 ~27노드. 커버리지 **82%** — 부분 처리 청크가 흔하다(22개 중 11~18개만 읽고 끝냄). 갭 133건을 7청크로 재투입해 **97.5%** 로 올렸다.

**팬아웃 후에는 반드시 커버리지 검사를 돌려라.** "N chunks ok" 는 파일을 다 읽었다는 뜻이 아니다. manifest 파일 목록 − 산출 노드의 `source_file` 집합 = 갭.

부수: 동시 서브에이전트 상한은 20(`CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS`). 초과분은 큐잉이 아니라 **즉시 에러**라 재투입이 필요하다.

## 6. 병합은 AST 재추출 없이 된다

`build.build_merge(new_chunks, graph_path=...)` 가 기존 graph.json 에 새 청크를 머지해 nx.Graph 를 돌려준다. `.graphify_ast.json` 을 다시 만들 필요가 없다(`update` 는 중간 산출물을 안 남긴다). 28,716 + semantic 1,290 → 중복 352 제거 → **29,470 노드 / 43,950 엣지 / 2,039 커뮤니티**.

재클러스터링 후 `graph.html`·`GRAPH_REPORT.md` 는 **자동으로 안 따라온다.** `to_json` 만 갱신된다. 커뮤니티는 노드 속성에서 되읽으면 되므로 재클러스터링 없이 `to_html`+`report.generate` 로 복구 가능.

## 최종 절차 (검증됨)

```bash
CS="$HOME/OneDrive/문서/Claude_backup/claude-shared"
python -m pip install graphifyy                       # 모듈명 아닌 배포명
cd ~/.claude && python -m graphify update "$CS" --force   # root = 실경로. 출력은 $CS/graphify-out 에 생김
# 문서 semantic: detect → check_semantic_cache → 22개씩 청크 → haiku 서브에이전트 → 커버리지 검사 → 갭 재투입
# 병합: build_merge(chunks, graph_path) → cluster → to_json(force=True)
cd "$CS"
python ~/.claude/skills/graphify/ext/layer.py assign graphify-out/graph.json --write
python ~/.claude/skills/graphify/ext/semantic_search.py build graphify-out/graph.json graphify-out/.graphify_index.json
```

검증은 exit code 가 아니라 ① `GRAPH_REPORT.md` 의 Corpus Check 파일 수 ② 노드 수 ③ graph.json/index mtime 동시각 ④ 회상 쿼리 실측.

## 7. `graphify install` 은 OneDrive 경로에서 파괴적으로 실패한다 — 그리고 ext 배선을 지운다

버전 경고(`skill is from 0.8.35, package is 0.9.33`)를 없애려고 `graphify install --platform claude` 를 돌렸다. **`references/` 의 파일을 먼저 지운 뒤** `shutil.rmtree` 의 `os.rmdir` 에서 `PermissionError [WinError 5]` 로 죽었다. SKILL.md 는 안 건드린 채 references 만 소실. 백업이 없었으면 그대로 날렸다.

**스킬 디렉터리를 건드리는 install/update 계열은 실행 전 디렉터리 전체를 복사해 둘 것.** 그리고 복사본은 `skills/` **밖에** 둬라 — `skills/<name>/SKILL.md` 를 스캔하는 로더가 백업을 중복 스킬로 등록한다(실측). `claude-shared/_skill-backups/` 로 뺐다.

더 중요한 건 install 이 성공했어도 문제였다는 것: **0.9.33 스킬에는 ext 배선이 하나도 없다**(grep 0건). 0.8.35 로컬본에는 SKILL.md Step 4.5/6.5/9.5 + references 2파일에 걸쳐 11개소가 배선돼 있었다. `ext/*.py` 파일 자체는 별도 디렉터리라 살아남지만 **호출부가 사라져 기능이 죽는다.** memory `graphify_ext_integration.md` 의 "pip 업그레이드 시 패치 날아가지 않도록" 은 파일 보존만 보장하지 배선까지 지켜주지 않는다.

## 8. 그래도 업그레이드할 이유 — `extraction-spec.md` 가 캐시를 고친다

0.9.33 은 references 를 2개(`modes`·`pipeline-steps`)에서 8개로 재구성했고 그중 `extraction-spec.md` 가 **추출 프롬프트 원본**이다. 새 스킬은 그 절대경로를 `check_semantic_cache(..., prompt_file=SPEC_PATH)` / `save_semantic_cache(..., prompt_file=SPEC_PATH)` 양쪽에 넘긴다(#1939). 0.8.35 에는 이 인자가 아예 없어서 플랫·미귀속 레이아웃으로 떨어졌고, 그게 §4 의 캐시 히트 0건의 구조적 원인이다.

포팅 시 주의점(0.9.33 기준):
- **Step 4.5 번호가 이미 점유됨**(Graph health check). 로컬 레이어/인덱스 스텝은 **4.6** 으로 옮겨야 한다. 6.5·9.5 는 비어 있다.
- `/graphify search`·`/graphify tour` 는 업스트림에 **없다** — `references/query.md` 에 신설.
- 청크 경로는 **절대경로 필수**(#1392). 상대경로면 Write 가 미정의 cwd 기준으로 풀려 조용히 유실된다.
- 중간 dotfile 이 전부 `graphify-out/` 아래로 이동했다. **`graphify-out/.graphify_python` 이 없으면 새 SKILL.md 의 `$(cat graphify-out/.graphify_python)` 호출이 전부 실패한다** — install 이 실패했으므로 손으로 만들어야 했다(실측).
- 새 Part B 는 `GEMINI_API_KEY`/`GOOGLE_API_KEY` 가 있으면 Gemini 로, 없으면 Agent 툴 서브에이전트로 간다. 키가 없으면 오늘과 같은 서브에이전트 경로.
- `--watch`·커밋 훅 경로는 ext 스텝을 안 거친다 → 인덱스·투어가 그래프 뒤로 밀린다. 업스트림엔 이 경고가 없으니 `add-watch.md`·`hooks.md` 에 다시 넣어야 한다.

**`layer.py assign --write` 는 graph.json 을 다시 쓴다.** 실행 후 인덱스를 재빌드하지 않으면 graph.json 이 인덱스보다 최신이 되어 §2026-08-05 의 stale 함정이 그대로 재현된다.

관련: [[2026-07-23-graphify-junction-root-and-version]] (root 규약 원본) · [[2026-08-05-graphifyignore-applies-only-on-rebuild]] (규칙이 인덱스보다 최신이면 무효) · [[2026-07-28-graphify-update-silent-noop]] (exit 0 ≠ 일이 일어났다)
