# 웹 담당 검토용 패치

기준: sw0410/smart-building의 control.js blob `e37e054da37265f473c7e8587a4dbcd9b4afc2ea`.
이 패치는 자동 적용되지 않습니다. 승우가 검토 후 저장소 루트에서 적용할 수 있습니다.

```sh
git apply --check docs/review_only/web_control_link_handling.patch
git apply docs/review_only/web_control_link_handling.patch
```

주기적인 A의 link 보고가 노드의 새 state로 간주되어 끊김 표시를 막는 문제를 수정합니다.
정상 state에서만 수신 시각을 갱신하고 link offline 및 hello를 처리합니다.
JSON null/배열, 상태 값 범위와 phase도 검사합니다.

검증: 기준 원본에 git apply --check 통과, 실제 임시 복사본 적용 후 바이트 일치,
node 문법 검사 및 DOM 모의 객체 행동 시험 통과. 실제 브라우저·보드 통합은 별도 확인합니다.

추가 확인 사항(source=MOCK 배지, 초기 fading 표시, 버튼의 target 기준)은
../A_연동안내_20261128.md에 정리했습니다.

## gateway_rfid_tag.patch (승우 → 주현, 2026-11-30)

RFID 태그 입력을 A가 웹으로 넘기도록 하는 제안입니다. 지금 A는 `input`의 `step`·`dial`만 통과시켜서 `tag`가 A에서 버려집니다.

- `gateway/protocol.py`: `valid_uid()` 추가 (대문자 16진수 8~20자, 짝수 길이), `input/tag` 검증·정리
- `tests/test_rfid_tag.py`: 통과·거부·필드 정리·라우터 전달 4개
- 적용: 리포 최상위에서 `git apply docs/review_only/gateway_rfid_tag.patch` → `python -m pytest -q tests` (43개 통과 확인)
- 메시지 형식: `shared/protocol.md`의 RFID `tag`

> 2026-11-30: `gateway_rfid_tag.patch`는 승우 요청으로 `gateway/protocol.py`와 `tests/test_rfid_tag.py`에 적용했고 패치 파일은 지웠습니다 (테스트 43개 통과, 리허설에서 태그 → A → 웹 확인). **실물 A 보드에는 `gateway/protocol.py`를 다시 올려야 합니다.**
