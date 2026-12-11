// 퍼블릭 도메인 캐럴. 음표만 있고 녹음 파일은 없다.
// midi 0 은 쉼표. 박자는 4분음표 = 1.

export const CAROLS = [
  {
    title: 'Jingle Bells',
    bpm: 176,
    voice: 'bell',
    melody: [
      [64, 1], [64, 1], [64, 2], [64, 1], [64, 1], [64, 2],
      [64, 1], [67, 1], [60, 1.5], [62, 0.5], [64, 4],
      [65, 1], [65, 1], [65, 1], [65, 1],
      [65, 1], [64, 1], [64, 1], [64, 0.5], [64, 0.5],
      [64, 1], [62, 1], [62, 1], [64, 1], [62, 2], [67, 2],
      [64, 1], [64, 1], [64, 2], [64, 1], [64, 1], [64, 2],
      [64, 1], [67, 1], [60, 1.5], [62, 0.5], [64, 4],
      [65, 1], [65, 1], [65, 1], [65, 1],
      [65, 1], [64, 1], [64, 1], [64, 0.5], [64, 0.5],
      [67, 1], [67, 1], [65, 1], [62, 1], [60, 4],
    ],
    harmony: [[48, 4], [48, 4], [48, 4], [48, 4], [53, 4], [48, 4], [43, 4], [48, 4],
      [48, 4], [48, 4], [48, 4], [48, 4], [53, 4], [48, 4], [43, 4], [48, 4]],
  },
  {
    title: 'Silent Night',
    bpm: 72,
    voice: 'choir',
    melody: [
      [67, 1.5], [69, 0.5], [67, 1], [64, 3],
      [67, 1.5], [69, 0.5], [67, 1], [64, 3],
      [74, 2], [74, 1], [71, 3],
      [72, 2], [72, 1], [67, 3],
      [69, 2], [69, 1], [72, 1.5], [71, 0.5], [69, 1],
      [67, 1.5], [69, 0.5], [67, 1], [64, 3],
      [69, 2], [69, 1], [72, 1.5], [71, 0.5], [69, 1],
      [67, 1.5], [69, 0.5], [67, 1], [64, 3],
      [74, 2], [74, 1], [77, 1.5], [74, 0.5], [71, 1],
      [72, 2], [76, 1],
      [72, 1.5], [67, 0.5], [64, 1], [67, 1.5], [65, 0.5], [62, 1],
      [60, 3],
    ],
    harmony: [[55, 3], [52, 3], [55, 3], [52, 3], [59, 3], [55, 3], [57, 3], [55, 3],
      [57, 3], [55, 3], [59, 3], [55, 3], [48, 3]],
  },
  {
    title: 'We Wish You a Merry Christmas',
    bpm: 132,
    voice: 'bright',
    melody: [
      [60, 1], [65, 1], [65, 1], [67, 1], [65, 1], [64, 1], [62, 1.5], [60, 1.5], [0, 3],
      [60, 1], [65, 1], [65, 1], [67, 1], [65, 1], [64, 1], [62, 1.5], [60, 1.5], [0, 3],
      [60, 1], [65, 1], [65, 1], [67, 1], [69, 1], [67, 1], [65, 1], [62, 1], [60, 1], [0, 3],
      [69, 1], [69, 1], [69, 1], [70, 1], [69, 1], [67, 1], [65, 1.5], [60, 1.5], [0, 3],
      [62, 1], [62, 1], [64, 1], [62, 1], [60, 1], [58, 1], [60, 1], [62, 1], [65, 1], [0, 3],
      [60, 1], [65, 1], [65, 1], [67, 1], [69, 1], [67, 1], [65, 1], [62, 1], [60, 3],
    ],
    harmony: [[53, 3], [53, 3], [55, 3], [48, 3], [53, 3], [53, 3], [55, 3], [48, 3],
      [53, 3], [55, 3], [53, 3], [48, 3], [57, 3], [55, 3], [53, 3], [48, 3],
      [50, 3], [48, 3], [53, 3], [57, 3], [53, 3], [48, 3]],
  },
];

function lay(sequence, voice) {
  let start = 0;
  const notes = [];
  for (const [midi, beats] of sequence) {
    if (midi > 0) notes.push({ midi, start, dur: beats * 0.9, voice });
    start += beats;
  }
  return { notes, length: start };
}

export function expandSongs(carols = CAROLS) {
  return carols.map(song => {
    const melody = lay(song.melody, song.voice);
    const harmony = lay(song.harmony ?? [], 'pad');
    return {
      title: song.title, bpm: song.bpm, voice: song.voice,
      length: Math.max(melody.length, harmony.length),
      notes: melody.notes.concat(harmony.notes),
    };
  });
}

export function createCarolState(carols = CAROLS) {
  const songs = expandSongs(carols);
  return { songs, index: 0, beat: 0, title: songs[0]?.title ?? '' };
}

// 이번 박자 창에 시작하는 음만 돌려주고, 곡이 끝나면 다음 곡으로 넘긴다.
export function advanceCarol(state, beats) {
  const emitted = [];
  let left = beats;
  while (left > 1e-8) {
    const song = state.songs[state.index];
    const room = Math.max(0, song.length - state.beat);
    const slice = room <= 1e-8 ? 0 : Math.min(left, room);
    const from = state.beat;
    const to = from + slice;
    if (slice > 0) {
      for (const note of song.notes) {
        if (note.start >= from && note.start < to) emitted.push({ ...note, origin: from, title: song.title });
      }
      state.beat = to;
      left -= slice;
    }
    if (state.beat >= song.length - 1e-8) {
      state.index = (state.index + 1) % state.songs.length;
      state.beat = 0;
      if (slice <= 0) left = 0;
    }
  }
  state.title = state.songs[state.index]?.title ?? '';
  return emitted;
}
