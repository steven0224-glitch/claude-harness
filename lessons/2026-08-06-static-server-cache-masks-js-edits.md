# 정적 서버 캐시가 JS 수정을 가려 "고쳤는데 안 고쳐진" 오진을 만든다

**증상**: 버그를 고치고 브라우저에서 재검증했는데 **수정 전과 똑같은 실패**가 재현.
서버 파일에는 수정이 들어가 있고(`fetch('/js/x.js').then(t=>t.includes('newFn'))` → true),
페이지가 물고 있는 함수만 옛 버전(`Store.importJSON.toString().includes('normalize')` → false).

**언제**: `python -m http.server` 같은 기본 정적 서버 + `<script src="js/x.js">` 조합.
`navigate(force:true)` 도 `location.reload()` 도 통하지 않았다 — 브라우저가 조건부 요청 없이 캐시를 재사용.
2026-08-06 토플 앱 전체 점검에서, 수정한 `store.js` 의 부분-import 방어가 반영 안 돼
"수정이 무효" 로 오판할 뻔했다.

**진단 한 줄** — 서버본과 페이지본을 분리해서 본다:
```js
fetch('/js/store.js?bust='+Date.now()).then(r=>r.text()).then(t=>
  JSON.stringify({serverHas: t.includes('function normalize'),
                  pageHas: Store.importJSON.toString().includes('normalize')}))
```
`serverHas:true, pageHas:false` 면 100% 캐시. 코드 문제 찾지 말 것.

**임시 우회**(검증만 급할 때): 서버본을 받아 즉시 재실행 — 전역을 덮어쓴다.
```js
fetch('/js/store.js?bust='+Date.now()).then(r=>r.text()).then(src => { new Function(src)(); /* 재테스트 */ })
```

**항구 대책 2단**:
1. 서버가 `Cache-Control: no-store` 를 붙인다 (기본 `http.server` 를 상속해 `end_headers` 오버라이드).
2. `index.html` 의 모든 `src`/`href` 에 `?v=N` 을 달고 수정 시 범프. sed 한 줄:
   `sed -i 's/?v=4/?v=5/g' index.html`

⚠️ **Windows 함정**: 중복 실행 감지를 `socketserver.TCPServer` bind 실패(OSError)로 하면 안 된다.
`allow_reuse_address = True` 를 켜 두면 이미 점유된 포트에도 bind 가 성공해 감지가 깨지고,
0.0.0.0 리스너와 127.0.0.1 바인드도 공존한다. **HTTP 프로브**(`urllib.request.urlopen(URL, timeout=1)`)로 판정할 것.

**연관**: [[2026-07-10-preview-eval-verification-traps]] — 브라우저 검증이 통과했다고 코드가 최신이라는 뜻은 아니다.
검증 대상이 정말 방금 고친 그 코드인지부터 확인하는 습관.
