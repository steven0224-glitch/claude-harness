#!/usr/bin/env bash
# mac-setup-links.sh — macOS 쪽 ~/.claude 배선 (Windows 의 mklink /J 정션 세트에 대응, 2026-09-25)
# 멱등. 다른 PC 에서 스킬이 추가·삭제되면 이 스크립트를 다시 돌린다 (링크는 머신 로컬, OneDrive 미동기화).
# 설계: OneDrive 트리 안에는 심링크를 만들지 않는다 → ~/.claude/skills 는 로컬 실디렉터리 + 스킬별 심링크.
#       (Windows 는 skills 전체를 정션으로 걸고 superpowers 14개를 claude-shared/skills 안에 정션으로 두었다.)
set -euo pipefail
SHARED="$(cd "$(dirname "$(python3 -c 'import os,sys;print(os.path.realpath(sys.argv[1]))' "$0")")/.." && pwd)"
CL="$HOME/.claude"
DRY="${1:-}"
mkdir -p "$CL"

link() { # link <target> <linkpath>
  local t="$1" l="$2"
  if [ -L "$l" ]; then
    [ "$(readlink "$l")" = "$t" ] && { echo "  ok    $l"; return; }
    [ -n "$DRY" ] || ln -sfn "$t" "$l"; echo "  relink $l -> $t"; return
  fi
  if [ -e "$l" ]; then
    [ -n "$DRY" ] || mv "$l" "$l.pre-share.bak"; echo "  moved $l -> $l.pre-share.bak"
  fi
  [ -n "$DRY" ] || ln -sfn "$t" "$l"; echo "  new   $l -> $t"
}

echo "[dirs]"
for d in agents commands hooks rules lessons plans workflows skillsets scripts superpowers wip graphify-out output-styles; do
  [ -d "$SHARED/$d" ] || { echo "  skip  $d (없음)"; continue; }
  link "$SHARED/$d" "$CL/$d"
done

echo "[files]"
for f in CLAUDE.md .graphifyignore skills-lock.json; do
  [ -f "$SHARED/$f" ] && link "$SHARED/$f" "$CL/$f"
done
# settings.json 은 심링크가 아니라 실파일 (2026-11-12). rename 으로 쓰는 설치기가 링크를 세 번 끊었다
# (lessons/2026-10-01-gptaku-setup-atomic-rename-breaks-settings-symlink.md). 정본은 ~/.claude/settings.json,
# settings.mac.json 은 ConfigChange·SessionStart 훅이 갱신하는 백업 사본. 여기선 실파일이 없을 때만 사본에서 복원한다.
if [ -f "$SHARED/settings.mac.json" ]; then
  if [ -f "$CL/settings.json" ] && [ ! -L "$CL/settings.json" ]; then
    echo "  ok    $CL/settings.json (실파일 유지)"
  else
    [ -n "$DRY" ] || { rm -f "$CL/settings.json"; cp -p "$SHARED/settings.mac.json" "$CL/settings.json"; }
    echo "  copy  $SHARED/settings.mac.json -> $CL/settings.json"
  fi
else
  echo "  skip  settings.json (settings.mac.json 없음 — 먼저 만들 것)"
fi

echo "[skills]"
SK="$CL/skills"
if [ -L "$SK" ]; then echo "  ~/.claude/skills 가 심링크입니다 — 실디렉터리여야 합니다. 중단."; exit 1; fi
mkdir -p "$SK"
n_new=0; n_ok=0; n_skip=0
reg() { # reg <skilldir>
  local s="$1" name; name="$(basename "$s")"
  [ -f "$s/SKILL.md" ] || return 0
  local l="$SK/$name"
  if [ -L "$l" ]; then
    if [ "$(readlink "$l")" = "$s" ]; then n_ok=$((n_ok+1)); else [ -n "$DRY" ] || ln -sfn "$s" "$l"; echo "  relink $name"; fi
  elif [ -e "$l" ]; then
    echo "  skip  $name (로컬 실디렉터리 존재 — 수동 확인)"; n_skip=$((n_skip+1))
  else
    [ -n "$DRY" ] || ln -s "$s" "$l"; n_new=$((n_new+1))
  fi
}
for s in "$SHARED"/skills/*/; do
  s="${s%/}"; case "$(basename "$s")" in _*|synced|*.bak*) continue;; esac
  reg "$s"
done
for s in "$SHARED"/superpowers/skills/*/; do reg "${s%/}"; done
# _scoped/ 스킬은 Windows 와 같이 프로젝트 스코프로 둔다(2026-09-25 2차 결정) — 링크는
# `node scripts/scope-skill.mjs --rebuild-links` 가 <project>/.claude/skills/<name> 에 만든다.
# 전역 등록으로 되돌리려면 MAC_LINK_SCOPED=1 로 실행.
if [ -n "${MAC_LINK_SCOPED:-}" ]; then
  for s in "$SHARED"/skills/_scoped/*/; do reg "${s%/}"; done
fi
# 정리: 대상이 사라진 심링크(스킬이 _archive/_scoped 로 이동) + MAC_LINK_SCOPED 미설정 시 _scoped 를 가리키는 심링크
n_prune=0
for l in "$SK"/*; do
  [ -L "$l" ] || continue
  if [ ! -e "$l" ] || { [ -z "${MAC_LINK_SCOPED:-}" ] && case "$(readlink "$l")" in */skills/_scoped/*) true;; *) false;; esac; }; then
    [ -n "$DRY" ] || rm "$l"; echo "  prune $(basename "$l")"; n_prune=$((n_prune+1))
  fi
done
echo "  skills: new=$n_new ok=$n_ok skipped=$n_skip pruned=$n_prune total_links=$(find "$SK" -maxdepth 1 -type l | wc -l | tr -d ' ')"
echo "done${DRY:+ (dry-run)}"
