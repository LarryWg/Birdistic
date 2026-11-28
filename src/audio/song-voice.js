const clamp = (value, min, max) => Math.max(min, Math.min(value, max));
const midiToHz = midi => 440 * 2 ** ((midi - 69) / 12);

/** Sample the selected bird's motor controls at an absolute time in the score.
 * Notes are a monophonic sequence of {start, duration, midi, velocity?}.
 * All times are in seconds. Velocity is normalized to [0, 1].
 */
export function createSongVoice(notes) {
  const score = notes.slice().sort((a, b) => a.start - b.start);
  if (score.length === 0) return () => ({ pSub: 0, pIcas: 0 });
  const pitches = score.map(note => note.midi).sort((a, b) => a - b);
  const medianHz = midiToHz(pitches[Math.floor(pitches.length / 2)]);
  const lowestOctave = Math.ceil((48 - pitches[0]) / 12);
  const highestOctave = Math.floor((113 - pitches[pitches.length - 1]) / 12);

  return function sample(seconds, species) {
    // Binary search also handles arbitrary seeks without resetting a cursor.
    let first = 0;
    let last = score.length;
    while (first < last) {
      const middle = Math.floor((first + last) / 2);
      if (score[middle].start <= seconds) first = middle + 1;
      else last = middle;
    }
    const note = score[first - 1];
    const syllable = species.songSyllable;
    if (!syllable || !note || seconds >= note.start + note.duration) {
      return { pSub: 0, pIcas: 0 };
    }

    const elapsed = seconds - note.start;
    const remaining = note.duration - elapsed;
    const envelope = Math.min(1, elapsed / Math.min(0.014, note.duration * 0.15))
      * Math.min(1, remaining / Math.min(0.028, note.duration * 0.22));

    // Transpose the whole tune by octaves into this call's register. Keep the
    // branch intervals, pressure pulses and throat movements of the native call.
    const desiredOctave = Math.round(Math.log2(syllable.pitchHz / medianHz));
    const octave = lowestOctave <= highestOctave
      ? clamp(desiredOctave, lowestOctave, highestOctave)
      : desiredOctave;
    const frequency = midiToHz(clamp(note.midi + 12 * octave, 48, 113));
    const callTime = syllable.time(elapsed, elapsed / note.duration);
    const motor = species.evaluate(callTime, frequency / syllable.pitchHz);
    const dynamics = envelope * (0.5 + 0.5 * clamp(note.velocity ?? 0.8, 0, 1));
    motor.pSub *= dynamics;
    motor.pIcas *= dynamics;
    return motor;
  };
}
