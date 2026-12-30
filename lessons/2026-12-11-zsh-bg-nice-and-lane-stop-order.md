# zsh 백그라운드 nice 가산과 레인 수동 정지 순서 (2026-12-11)

**상황**: `~/<project>/reactor/w2b/e1210_lane.sh`(A·G 2상 연장 동시 실행)를 Bash 도구에서 `nohup nice -n 10 ./lane.sh &` 로 띄움.

**함정과 해결**
1. **zsh 는 `&` 백그라운드 작업에 nice +5 를 더한다(BG_NICE 기본 켜짐).** `nice -n 10` 이 실제로는 nice 15 가 됐다. 다른 에이전트의 nice 10 작업에 밀려 솔버가 35 분/시뮬 s(nice 0 속도 시험은 27.7)로 느려졌다. 띄우기 전에 `setopt no_bg_nice` 를 넣고, 띄운 뒤 `ps -o nice=` 로 랭크의 nice 를 확인한다. 일반 사용자는 nice 를 낮출 수 없어서(renice 는 올리기만 됨) 다시 띄워야 한다.
2. **레인을 손으로 멈출 때 guard 를 먼저 죽이면 레인이 '끝남'으로 처리한다.** run_case 가 guard 종료를 보고 "guard exited before endTime" → CASE_DONE·LANE_DONE 표식을 남겼다. 그 표식이 남으면 벽시계 정지 루틴이 그 케이스를 건너뛴다. 멈출 때는 레인 bash(서브셸 포함) → guard → prterun 순서로 죽이고, 남은 표식을 지우고, 버린 구간 로그는 `log.twoPhaseEulerFoam.abort<t>` 로 이름만 바꿔 남긴다(prod_judge 가 mtime 순으로 이어 붙임).
3. BARAM 번들 OpenMPI 의 런처 프로세스 이름은 `mpirun` 이 아니라 `prterun` 이다. `pgrep -f 'mpirun -np'` 로는 안 잡힌다.

**적용**: 장시간 솔버를 Bash 도구에서 띄울 때는 nice 를 띄운 직후 확인한다. 멈출 때는 위 순서를 따른다.
