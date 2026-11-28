// Read the score locally. Track and channel stay separate because a format-0
// file can put the singer, bass, and drums in the same track.
export function parseMidiSong(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 0;
  let limit = bytes.length;

  function take(length) {
    if (offset + length > limit) throw new Error('This MIDI file is incomplete.');
    offset += length;
    return offset - length;
  }
  const byte = () => bytes[take(1)];
  const tag = () => String.fromCharCode(...bytes.subarray(take(4), offset));
  const uint16 = () => view.getUint16(take(2));
  const uint32 = () => view.getUint32(take(4));
  function variableLength() {
    let value = 0;
    for (let i = 0; i < 4; i++) {
      const next = byte();
      value = value * 128 + (next & 127);
      if (next < 128) return value;
    }
    throw new Error('This MIDI file has an invalid event length.');
  }

  if (tag() !== 'MThd') throw new Error('Choose a standard MIDI file (.mid or .midi).');
  const headerSize = uint32();
  if (headerSize < 6) throw new Error('This MIDI header is incomplete.');
  const format = uint16();
  const trackCount = uint16();
  const division = uint16();
  take(headerSize - 6);
  if (format > 1) throw new Error('Use a format 0 or format 1 MIDI file.');
  const tempos = [];
  const voices = [];
  let lastTick = 0;

  for (let track = 0; track < trackCount;) {
    const type = tag();
    const size = uint32();
    const start = take(size);
    if (type !== 'MTrk') continue;
    track++;
    limit = offset;
    offset = start;
    let tick = 0;
    let running = 0;
    let name = '';
    const channels = new Map();
    const active = new Map();
    function release(key) {
      const note = active.get(key);
      if (!note) return;
      active.delete(key);
      if (tick > note.start) {
        note.end = tick;
        channels.get(key >> 7).push(note);
      }
    }

    while (offset < limit) {
      tick += variableLength();
      const status = bytes[offset] >= 128 ? byte() : running;
      if (status === 0xff) {
        running = 0;
        const meta = byte();
        const length = variableLength();
        const data = take(length);
        if (meta === 0x03) name = new TextDecoder().decode(bytes.subarray(data, data + length));
        if (meta === 0x51 && length === 3) {
          const micros = bytes[data] * 65536 + bytes[data + 1] * 256 + bytes[data + 2];
          if (micros > 0) tempos.push({tick, micros});
        }
        if (meta === 0x2f) break;
      } else if (status === 0xf0 || status === 0xf7) {
        running = 0;
        take(variableLength());
      } else {
        if (status < 0x80 || status >= 0xf0) throw new Error('This MIDI file has an invalid event.');
        running = status;
        const kind = status >> 4;
        const channel = status & 15;
        const pitch = byte();
        const value = kind === 0xc || kind === 0xd ? 0 : byte();
        if (pitch >= 128 || value >= 128) throw new Error('This MIDI file has invalid note data.');
        if (channel === 9 || (kind !== 8 && kind !== 9)) continue;
        const key = channel * 128 + pitch;
        release(key);
        if (kind === 9 && value > 0) {
          if (!channels.has(channel)) channels.set(channel, []);
          active.set(key, {start: tick, midi: pitch, velocity: value / 127});
        }
      }
    }
    for (const key of active.keys()) release(key);
    lastTick = Math.max(lastTick, tick);
    for (const notes of channels.values()) {
      if (notes.length) voices.push({name, notes});
    }
    offset = limit;
    limit = bytes.length;
  }
  if (!voices.length) throw new Error('This MIDI file has no pitched notes for the bird to sing.');
  voices.forEach(voice => { voice.score = melodyScore(voice, lastTick); });
  const lead = voices.reduce((best, voice) => voice.score > best.score ? voice : best);
  const seconds = makeClock(division, tempos);
  const melody = [];
  for (const note of lead.notes) {
    const start = seconds(note.start);
    const end = seconds(note.end);
    const previous = melody[melody.length - 1];
    if (previous && previous.end > start) {
      // At a chord onset keep the highest note. Ignore lower attacks under a
      // long sustained lead, while allowing small overlaps in a legato phrase.
      if (previous.start === start || (previous.midi > note.midi && previous.end - start > 0.075)) continue;
      previous.end = start;
    }
    melody.push({start, end, midi: note.midi, velocity: note.velocity});
  }
  return {
    duration: seconds(lastTick),
    notes: melody.map(({start, end, midi, velocity}) => ({start, duration: end - start, midi, velocity})),
  };
}

function melodyScore({name, notes}, songTicks) {
  notes.sort((a, b) => a.start - b.start || b.midi - a.midi);
  let end = 0;
  let coverage = 0;
  let total = 0;
  let pitches = 0;
  const unique = new Set();
  for (const note of notes) {
    coverage += Math.max(0, note.end - Math.max(end, note.start));
    end = Math.max(end, note.end);
    total += note.end - note.start;
    pitches += note.midi * (note.end - note.start);
    unique.add(note.midi);
  }
  const melodicName = /melod|vocal|lead|soprano|whistl|flute/i.test(name) ? 5 : 0;
  const backingName = /bass|accomp|backing|chord|pad\b/i.test(name) ? 4 : 0;
  const pitch = pitches / total;
  const lowRegister = Math.max(0, (58 - pitch) / 6);
  return melodicName - backingName - lowRegister + 3 * coverage / total
    + 2 * coverage / songTicks + Math.min(unique.size, 8) / 6 + Math.min(notes.length, 20) / 20;
}

function makeClock(division, tempos) {
  if (division & 0x8000) {
    const rate = 256 - (division >> 8);
    const ticksPerFrame = division & 255;
    if (![24, 25, 29, 30].includes(rate) || !ticksPerFrame) throw new Error('Invalid MIDI frame rate.');
    const framesPerSecond = rate === 29 ? 30000 / 1001 : rate;
    return tick => tick / (ticksPerFrame * framesPerSecond);
  }
  if (!division) throw new Error('Invalid MIDI timing division.');
  tempos.sort((a, b) => a.tick - b.tick);
  const segments = [{tick: 0, time: 0, micros: 500000}];
  const advance = (segment, tick) => segment.time + (tick - segment.tick) * segment.micros / (division * 1e6);
  for (const change of tempos) {
    const previous = segments[segments.length - 1];
    segments.push({...change, time: advance(previous, change.tick)});
  }
  return tick => {
    let left = 0;
    let right = segments.length;
    while (left + 1 < right) {
      const mid = Math.floor((left + right) / 2);
      if (segments[mid].tick <= tick) left = mid;
      else right = mid;
    }
    return advance(segments[left], tick);
  };
}
