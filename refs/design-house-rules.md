# Design house rules

Local additions to the web UI design skills. Lives here, not inside the `impeccable` plugin, because plugin and `npx impeccable update` updates replace its skill folder. Loaded via the pointer in CLAUDE.md §1. Source: `landing-page-design` in elayadesign/ai-design-skills (MIT), adopted 2026-10-28. 2026-11-17: that skill and `figma-designer` installed in full; `landing-conversion` (its Part A, adapted) moved to `skills/_archive/`; Refero DESIGN.md library added.

## Precedence

1. The user's explicit request.
2. The project's `DESIGN.md`, when one exists. Its colors, type, spacing, radius, shadows and motion replace the value sections of the skills below.
3. The design skills. `impeccable` is the entry point for UI work and owns critique, audit and polish. `landing-page-design` owns landing and marketing pages: Part A for strategy and copy, Part B for visual values when the project has no `DESIGN.md`. Its scope line claims all web UI; do not apply its Part B to app UI or dashboards. `figma-designer` applies only when working in a Figma file through the Figma MCP.
   `vibe-design-refinement` (added 2026-11-19, Charles Liu reels) ranks below `impeccable`: where they disagree, `impeccable`'s bans and AI-cluster calibration win (`craft-floor.md` Refuse list, including the eyebrow ban; `new-work.md` font defaults and the cream/serif/terracotta cluster). Its trend list ("디자인 트렌드 20가지", e.g. 크림색 배경, 제목 위 대문자 라벨) and font and color examples are observations, not an exemption from those rules. Use it for the details `impeccable` does not cover: interaction specs, typography micro-details, and Korean wording of implementation conditions.
   `responsive-strategy` (added 2026-12-22, batuhankarasakal/Skills) owns breakpoints, container queries, fluid `clamp()` values, viewport units, the on-screen keyboard, safe areas and layout shifts between sizes. `mobile-native` keeps touch feel (tap highlight, sticky hover, pull-to-refresh). Its type and space numbers are defaults: `DESIGN.md` tokens win. It names sibling skills that are not installed (`hit-targets`, `layout-primitives`, `type-system` and others); skip those pointers. Its `responsive-strategy.js` command line prints nothing when run through the `~/.claude/skills` symlink (2026-12-22): run it from the real path under `claude-shared/skills/`, or from the copy in the project.
4. Framework and template defaults.

## DESIGN.md from Refero

- Library: `claude-shared/design-md/refero/`. `INDEX.md` lists each style with theme and a one-line tagline. The 20 styles featured on styles.refero.design were saved on 2026-11-17.
- Starting a site: pick a style from `INDEX.md` that fits the brief, or ask the user to pick one. Copy it to the project root as `DESIGN.md`, then build. Each file ends with a Quick Start (CSS custom properties, Tailwind v4); use it as the token source.
- A style that is not in the library: `python3 claude-shared/scripts/refero_design_md.py <style URL or UUID>`. It fetches one page at a time and checks robots.txt first. robots.txt blocks AI crawlers from the site, so never mirror the catalog.
- The files are Refero's readings of real brand sites, not brand guides. Take the direction: palette logic, type rhythm, density, radius, do's and don'ts. Do not take the identity: brand name, logo, product imagery or copy. On a public page, change enough (for example the accent or the display face) that the page does not pass as that brand.
- Korean pages: the files name Latin fonts. Pair them with a Korean face and apply `korean-html`.

## Product UI and dashboards

Added 2026-12-28. For app UI or a dashboard in a project with no `DESIGN.md`, read `claude-shared/refs/product-ui-systems.md` and pick one system before building. Landing and marketing pages keep using the Refero library.

Restated from `prathameshagrawal/design-anti-slop` and `LeoStehlik/no-slop-ui`:

- Before drawing a chart on a product screen, write the question it answers as one sentence. If no sentence fits, leave the chart out.
- A headline number shows its unit and what it is compared with (earlier period or target). With nothing to compare, put it in a table or a sentence instead of a large stat card.
- A before/after comparison starts both sides in the same state: records, sort, filter, selection, scroll position, viewport, theme. When the new default state is itself the change, say so and also compare from a neutral start.

## Effect libraries

Added 2026-12-28. Before adding a number animation, flip clock, timer, cursor effect, confetti or decorative button, read `claude-shared/refs/ui-effect-picks.md`. Add decoration when the user asks for it or `DESIGN.md` calls for it.

## Keep design corrections

Added 2026-12-28, from `learn-taste` in `emilkowalski/skills` (MIT). When the user changes a visual choice (says so, edits the value, or reverts it) and a fresh agent building another component would likely repeat it, propose one line for the project's `DESIGN.md`: the rule with its value or token, and the user's reason (mark a guessed reason as inferred). Write it once the user agrees.

## Korean landing copy

Kept from the archived `landing-conversion`. Use with `landing-page-design` Part A.

- Headline formulas: "{고통} 없이 {결과}" · "{대상}을 위한 {카테고리}" · "{기간} 만에 {결과}".
- Primary CTA: a verb plus what they get ("체크리스트 받기"). Never "자세히 보기" as the primary CTA.

## Nested radius

When a rounded shape sits inside another with a gap under 32px: inner radius = outer radius − gap. Apply only when the result is greater than 2px; otherwise square the inner shape. Example: outer 16px with 8px padding → inner 8px.

## State check before "done" (all UI)

Before calling any screen done, render it with real content in four states: empty, loading, error, and the longest realistic text (a long Korean title, a long name, a large number). In the report, list which states were rendered, and say plainly which ones could not be rendered and why. Adopted 2026-12-21 from the ThinkUI anti-slop gate (@Dionisselamii list), without its paid MCP.

## Ship requirements (public pages)

Check before calling a public page done; skip for internal tools and prototypes. In an audit, report each missing item as P2 (P1 if a form or legal link is broken).

- `<title>`, meta description, `og:title` / `og:description` / `og:image`, social card tag
- Branded favicon
- Privacy policy and terms links in the footer; cookie consent where the jurisdiction requires it
- A branded 404 and a way back from every page
- Client-side validation for required fields and email format, with inline errors
- Skip-to-content link; semantic `<nav>` / `<main>` / `<section>`; alt text on meaningful images
- No dead links: a control pointing at `#` is either wired or visibly disabled; the current page is marked in navigation
