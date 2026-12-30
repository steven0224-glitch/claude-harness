# 전역 Playwright — ESM 은 NODE_PATH 무시, 브라우저는 cli.js 로 설치

2026-10-30, 맥. `dimensional-drawing` 스킬이 Playwright 렌더 검수를 요구해 전역 설치.

## 함정 2개

1. `npm i -g playwright` 후 `.mjs` 에서 `import 'playwright'` 는 `ERR_MODULE_NOT_FOUND`. ESM 로더는 `NODE_PATH` 를 안 본다. `.cjs` + `require('playwright')` + `NODE_PATH=$(npm root -g)` 로 돌리거나, 스크립트 옆에 `npm init -y && npm i playwright` (OneDrive 밖에서만).
2. `npx --yes playwright install chromium` 은 npx 캐시의 구버전 playwright(1243 빌드)를 받아 전역 1.64.1 이 요구하는 1248 과 불일치 → `Executable doesn't exist … chromium_headless_shell-1248`. 전역 버전에 맞추려면:

```bash
"$(npm root -g)/playwright/cli.js" install chromium
```

## 현재 상태

- (2026-10-30) 전역 `playwright@1.64.1`, 브라우저 `~/Library/Caches/ms-playwright/chromium-1248` + `chromium_headless_shell-1248`. 구 1243 삭제.
- (2026-11-10 실측) 캐시에 `chromium-1243`·`chromium_headless_shell-1243` 만 남음 → 전역 1.64.1 기본 launch 는 `Executable doesn't exist … 1248`. 시스템 Chrome(`channel: 'chrome'`)은 정상. 고치려면 위 `cli.js install chromium`.
- 렌더 스크립트 예: `/private/tmp/...scratchpad/dd/shot.cjs` (1800px 전체 페이지 스크린샷). 재사용 시 CJS 로 쓸 것.

## 3. 공유 스킬 폴더의 .mjs 도 같은 함정 (2026-11-10)

ESM 은 bare import 를 **import 하는 파일의 폴더** 기준으로 찾는다. 스킬 폴더(OneDrive)의 `render.mjs` 를 프로젝트에서 `node <skill>/scripts/render.mjs` 로 돌리면 프로젝트에 playwright 를 깔아도 `ERR_MODULE_NOT_FOUND … imported from …/skills/…/render.mjs`.
해결(`code-motion-video/scripts/render.mjs`): `createRequire(process.cwd() + '/')('playwright')` → 실패 시 전역 루트(`npm root -g`)로 같은 호출, 브라우저는 `channel: 'chrome'` 먼저.
