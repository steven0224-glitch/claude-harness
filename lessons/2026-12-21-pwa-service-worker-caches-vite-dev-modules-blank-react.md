# PWA 서비스 워커가 Vite 개발 모듈을 캐시해 React 화면이 빈다

## 문제
Vite 개발 서버(React 19, english-speaking-coach)에서 화면이 완전히 비었다. 콘솔: `Invalid hook call` + `Cannot read properties of null (reading 'useState')`.
비자명했던 점: 겉보기는 "React 사본 두 개" 문제라 Vite 사전 번들 캐시나 의존성 설치(`npm install` 을 서버 실행 중에 했음)를 의심하게 된다. 그런데 개발 서버를 재시작해도 그대로였다.

## 접근
1. 콘솔 스택의 모듈 URL 을 봤다. 같은 React 계열인데 `react-….js?v=9c72b953` 와 `react-dom_client.js?v=302d6d81` 처럼 `?v=` 해시가 달랐다. 서로 다른 최적화 회차의 파일이 한 페이지에 섞였다는 뜻이다.
2. 재시작 후에도 같은 옛 해시가 나왔다. 그래서 서버가 아니라 브라우저 쪽 캐시가 옛 파일을 돌려준다고 판단했다.
3. `public/sw.js` 를 읽었다. 같은 출처 GET 을 전부 cache-first 로 저장하고 있었다. `/node_modules/.vite/deps/…`·`/src/…` 개발 모듈까지 캐시된 것이다.

## 안 간 길
- `node_modules/.vite` 삭제·`--force` 재최적화: 원인이 브라우저 SW 캐시라 효과가 없다. 재시작만으로 같은 결과를 확인해 이 길은 접었다.
- `main.tsx` 에만 "개발 모드면 등록 해제" 코드를 넣는 것: 옛 SW 가 `main.tsx` 자체를 캐시에서 주므로 새 코드가 실행되지 않는다.

## 결정 근거
SW 스크립트(`sw.js`) 갱신 확인은 SW 를 거치지 않고 네트워크로 간다. 그래서 `sw.js` 를 바꾸는 것이 옛 SW 를 걷어내는 유일한 확실한 입구다.
- `sw.js`: 캐시 이름 v1 → v2(활성화 때 옛 캐시 삭제), cache-first 대상을 `/assets/`(해시 붙은 빌드 산출물)와 셸 파일로만 좁힘.
- 등록은 `main.tsx` 에서 `import.meta.env.PROD` 일 때만, 개발 모드는 `getRegistrations()` → `unregister()`.
- `index.html` 인라인 등록 스크립트는 개발·빌드를 구분하지 못해 지웠다.

## 재사용 룰
같은 패키지 계열 모듈의 `?v=` 해시가 섞이고 서버 재시작으로도 안 고쳐지면, 서비스 워커 캐시부터 의심한다. 통하지 않는 조건: SW 가 없는 페이지(`navigator.serviceWorker.getRegistrations()` 가 0개)라면 Vite 최적화 캐시·중복 설치 쪽이다.

## 검증
- 데스크톱 미리보기: `r.update()` 후 `caches.keys()` = `["esc-shell-v2"]`, 다시 열자 로그인 화면 텍스트 렌더, 등록 0개.
- iOS 시뮬레이터 Safari: 두 번 열어 SW 갱신 후 로그인 화면 렌더 → mock 모드 홈·연습·턴·교정 시트까지 동작.
- 파일: `public/sw.js`, `src/client/main.tsx`, `index.html`(~/dev/english-speaking-coach).
