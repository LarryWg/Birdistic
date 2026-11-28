import { solveSpeciesOec, solveSpeciesTension } from '../driver/birdsong-presets.js';

const clamp = (value, min, max) => Math.max(min, Math.min(value, max));
const TAU = 2 * Math.PI;

// Move the whole melody by octaves so its key and intervals survive the
// move into the whistle register. Leave room for scoops at either end.
function whistleOctaves(notes) {
  const pitches = notes.map(note => note.midi).sort((a, b) => a - b);
  const median = pitches[Math.floor(pitches.length / 2)];
  const desired = Math.round((93 - median) / 12);
  const lowest = Math.ceil((75 - pitches[0]) / 12);
  const highest = Math.floor((113 - pitches[pitches.length - 1]) / 12);
  return lowest <= highest ? clamp(desired, lowest, highest) : desired;
}

/** Sample the selected bird's motor controls at an absolute time in the score.
 * Notes are a monophonic sequence of {start, duration, midi, velocity?}.
 * All times are in seconds. Velocity is normalized to [0, 1].
 */
export function createSongVoice(notes) {
  const score = notes.slice().sort((a, b) => a.start - b.start);
  const transpose = score.length ? 12 * whistleOctaves(score) : 0;

  return function sample(seconds, species) {
    // Binary search also handles arbitrary seeks without resetting a cursor.
    let first = 0;
    let last = score.length;
    while (first < last) {
      const middle = Math.floor((first + last) / 2);
      if (score[middle].start <= seconds) first = middle + 1;
      else last = middle;
    }
    const index = first - 1;
    const note = score[index];
    if (!note || seconds >= note.start + note.duration) {
      return { pSub: 0, pIcas: 0 };
    }

    const organ = species.organ;
    const elapsed = seconds - note.start;
    // A long held note becomes several short whistles on the same pitch.
    const calls = Math.max(1, Math.ceil(note.duration / 0.64));
    const period = note.duration / calls;
    const age = elapsed % period;
    const remaining = period - age;
    const envelope = Math.min(1, age / Math.min(0.019, period * 0.15))
      * Math.min(1, remaining / Math.min(0.048, period * 0.29));
    const strength = clamp(note.velocity ?? 0.8, 0, 1);
    const pressure = (1.38 + 0.84 * strength) * envelope;

    // A brief scoop, settled whistle, and falling tip make each attack avian
    // while keeping most of the call close to the source note's pitch.
    const scoop = -(index % 3 === 0 ? 1.9 : 1.25) * Math.exp(-age / 0.021);
    const tip = -1.25 * Math.exp(-remaining / 0.024);
    const warble = 0.19 * Math.min(1, age / 0.12) * Math.sin(TAU * organ.warbleHz * age * 0.54);
    const pitch = clamp(note.midi + transpose, 72, 115) + scoop + tip + warble;
    const frequency = 440 * 2 ** ((pitch - 69) / 12);
    // The live worklet oscillates about 1.7% above its inverse solver's
    // sustained target, also compensated in the original pitched presets.
    const valveFrequency = frequency / 1.017;

    // Lateralize low notes to the left valve and high notes to the right,
    // as in the original bird drivers. Only one valve voices the lead.
    const right = note.midi + transpose >= 103;
    const membraneL = Math.max(0.72, organ.restMtmL);
    const membraneR = organ.restMtmR;
    const throat = solveSpeciesOec(organ, frequency);
    return {
      pSub: pressure,
      pIcas: pressure,
      gapL: right ? -0.052 : 0.084,
      gapR: right ? 0.084 : -0.052,
      tensionL: solveSpeciesTension(organ, 'L', valveFrequency, membraneL, pressure),
      tensionR: solveSpeciesTension(organ, 'R', valveFrequency, membraneR, pressure),
      mtmStretchL: membraneL,
      mtmStretchR: membraneR,
      oecVolMl: throat.oecVolMl,
      beakGapeMm: organ.restBeakMm + envelope * (throat.beakGapeMm - organ.restBeakMm),
    };
  };
}
