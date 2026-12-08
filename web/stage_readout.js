// 프로젝터 하단 한 줄. 문, 트리, 조명, 눈, 캐럴.
export function stageMarkup({ open, jazz, garden, snow, carolOn }) {
  return `<span class="${open ? 'open' : 'shut'}">${open ? '문 열림' : '문 잠김'}</span>`
    + `<span>트리 ${jazz}</span><span>조명 ${garden}</span><span>눈 ${snow}%</span>`
    + `<span>캐럴 ${carolOn ? '켜짐' : '꺼짐'}</span>`;
}
