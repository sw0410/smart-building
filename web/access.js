// A가 판정한 건물 전체 조작 권한. 웹은 잠금/조회만 요청하고 해제는 요청하지 않는다.
const REASONS = new Set(['startup', 'granted', 'locked', 'unregistered', 'unconfigured',
  'expired', 'reader_error', 'status', 'pin_granted', 'pin_invalid', 'pin_locked_out',
  'pin_cleared', 'pin_unconfigured', 'keypad_error']);
const READERS = new Set(['ready', 'unavailable', 'disabled']);
export const ACCESS_TIMEOUT_MS = 3000;

export function validAccess(message) {
  return !!message && typeof message === 'object' && !Array.isArray(message) &&
    message.type === 'access' && (message.node === undefined || message.node === 'A') &&
    message.required === true && ['locked', 'unlocked'].includes(message.status) &&
    REASONS.has(message.reason) && READERS.has(message.reader) &&
    Number.isInteger(message.remaining_ms) && message.remaining_ms >= 0 && message.remaining_ms <= 300000 &&
    (message.uid === undefined || (typeof message.uid === 'string' && /^(?:[0-9A-F]{2}){4,10}$/.test(message.uid))) &&
    (message.method === undefined || [null, 'rfid', 'pin'].includes(message.method)) &&
    (message.keypad === undefined || ['ready', 'unconfigured', 'unavailable'].includes(message.keypad)) &&
    (message.pin_configured === undefined || typeof message.pin_configured === 'boolean') &&
    (message.pin_length === undefined || (Number.isInteger(message.pin_length) && message.pin_length >= 0 && message.pin_length <= 8)) &&
    (message.attempts_left === undefined || (Number.isInteger(message.attempts_left) && message.attempts_left >= 0 && message.attempts_left <= 3)) &&
    (message.pin_retry_ms === undefined || (Number.isInteger(message.pin_retry_ms) && message.pin_retry_ms >= 0 && message.pin_retry_ms <= 30000)) &&
    (message.status === 'locked' ? message.remaining_ms === 0 : message.remaining_ms >= 0);
}

export function createAccessGate({ send, onChange = () => {}, now = Date.now } = {}) {
  let connected = false, waitingForLock = true;
  let status = 'locked', reason = 'startup', reader = 'unavailable', uid = '';
  let clientReason = 'disconnected', lastReport = null, expiresAt = 0, lastLockRequest = 0;
  let method = null, keypad = 'unconfigured', pinConfigured = false, pinLength = 0, attemptsLeft = 3, retryUntil = 0;

  function allowed() {
    const time = now();
    return connected && !waitingForLock && status === 'unlocked' &&
      lastReport !== null && time - lastReport < ACCESS_TIMEOUT_MS && time < expiresAt;
  }
  function snapshot() {
    return { connected, allowed: allowed(), status, reason, reader, uid, clientReason,
      waitingForLock, remaining_ms: allowed() ? (expiresAt === Infinity ? 0 : Math.max(0, expiresAt - now())) : 0,
      method, keypad, pin_configured: pinConfigured, pin_length: pinLength,
      attempts_left: attemptsLeft, pin_retry_ms: Math.max(0, retryUntil - now()) };
  }
  const changed = () => onChange(snapshot());
  function requestLock(why = 'locking') {
    status = 'locked'; expiresAt = 0; waitingForLock = true; clientReason = why; pinLength = 0; method = null;
    changed();
    if (connected) { lastLockRequest = now(); send?.(JSON.stringify({ type: 'access', action: 'lock' })); }
  }
  return {
    allowed, snapshot,
    transport(state) {
      connected = state === 'connected';
      lastReport = null; reader = 'unavailable'; keypad = 'unconfigured'; pinConfigured = false;
      requestLock(connected ? 'awaiting_lock' : 'disconnected');
    },
    lock() { requestLock('locking'); },
    receive(message) {
      if (!connected || !validAccess(message)) return false;
      lastReport = now();
      reader = message.reader;
      method = message.method ?? null;
      keypad = message.keypad ?? 'unconfigured';
      pinConfigured = message.pin_configured === true;
      pinLength = message.pin_length ?? 0;
      attemptsLeft = message.attempts_left ?? 3;
      retryUntil = now() + (message.pin_retry_ms ?? 0);
      if (message.uid !== undefined) uid = message.uid;
      // 새 연결의 lock 응답을 받기 전에는 이전 세션의 unlocked 보고를 사용하지 않는다.
      if (waitingForLock && !(message.status === 'locked' && message.reason === 'locked')) {
        if (message.status === 'locked') reason = message.reason;
        changed();
        return true;
      }
      waitingForLock = false;
      status = message.status;
      if (message.reason !== 'status') reason = message.reason;
      clientReason = '';
      expiresAt = status === 'unlocked' ? (message.remaining_ms === 0 ? Infinity : now() + message.remaining_ms) : 0;
      changed();
      return true;
    },
    tick() {
      if (connected && waitingForLock && now() - lastLockRequest >= 1000) {
        lastLockRequest = now();
        send?.(JSON.stringify({ type: 'access', action: 'lock' }));
      }
      if (connected && !waitingForLock && lastReport !== null && now() - lastReport >= ACCESS_TIMEOUT_MS) {
        requestLock('timeout');
      } else if (connected && !waitingForLock && status === 'unlocked' && Number.isFinite(expiresAt) && now() >= expiresAt) {
        requestLock('expired');
      } else {
        changed();
      }
    },
  };
}
