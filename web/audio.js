// 크리스마스 캐럴. 음표 데이터로 Web Audio에서 직접 합성한다. 녹음 파일은 쓰지 않는다.
// 브라우저가 자동 재생을 막으므로 사용자가 버튼을 누른 뒤에만 시작한다.
import { createCarolState, advanceCarol } from './carols.js';

const MAX_VOL = { JAZZ: 0.9, GARDEN: 0.8 };      // 밝기 100일 때 구역 게인. 캐럴 음량은 슬라이더.

export function createAudio() {
  let ctx = null, master = null, analyser = null, timer = null;
  let on = false, accessAllowed = false, toggling = false, volume = 0.8;
  let onTitle = null;
  const carol = createCarolState();
  let carolBus = null, carolTime = null;
  const zones = {};                               // id → { gain, want }

  const mtof = (m) => 440 * 2 ** ((m - 69) / 12);

  function chime(t, midi, dur, vol, voice) {
    const freq = mtof(midi);
    const partials = voice === 'bell'
      ? [[1, 0.22, 'sine'], [2, 0.07, 'triangle']]
      : voice === 'choir'
        ? [[1, 0.16, 'sine'], [2, 0.035, 'triangle']]
        : voice === 'pad'
          ? [[1, 0.05, 'triangle']]
          : [[1, 0.18, 'triangle'], [1.5, 0.04, 'sine']];
    for (const [mul, gain, type] of partials) {
      const osc = ctx.createOscillator(), env = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq * mul, t);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol * gain), t + 0.03);
      env.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.12, dur));
      osc.connect(env).connect(carolBus);
      osc.start(t); osc.stop(t + dur + 0.06);
    }
  }

  function scheduleCarols(until) {
    if (carolTime == null) carolTime = ctx.currentTime;
    let guard = 0;
    while (carolTime < until && guard++ < 8) {
      const song = carol.songs[carol.index];
      const spb = 60 / song.bpm;
      const room = Math.max(0, song.length - carol.beat);
      const beats = Math.min((until - carolTime) / spb, room > 0 ? room : 0.01);
      if (!(beats > 0)) break;
      const fromIndex = carol.index;
      const events = advanceCarol(carol, beats);
      for (const note of events) {
        chime(carolTime + (note.start - note.origin) * spb, note.midi, Math.max(0.12, note.dur * spb), note.voice === 'pad' ? 0.45 : 1, note.voice);
      }
      carolTime += beats * spb;
      if (carol.index !== fromIndex) onTitle?.(carol.title);
    }
  }

  async function build() {
    ctx = new AudioContext();
    master = ctx.createGain(); master.gain.value = volume;
    const comp = ctx.createDynamicsCompressor();
    analyser = ctx.createAnalyser(); analyser.fftSize = 2048;
    master.connect(comp).connect(analyser).connect(ctx.destination);
    carolBus = ctx.createGain(); carolBus.gain.value = 0; carolBus.connect(master);
    for (const id of Object.keys(MAX_VOL)) {
      const gain = ctx.createGain(); gain.gain.value = 0; gain.connect(master);
      const z = zones[id] ??= { want: 0 };
      z.gain = gain;
      applyVolume(id);
    }
  }

  function applyCarol() {
    if (!carolBus) return;
    carolBus.gain.cancelScheduledValues(ctx.currentTime);
    carolBus.gain.setValueAtTime(accessAllowed && on ? 1 : 0, ctx.currentTime);
  }

  function applyVolume(id) {
    const z = zones[id];
    if (!z?.gain) return;
    if (!accessAllowed) {
      z.gain.gain.cancelScheduledValues(ctx.currentTime);
      z.gain.gain.setValueAtTime(0, ctx.currentTime);
    } else z.gain.gain.setTargetAtTime(on ? z.want : 0, ctx.currentTime, 0.35);   // 0.35초 정도로 부드럽게
  }

  return {
    get on() { return on; },
    get title() { return carol.title; },
    set onTitle(fn) { onTitle = typeof fn === 'function' ? fn : null; },
    setVolume(value) {
      const next = Number(value);
      if (!Number.isFinite(next)) return;
      volume = Math.max(0, Math.min(1, next));
      if (!master) return;
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(volume, ctx.currentTime, 0.05);
    },
    setAccess(allowed) {
      accessAllowed = allowed === true;
      if (!accessAllowed) { on = false; clearInterval(timer); timer = null; }
      for (const id of Object.keys(zones)) applyVolume(id);
      applyCarol();
    },
    async toggle() {
      if (!accessAllowed || toggling) return on;
      toggling = true;
      try {
        if (!ctx) await build();
        if (!accessAllowed) return false; // 음악 파일을 읽는 동안 잠겼을 수 있다.
        on = !on;
        if (on) {
          await ctx.resume();
          if (!accessAllowed) { on = false; return false; }
          carolTime = ctx.currentTime;
          onTitle?.(carol.title);
          timer = setInterval(() => scheduleCarols(ctx.currentTime + 0.25), 40);
        } else {
          clearInterval(timer); timer = null;
        }
        for (const id of Object.keys(zones)) applyVolume(id);
        applyCarol();
        return on;
      } finally {
        toggling = false;
      }
    },
    // control.js가 구역 모습이 바뀔 때마다 부른다. 실물은 보드가 보고한 실제 밝기.
    setZone(id, { level, online }) {
      if (!(id in MAX_VOL)) return;
      const z = zones[id] ??= { want: 0 };
      z.want = online ? MAX_VOL[id] * (level / 100) ** 1.5 : 0;
      if (ctx) applyVolume(id);
    },
    _debug: () => ({ ctx, master }),       // 시험용: 녹음할 때만 씀
    // 시험용: 지금 나오는 소리 크기(RMS)
    meter() {
      if (!analyser) return 0;
      const a = new Float32Array(analyser.fftSize); analyser.getFloatTimeDomainData(a);
      return Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length);
    },
  };
}
