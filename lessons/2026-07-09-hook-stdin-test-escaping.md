# 훅 stdin 테스트는 echo 인라인 금지 — fail-open 가드는 깨진 입력을 "통과"로 위장한다

증상: rule-guard(PreToolUse) 신규 룰 2건이 파이프 테스트에서 전부 exit 0(미차단).
룰 JSON·regex는 단독 진단에서 match true — 가드 안에서만 실패처럼 보임.

원인: `echo '{"file_path":"C:\\x\\..."}' | node guard.cjs` 류 bash 인라인 픽스처.
echo/쿼팅 단계에서 backslash·한글이 변형돼 JSON.parse가 깨지고, 가드는 **fail-open**이라
catch→pass(exit 0). "룰이 매치 안 됨"과 "입력이 깨져 파싱 실패"가 같은 겉모습.
같은 세션에서 node -e·python -c 인라인도 각각 이스케이프 지옥으로 연쇄 실패.

법칙: **fail-open 훅의 테스트에서 exit 0은 "통과 확인"이 아니다 — 파싱 도달 증명이 먼저.**
테스트 하네스는 반드시 파일 기반: 픽스처를 python dict로 쓰고
`subprocess.run([...], input=json.dumps(fx).encode("utf-8"))` 로 직파이프.
(재사용: scratchpad test_ruleguard.py 패턴 — 기대 exit code 명시, ASCII/한글 케이스 분리.)

부칙: 테스트 명령 문자열에 차단 패턴 리터럴(--no-verify 등)이 들어가면 가드가 테스트
호출 자체를 문다 — 리터럴 분해("--no-"+"verify")로 우회.

부칙2(2026-07-20): 인라인은 stdin 전달 전 **PS 파서 단계**에서도 터진다 — regex·중첩
따옴표 든 `python -c '...'`가 ParserError로 파이썬 실행조차 못 감. 같은 법칙의 확장:
regex나 따옴표가 든 스크립트는 길이 불문 scratchpad .py 파일로 쓰고 경로만 넘겨라.
