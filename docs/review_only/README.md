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
