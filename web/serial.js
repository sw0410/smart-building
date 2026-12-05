// 연결마다 reader/writer를 분리하며, 연결 상태 변화는 control.js의 전역 인증을 즉시 잠근다.
import { log } from './log.js';

export function createSerialLink({ baudRate = 115200 } = {}) {
  let session = null, connecting = false;
  const encoder = new TextEncoder();
  const link = {
    kind: 'serial', onLine: null, onStatus: null,
    get connected() { return !!session && !session.stopping; },
    async connect() {
      if (session || connecting) return;
      if (!('serial' in navigator)) {
        log('Chrome이나 Edge에서 localhost로 열어 주세요. 이 브라우저는 Web Serial을 지원하지 않습니다.', 'warn');
        link.onStatus?.('error'); return;
      }
      connecting = true;
      let port;
      try {
        port = await navigator.serial.requestPort();
        await port.open({ baudRate });
        const current = { port, writer: port.writable.getWriter(), reader: null, stopping: false, done: null };
        session = current;
        log('A 보드 연결됨', 'note');
        link.onStatus?.('connected'); // 수신 전에 새 세션의 잠금을 먼저 요청한다.
        current.done = readLoop(current);
      } catch (error) {
        try { await port?.close(); } catch {}
        log('포트를 열지 못했습니다: ' + error.message + ' (Thonny 포트 점유 확인)', 'warn');
        link.onStatus?.('error');
      } finally {
        connecting = false;
      }
    },
    async disconnect() {
      const current = session;
      if (!current) return;
      current.stopping = true;
      link.onStatus?.('disconnected'); // reader.cancel/port.close를 기다리기 전 즉시 잠금
      try { await current.reader?.cancel(); } catch {}
      await current.done;
    },
    send(line) {
      const current = session;
      if (!current || current.stopping) return;
      log('웹 → 보드: ' + line, 'to-board');
      current.writer.write(encoder.encode(line + '\n')).catch(error => {
        if (session !== current || current.stopping) return;
        log('보내기 실패: ' + error.message, 'warn');
        void link.disconnect();
      });
    },
  };
  async function readLoop(current) {
    const decoder = new TextDecoder();
    let buffer = '', discarding = false;
    try {
      current.reader = current.port.readable.getReader();
      while (!current.stopping) {
        const { value, done } = await current.reader.read();
        if (done || current.stopping || session !== current) break;
        const text = decoder.decode(value, { stream: true });
        for (const character of text) {
          if (character === '\n') {
            if (!discarding && buffer.trim()) link.onLine?.(buffer.trim());
            buffer = ''; discarding = false;
          } else if (!discarding) {
            if (buffer.length >= 4096) { buffer = ''; discarding = true; }
            else buffer += character;
          }
        }
      }
    } catch (error) {
      if (!current.stopping) log('연결이 끊겼습니다: ' + error.message, 'warn');
    } finally {
      current.stopping = true;
      if (session === current) link.onStatus?.('disconnected');
      try { current.reader?.releaseLock(); } catch {}
      try { current.writer.releaseLock(); } catch {}
      try { await current.port.close(); } catch {}
      if (session === current) session = null;
    }
  }
  if ('serial' in navigator) {
    navigator.serial.addEventListener('disconnect', event => {
      if (session && (event.port || event.target) === session.port) {
        log('A 보드 USB가 빠졌습니다', 'warn');
        void link.disconnect();
      }
    });
  }
  return link;
}
