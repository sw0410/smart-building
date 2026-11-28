#!/bin/zsh
cd -- "${0:A:h}" || exit 1
python3 tools/node_console.py --simulate --demo
demo_result=$?
print ""
print "실제 보드를 쓰지 않은 PC 모의 시연입니다. 자세한 순서는 docs/A_사용안내.md를 확인하세요."
read -k 1 "?아무 키나 누르면 닫습니다."
exit "$demo_result"
