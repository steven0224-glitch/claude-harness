# POSIX 프로세스 트리 종료 — 탐색용 ps 프로세스를 멤버에서 빼야 루프가 끝난다

- 상황: claudex-workbench 맥 포팅. Windows Job Object 대신 `ps -A -o pid=,ppid=,pgid=,stat=` 로 트리를 걷고 SIGSTOP 으로 얼린 뒤 SIGKILL 하는 구조.
- 함정: 루트가 **자기 자신**(backend 사망 감지 후 worker 가 자기 트리를 정리)일 때 `ps` 자체가 루트의 자식으로 잡힌다. `ps` PID 는 매 호출 새로 바뀌므로 "멤버 ⊆ frozen" 조건이 영원히 안 맞아 무한 루프. 손자만 SIGSTOP(T) 상태로 남고 worker 는 고아로 생존. 루트가 다른 프로세스인 경우(백엔드가 worker 를 죽임)는 증상 없음 — 그래서 첫 테스트만 통과.
- 해법: `subprocess.Popen` 으로 ps 를 띄워 `ps.pid` 를 행에서 제외. 좀비(`stat` 이 Z 로 시작)도 live 에서 제외. 트리는 루트를 먼저 죽이면 자식이 launchd 로 재부모화되므로 **전부 얼린 뒤 한 번에 kill**.
- 부수: 끊어진 stdout 파이프에서 `sys.stdout.flush()` 가 BrokenPipeError 를 내면 `os._exit` 전에 스레드가 죽는다 → flush 를 try/finally 로 감싸 exit 보장.
- 테스트 멈춤 신호: `unittest ... 2>&1 | tail` 이 안 끝나면 살아남은 고아가 stderr 파이프를 잡고 있는 것. `ps -A -o pid,ppid,stat,command` 로 ppid 1 인 테스트 자식을 먼저 확인.
