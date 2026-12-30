# CoreAudio 프로세스 객체의 IsRunningInput/Output 은 알림이 오지 않는다

2026-12-26, macOS 27.3, achird notch 마이크 표시.

- `kAudioProcessPropertyIsRunningInput`·`IsRunningOutput` 에 리스너를 걸면 등록은 noErr 인데 값이 바뀌어도 블록이 불리지 않는다. 값 읽기는 정확하다.
- `kAudioProcessPropertyIsRunning`, `kAudioProcessPropertyDevices`(해당 scope), 와일드카드 선택자는 온다. 출력 중인 앱이 입력을 나중에 켜는 경우까지 잡으려면 와일드카드로 듣고 다시 읽는다.
- 장치의 `DeviceIsRunningSomewhere` 로 마이크 사용을 판단하면 입출력 겸용 장치(USB 헤드셋)는 재생만 해도 켜진 것으로 나온다.
- 확인법: 볼륨 0 의 `AVAudioEngine` 을 켰다 껐다 하는 작은 프로그램 + 실제 소스에서 속성만 Output 으로 바꿔 돌리기. 마이크 권한 창 없이 알림 경로를 잴 수 있다.
- 공개 앱(Atoll)도 IsRunningInput 에 리스너를 걸어 두었다. 참고 코드가 그렇다고 동작한다는 뜻은 아니다.
