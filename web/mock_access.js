// 브라우저 모의 A. 실제 보드 config/인증과 별개인 시연용 UID다.
// 키패드는 꺼 둔다. 등록 카드만 문을 열고, ACCESS_TIMEOUT_MS = 0 과 같이 자동으로 다시 잠그지 않는다.
export const MOCK_REGISTERED_UID = 'A1B2C3D4';
export const MOCK_REJECTED_UID = 'DEADBEEF';
export const MOCK_KEYPAD_ENABLED = false;
export const MOCK_ACCESS_TIMEOUT_MS = 0;

export function createMockAccess(report, now = Date.now) {
  let expiresAt = 0, lastUid, method = null;
  const allowed = () => expiresAt === Infinity || now() < expiresAt;
  function emit(reason) {
    report({ type: 'access', node: 'A', required: true, status: allowed() ? 'unlocked' : 'locked',
      reason, remaining_ms: allowed() ? (expiresAt === Infinity ? 0 : Math.max(0, expiresAt - now())) : 0,
      reader: 'ready', method: allowed() ? method : null, keypad: 'unavailable', pin_configured: false,
      pin_length: 0, attempts_left: 3, pin_retry_ms: 0, ...(lastUid ? { uid: lastUid } : {}) });
  }
  function lock(reason = 'locked') { expiresAt = 0; method = null; emit(reason); }
  function grant() {
    expiresAt = MOCK_ACCESS_TIMEOUT_MS === 0 ? Infinity : now() + MOCK_ACCESS_TIMEOUT_MS;
    method = 'rfid';
    emit('granted');
  }
  return {
    allowed,
    lock,
    status() {
      if (expiresAt !== Infinity && expiresAt > 0 && !allowed()) lock('expired');
      else emit('status');
    },
    tap(uid) {
      if (typeof uid !== 'string' || !/^(?:[0-9A-F]{2}){4,10}$/.test(uid)) return;
      lastUid = uid;
      if (uid !== MOCK_REGISTERED_UID) lock('unregistered');
      else if (allowed()) lock();
      else grant();
    },
    key() {},
  };
}
