// 브라우저 모의 A. 실제 보드 config/인증과 별개인 시연용 UID·PIN이다.
export const MOCK_REGISTERED_UID = 'A1B2C3D4';
export const MOCK_REJECTED_UID = 'DEADBEEF';

export function createMockAccess(report, now = Date.now) {
  let expiresAt = 0, lastUid, method = null, digits = '', overflow = false, failures = 0, retryUntil = 0;
  const allowed = () => now() < expiresAt;
  function emit(reason) {
    report({ type: 'access', node: 'A', required: true, status: allowed() ? 'unlocked' : 'locked',
      reason, remaining_ms: allowed() ? Math.max(0, expiresAt - now()) : 0,
      reader: 'ready', method: allowed() ? method : null, keypad: 'ready', pin_configured: true,
      pin_length: digits.length, attempts_left: Math.max(0, 3 - failures),
      pin_retry_ms: Math.max(0, retryUntil - now()), ...(lastUid ? { uid: lastUid } : {}) });
  }
  function lock(reason = 'locked') { expiresAt = 0; method = null; digits = ''; overflow = false; emit(reason); }
  function refreshRetry() {
    if (retryUntil && now() >= retryUntil) { retryUntil = 0; failures = 0; }
  }
  return {
    allowed,
    lock,
    status() {
      refreshRetry();
      if (expiresAt > 0 && !allowed()) lock('expired');
      else emit('status');
    },
    tap(uid) {
      if (typeof uid !== 'string' || !/^(?:[0-9A-F]{2}){4,10}$/.test(uid)) return;
      lastUid = uid;
      if (uid !== MOCK_REGISTERED_UID) lock('unregistered');
      else if (allowed()) lock();
      else { expiresAt = now() + 300000; method = 'rfid'; digits = ''; overflow = false; emit('granted'); }
    },
    key(key) {
      if (typeof key !== 'string' || !/^[0-9*#]$/.test(key)) return;
      refreshRetry();
      if (key === '*') { if (allowed()) lock(); else { digits = ''; overflow = false; emit('pin_cleared'); } return; }
      if (retryUntil > now()) { emit('pin_locked_out'); return; }
      if (key !== '#') {
        if (digits.length < 8) digits += key; else overflow = true;
        emit('status'); return;
      }
      if (!overflow && digits === '1234') {
        digits = ''; overflow = false; failures = 0; expiresAt = now() + 300000; method = 'pin'; emit('pin_granted');
      } else {
        digits = ''; overflow = false; failures += 1;
        if (failures >= 3) retryUntil = now() + 30000;
        if (failures >= 3 && method === 'pin') lock('pin_locked_out');
        else emit(failures >= 3 ? 'pin_locked_out' : 'pin_invalid');
      }
    },
  };
}
