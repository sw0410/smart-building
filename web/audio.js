// 음악: 재즈바와 옥상 정원의 소리. 조명이 켜지면 들리고, 밝기에 따라 볼륨이 바뀐다.
// 기본은 브라우저에서 직접 합성한 소리 (파일·저작권 걱정 없음).
// web/audio/jazz.mp3, web/audio/garden.mp3 가 있으면 그 파일을 반복 재생한다 (무료 음원으로 바꿀 때).
// 브라우저 규칙상 사용자가 버튼을 눌러야 소리를 낼 수 있다 → main.js의 "소리 켜기" 버튼.

const MAX_VOL = { JAZZ: 0.9, GARDEN: 0.8 };      // 밝기 100일 때 구역별 최대 볼륨
const FILES = { JAZZ: 'audio/jazz.mp3', GARDEN: 'audio/garden.mp3' };

export function createAudio() {
  let ctx = null, master = null, analyser = null, noise = null, timer = null;
  let on = false, accessAllowed = false, toggling = false;
  const zones = {};                               // id → { gain, want, engine }

  const mtof = (m) => 440 * 2 ** ((m - 69) / 12);

  function makeNoise() {
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }
  // 짧은 소리 하나: 발진기 → 필터 → 엔벨로프 → out
  function tone(out, t, freq, { type = 'sine', dur = 0.4, vol = 0.1, attack = 0.005, cutoff = 4000, glideTo = null } = {}) {
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + dur);
    f.type = 'lowpass'; f.frequency.value = cutoff;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g).connect(out);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function hit(out, t, { hp = 6000, dur = 0.15, vol = 0.1 } = {}) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; f.type = 'highpass'; f.frequency.value = hp;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(out);
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.02);
  }

  // ───────── 재즈바: 워킹 베이스 + 라이드 심벌 + 피아노 컴핑 (Dm7 | G7 | Cmaj7 | A7) ─────────
  function jazzEngine(out) {
    const beat = 60 / 112, swing = beat * 2 / 3;
    const bass = [[38, 41, 45, 44], [43, 47, 50, 49], [48, 52, 55, 46], [45, 49, 52, 51]];
    const comp = [[53, 57, 60, 64], [53, 57, 59, 64], [52, 55, 59, 62], [55, 59, 61, 66]];
    let next = ctx.currentTime + 0.1, step = 0;
    return {
      schedule(until) {
        while (next < until) {
          const bar = Math.floor(step / 4) % 4, b = step % 4;
          tone(out, next, mtof(bass[bar][b]), { type: 'triangle', dur: beat * 0.95, vol: 0.32, cutoff: 900 });
          hit(out, next, { hp: 7000, dur: 0.22, vol: b % 2 ? 0.06 : 0.04 });            // 라이드
          if (b === 1 || b === 3) {
            hit(out, next + swing, { hp: 7000, dur: 0.12, vol: 0.035 });                // 스윙 엇박
            hit(out, next, { hp: 9000, dur: 0.04, vol: 0.03 });                         // 하이햇
          }
          const compHere = (b === 1 && Math.random() < 0.8) || (b === 3 && Math.random() < 0.4);
          if (compHere) {
            const t = next + swing;
            for (const m of comp[bar]) tone(out, t, mtof(m), { type: 'triangle', dur: 0.5, vol: 0.035, cutoff: 2200 });
          }
          if (b === 0 && Math.random() < 0.35) {                                        // 가끔 높은 음 한두 개
            const m = comp[bar][(Math.random() * 4) | 0] + 12;
            tone(out, next + beat * 2, mtof(m), { type: 'sine', dur: 0.9, vol: 0.04, cutoff: 3000 });
          }
          next += beat; step++;
        }
      },
    };
  }

  // ───────── 옥상 정원: 잔잔한 화음 + 바람 + 새소리 + 가끔 맑은 음 ─────────
  function gardenEngine(out) {
    const pad = ctx.createGain(); pad.gain.value = 0.045; pad.connect(out);
    const padFilter = ctx.createBiquadFilter(); padFilter.type = 'lowpass'; padFilter.frequency.value = 1400; padFilter.connect(pad);
    const chords = [[60, 64, 67, 71], [57, 60, 64, 67], [65, 69, 72, 76], [60, 64, 67, 74]];
    const oscs = chords[0].map((m, i) => {
      const o = ctx.createOscillator(); o.type = i % 2 ? 'triangle' : 'sine';
      o.frequency.value = mtof(m); o.detune.value = (i - 1.5) * 4;
      o.connect(padFilter); o.start(); return o;
    });
    const wind = ctx.createBufferSource(); wind.buffer = noise; wind.loop = true;
    const wf = ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 500; wf.Q.value = 0.6;
    const wg = ctx.createGain(); wg.gain.value = 0.025;
    const lfo = ctx.createOscillator(), lfoGain = ctx.createGain();
    lfo.frequency.value = 0.08; lfoGain.gain.value = 0.02; lfo.connect(lfoGain).connect(wg.gain); lfo.start();
    wind.connect(wf).connect(wg).connect(out); wind.start();

    const penta = [72, 74, 76, 79, 81, 84];
    let nextChord = ctx.currentTime + 8, chordIdx = 0, nextBird = ctx.currentTime + 0.5, nextPluck = ctx.currentTime + 1;
    return {
      schedule(until) {
        while (nextChord < until) {
          chordIdx = (chordIdx + 1) % chords.length;
          oscs.forEach((o, i) => o.frequency.setTargetAtTime(mtof(chords[chordIdx][i]), nextChord, 1.5));
          nextChord += 8;
        }
        while (nextBird < until) {                         // 새: 짧게 '삐삐' 2~5번
          const pan = ctx.createStereoPanner(); pan.pan.value = Math.random() * 1.6 - 0.8; pan.connect(out);
          const n = 2 + ((Math.random() * 4) | 0), f0 = 2400 + Math.random() * 1800, up = Math.random() < 0.5;
          for (let i = 0; i < n; i++) {
            const t = nextBird + i * (0.09 + Math.random() * 0.05);
            tone(pan, t, f0, { dur: 0.07 + Math.random() * 0.05, vol: 0.05, glideTo: f0 * (up ? 1.35 : 0.75), cutoff: 9000 });
          }
          nextBird += 0.7 + Math.random() * 2.2;
        }
        while (nextPluck < until) {                        // 가끔 맑은 음 (펜타토닉)
          const m = penta[(Math.random() * penta.length) | 0];
          tone(out, nextPluck, mtof(m), { type: 'triangle', dur: 1.6, vol: 0.035, cutoff: 3500 });
          nextPluck += 1.1 + Math.random() * 1.6;
        }
      },
    };
  }

  async function fileEngine(id, out) {
    try {
      const res = await fetch(FILES[id]);
      if (!res.ok) return null;
      const buf = await ctx.decodeAudioData(await res.arrayBuffer());
      const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.connect(out); s.start();
      return { schedule() {} };
    } catch { return null; }
  }

  async function build() {
    ctx = new AudioContext();
    master = ctx.createGain(); master.gain.value = 0.8;
    const comp = ctx.createDynamicsCompressor();
    analyser = ctx.createAnalyser(); analyser.fftSize = 2048;
    master.connect(comp).connect(analyser).connect(ctx.destination);
    noise = makeNoise();
    for (const id of Object.keys(MAX_VOL)) {
      const gain = ctx.createGain(); gain.gain.value = 0; gain.connect(master);
      const z = zones[id] ??= { want: 0 };
      z.gain = gain;
      z.engine = (await fileEngine(id, gain)) ?? (id === 'JAZZ' ? jazzEngine(gain) : gardenEngine(gain));
      applyVolume(id);
    }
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
    setAccess(allowed) {
      accessAllowed = allowed === true;
      if (!accessAllowed) { on = false; clearInterval(timer); timer = null; }
      for (const id of Object.keys(zones)) applyVolume(id);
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
          timer = setInterval(() => {
            const until = ctx.currentTime + 0.2;
            for (const z of Object.values(zones)) z.engine?.schedule(until);
          }, 30);
        } else {
          clearInterval(timer); timer = null;
        }
        for (const id of Object.keys(zones)) applyVolume(id);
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
