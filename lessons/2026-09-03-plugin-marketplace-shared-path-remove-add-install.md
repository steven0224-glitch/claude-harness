# 플러그인 marketplace 갱신이 "corrupted installLocation" 으로 거부되면 remove·add·install 3단계 — remove 가 플러그인까지 지운다

2026-09-03 노트북. ponytail 4.8.4 → 4.9.0 갱신 중.

## 증상

```
× Failed to update marketplace(s): Failed to refresh marketplace 'ponytail': Marketplace 'ponytail' has a corrupted installLocation (C:\Users\<desktop-user>\.claude\plugins\marketplaces\ponytail) — expected a path inside C:\Users\<laptop-user>\.claude\plugins\marketplaces.
× Failed to update plugin "ponytail@ponytail": Marketplace directory not found at C:\Users\<desktop-user>\...
```

## 원인

`~/.claude/plugins/known_marketplaces.json` 이 2-PC OneDrive 공유. 반대편 PC 에서 마지막으로 add/update 한 marketplace 는 `installLocation` 이 그쪽 프로필 절대경로(`<desktop-user>` = 데스크탑, `<laptop-user>` = 노트북 — `2026-08-13-2pc-userprofile-names-differ.md`). 이쪽 PC 에는 `marketplaces\<name>` 클론 자체가 없고, CLI 는 경로가 자기 프로필 밖이면 갱신을 거부한다. `installed_plugins.json` 은 정상이라 플러그인 **실행**은 되고 **갱신**만 막힌다.

## 절차 (3단계 전부 필요)

```
claude plugin marketplace remove <name>     # ⚠️ 플러그인도 같이 uninstall 됨
claude plugin marketplace add <owner>/<repo>
claude plugin install <name>@<name>         # update 가 아니라 install — "not installed" 상태
```

`settings.json` 의 `enabledPlugins` · `env.*_DEFAULT_MODE` 는 살아남는다(실측). 설치 후 `installed_plugins.json` 의 version·installPath 로 확인.

## 곁가지

- 이걸 하면 이제 반대편 PC 가 같은 거부를 맞는다 — 공유 파일이라 양쪽 동시 정상은 불가능. 갱신하는 쪽에서 3단계, 반대편은 다음에 갱신할 때 3단계.
- 갱신 전 upstream 확인은 marketplace 클론 대신 scratchpad 에 `git clone` 해서 `git log <installedSha>..HEAD` — marketplace 클론은 shallow 라 옛 SHA 가 없다(`unknown revision`).
- caveman 은 같은 상태로 남겨 둠(07-29판 보류 결정, auto memory `caveman-plugin-hold-at-0729`).
