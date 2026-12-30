# 인증 대기 MCP 커넥터 20개는 계정 단위 — 로컬로 끌 수 없다 (2026-07-28)

`plugin:bio-research:` · `plugin:engineering:` · `plugin:product-management:` · `plugin:productivity:` 네임스페이스의 MCP 서버 20개가 "authentication required" 상태로 떠 있다. **로컬 설정을 뒤지지 말 것 — 없다.**

## 1. 어디에도 없다는 것을 확인한 경로

- `claude-shared/settings.json` 의 `enabledPlugins` — 마켓플레이스 플러그인 7개뿐(cli-anything, caveman, last30days, insane-search, insane-review, ponytail, superpowers:false). 네 네임스페이스 전부 없음.
- `.claude_real/plugins/installed_plugins.json` · `known_marketplaces.json` — 동일한 7개뿐. 네 네임스페이스는 `claude plugin install` 된 적이 없다.
- `~/.claude.json` 의 `mcpServers` — 로컬 `memory-bank` 단 하나.
- `%APPDATA%\Roaming\Claude\claude_desktop_config.json` — 서버 목록 없음. `config.json` 에는 암호화된 `dxt:allowlistCache` · `oauth:tokenCacheV2` 만 있다.
- `extensions-blocklist.json` 은 편집 가능해 보이지만 claude.ai API 에서 매 동기화마다 덮어써지는 **캐시**다.

로컬에 남는 흔적은 두 가지뿐 — `.claude.json` 의 `pluginUsage` 에 붙은 `bio-research@inline` 같은 **사용 카운터**, 그리고 `.claude_real/mcp-needs-auth-cache.json` 의 항목 하나(`plugin:engineering:datadog`). 둘 다 정의가 아니라 흔적이다.

## 2. 결론

계정(`claude_max` 조직) 단위로 서버에서 해석되는 **Cowork/DXT 커넥터 팩**이다. 켜고 끄는 것은 claude.ai 커넥터 설정에서만 된다. `enabledPlugins` 에 `"engineering@inline": false` 같은 키를 넣는 것은 검증되지 않은 추측이며, 로컬에 resolve 되는 플러그인 ID 가 아니라 무시될 가능성이 높다.

## 3. 토큰 비용 — 미확정

인증 안 된 20개는 세션의 MCP 지침 블록에 나타나지 않는다(작동 중인 biorxiv·c-trials·chembl·consensus 는 나타남). 전체 도구 정의는 주입되지 않는 것으로 보이나, deferred 목록에 이름 stub 으로 남는지는 디스크만으로 판정 불가. **추정으로 채우지 말 것.**

## 4. 그래서 뭘 하나 — 거의 아무것도

이 기기의 세 도메인(트레이딩 · 리뷰논문 · Claude Code 인프라)에 걸리는 것은 `wiley` 정도(저널 전문 접근)뿐이다. `datadog`·`pagerduty` 는 SaaS 모니터링, `figma`·`amplitude`·`intercom`·`pendo`·`similarweb` 는 제품분석/디자인, `asana`·`linear`·`notion`·`slack`·`monday`·`clickup`·`atlassian` 은 팀 협업 도구 — 이 환경의 상태 추적은 `wip/`·`desks/`·`playbooks/` 평문 파일로 한다.

`github` 은 특히 불필요하다. 허용목록에 `Bash(gh gist:*)`·`Bash(gh repo:*)` 가 이미 있다. 굳이 필요하면 `claude-plugins-official` 마켓플레이스에 PAT 기반 standalone `github` 플러그인이 있어 claude.ai OAuth 없이 로컬 설치된다.

## 5. 정정 (같은 날, 사용자 스크린샷으로 발견)

위 조사는 **파일 시스템만 봤기 때문에 반쪽이다.** Claude 데스크탑 앱의 `설정 → 플러그인` 패널에 이 번들들이 목록으로 뜬다 — PDF Viewer(5), Engineering(10), Human Resources(9), Bio Research(6), Product Management(9), Productivity(4), Superpowers(136, `비활성화` 배지). 즉 **UI 에 토글이 존재한다.** superpowers 는 실제로 그 배지가 붙어 있으므로 최소한 마켓플레이스 플러그인은 토글된다(Anthropic 번들도 같은지는 미확인).

교훈: "로컬 설정 파일에 없다" ≠ "끌 수 없다". 앱 UI 가 상태를 서버 측에 들고 있을 수 있다. **설정 파일 grep 으로 못 찾으면 UI 를 먼저 확인할 것.**

**실행됨 (2026-07-28).** 사용자가 앱 패널에서 Engineering · Human Resources · Product Management · Productivity 넷을 비활성화. 스킬 32개(10+9+9+4)와 인증 막힌 MCP 서버 20개 중 17개가 제거된다. 남은 블록 서버는 Bio Research 의 4개(biorender·owkin·synapse·wiley)뿐이고 그중 유효 후보는 `wiley` 하나.

유지: Bio Research(biorxiv·chembl·consensus 인증 완료·리뷰논문 실사용) · PDF Viewer(논문 PDF) · Superpowers 는 계속 비활성(정션 14개로 대체).

판단 근거 — 그 32개는 전부 `engineering:code-review` 식 네임스페이스로 **이름만** 렌더링돼 자동 발동이 불가능했다. 즉 끄면서 잃은 실사용 능력은 없다. Engineering 만 유일하게 논쟁적이었으나 로컬 대체재(`senior-architect`, `senior-backend`, `improve-codebase-architecture`, `security-audit` + 정션 `systematic-debugging`·`test-driven-development`·`requesting-code-review`·`receiving-code-review`)가 설명까지 붙어 뜨므로 상위호환. Productivity 는 무관을 넘어 `wip/`·`desks/`·auto-memory 와 **경쟁 관계**였다.

## 재사용 룰

로컬 파일 조사는 위 1절로 끝났다 — **다시 뒤지지 말 것.** 끄고 싶으면 데스크탑 앱 `설정 → 플러그인` / `설정 → 커넥터` 패널을 볼 것.
