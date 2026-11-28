// 화면 아래 기록창에 한 줄 남기기 (cls: to-board / to-web / note / warn)
export function log(text, cls) {
  const box = document.getElementById('log');
  const d = document.createElement('div');
  d.textContent = text; if (cls) d.className = cls;
  box.appendChild(d); box.scrollTop = box.scrollHeight;
  while (box.childElementCount > 400) box.firstChild.remove();   // 오래 켜 둬도 느려지지 않게
}
