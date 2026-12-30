# `uv run --with <pkg> python 스크립트` 를 pyproject.toml 있는 폴더에서 돌리면 그 프로젝트에 `.venv`·`uv.lock` 을 만든다 (2026-10-01, 북마크 변환 일회성 스크립트)

증상: scratchpad 스크립트를 `uv run -q --with lz4 python <scratch>/bm.py` 로 돌렸을 뿐인데, 셸 cwd 가 직전 명령에서 `Projects/미국주식 자동매매`(pyproject.toml 있음)로 남아 있어 uv 가 그 프로젝트를 인식했다. 결과로 프로젝트 전체 의존성을 설치한 `.venv` 492MB 와 추적 안 되는 `uv.lock` 이 OneDrive 폴더에 생겼다. `.venv` 는 gitignore 대상이라 git status 에는 `uv.lock` 만 보여서 놓치기 쉽다.
원인: `uv run` 은 cwd 에서 위로 올라가며 프로젝트(pyproject.toml)를 찾고, 찾으면 `--with` 와 별개로 그 프로젝트 환경을 동기화한다.
조치: 일회성 스크립트는 `uv run --no-project --with <pkg> python ...` 로 돌리거나, cwd 를 scratchpad 로 옮긴 뒤 실행한다. 만들어졌으면 `stat -f %SB` 로 생성 시각이 내 실행 시각과 같은지 확인하고 `.venv`·`uv.lock` 을 지운다(uv.lock 이 git 이력에 없는지 `git log --all -- uv.lock` 로 확인).
