# nodes/C/ — C 보드(옥상 정원) 설정 (담당: 인혜)

`config.py` (`NODE_ID = "GARDEN"`). 보드에 올릴 때는 `nodes/common/`의 4개 파일과 함께 `config.py` 이름 그대로 저장.

- 총 **5개 Python 파일**: `main.py`, `node_runtime.py`, `io_devices.py`, `transport.py`, C의 `config.py`.
- 기본 `LINK_MODE = "UART_RUN"`으로 A와 연결한다. 개별 USB 시험만 `"USB_TEST"`로 바꾸고, 통합 전에 되돌려 재시작한다.
- LED GP15, 버튼 GP14, UART0 TX GP0 / RX GP1은 기존과 같다. 가변저항은 기본 `DIAL_PIN = None`이며 장착할 때만 GP26을 설정한다.
- 카드·키패드 인증은 A만 담당한다. C에는 RFID 리더기와 관련 설정·드라이버가 없다.
- 이전 버전의 `rfid.py`, `mfrc522.py`, `mfrc522-LICENSE.txt`가 보드에 남아 있다면 삭제한다. 상세 업로드 절차는 `nodes/common/README.md` 참고.

## 기본 배선

전원을 뺀 뒤 연결한다. 부품면에서 USB가 위인 방향의 물리 번호다.

| 연결 시작 | 연결 끝 |
|---|---|
| C GP15 (물리 20) | 330Ω 저항 → LED 긴 다리(+) |
| LED 짧은 다리(−) | C GND (물리 18) |
| C GP14 (물리 19) | 버튼 → C GND (물리 18, 레일로 분기) |
| C GP0/TX (물리 1) | A GP5/RX (물리 7) |
| C GP1/RX (물리 2) | A GP4/TX (물리 6) |
| C GND (물리 3) | A GND (물리 8) |

4다리 버튼은 항상 연결된 같은 쪽 두 다리 대신 **눌렀을 때 연결되는 두 접점**을 사용한다. C 기본 구성에는 가변저항이 없다. C도 자기 USB로 전원을 공급하고 A와 전원 레일끼리는 연결하지 않는다.

[세 보드 업로드·시험 순서](../../docs/ABC_SETUP.md)
