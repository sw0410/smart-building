// 실제 연결: Chrome/Edge의 Web Serial로 A 보드(USB)와 한 줄 JSON을 주고받는다.
// mock.js와 똑같은 모양의 link { send(line), onLine } 를 돌려주므로 control.js는 둘을 구분하지 않는다.
// 주의: connect()는 반드시 버튼 클릭 안에서 불러야 한다 (브라우저 보안 규칙).
import { log } from './log.js';

export function createSerialLink({ baudRate = 115200 } = {}) {
  let port = null, writer = null, reader = null;
  const encoder = new TextEncoder();

  const link = {
    onLine: null,                 // control.js가 채운다: 보드에서 한 줄 오면 부를 함수
    onStatus: null,               // main.js가 채운다: 'connected' | 'disconnected' | 'error'
    get connected() { return !!writer; },

    async connect() {
      if (!('serial' in navigator)) {
        log('이 브라우저는 Web Serial을 지원하지 않습니다. Chrome이나 Edge로 localhost에서 여세요.', 'warn');
        link.onStatus?.('error');
        return;
      }
      try {
        port = await navigator.serial.requestPort();       // 사용자가 A 보드 포트를 고른다
        await port.open({ baudRate });
      } catch (e) {
        log('포트를 열지 못했습니다: ' + e.message + ' (Thonny가 포트를 잡고 있지 않은지 확인)', 'warn');
        link.onStatus?.('error');
        return;
      }
      writer = port.writable.getWriter();
      log('A 보드 연결됨', 'note');
      link.onStatus?.('connected');
      readLoop();
    },

    async disconnect() {
      try { await reader?.cancel(); } catch {}
      try { writer?.releaseLock(); } catch {}
      try { await port?.close(); } catch {}
      writer = null; reader = null; port = null;
      link.onStatus?.('disconnected');
    },

    send(line) {
      if (!writer) { log('웹 → 보드: ' + line + '  (보드 미연결, 전달 안 됨)', 'warn'); return; }
      log('웹 → 보드: ' + line, 'to-board');
      writer.write(encoder.encode(line + '\n')).catch((e) => log('보내기 실패: ' + e.message, 'warn'));
    },
  };

  // 받은 데이터를 줄바꿈 단위로 모은다. 한 번 읽은 덩어리가 메시지 하나라고 가정하지 않는다.
  async function readLoop() {
    let buf = '';
    reader = port.readable.pipeThrough(new TextDecoderStream()).getReader();
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += value;
        const lines = buf.split(/\r?\n/);
        buf = lines.pop();                                  // 마지막 조각은 아직 줄이 안 끝남
        for (const l of lines) if (l.trim()) link.onLine?.(l.trim());
        if (buf.length > 4096) buf = '';                    // 줄바꿈 없는 쓰레기가 쌓이지 않게
      }
    } catch (e) {
      log('연결이 끊겼습니다: ' + e.message, 'warn');
    } finally {
      try { reader.releaseLock(); } catch {}
      try { writer?.releaseLock(); } catch {}
      try { await port?.close(); } catch {}
      writer = null; reader = null; port = null;
      link.onStatus?.('disconnected');
    }
  }

  // USB를 뽑으면 브라우저가 알려 준다
  if ('serial' in navigator) {
    navigator.serial.addEventListener('disconnect', (e) => { if (e.target === port) log('A 보드 USB가 빠졌습니다', 'warn'); });
  }
  return link;
}
