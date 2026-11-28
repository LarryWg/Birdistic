// One short-time spectrum per 20 ms. Peaks vote for the pitches whose
// harmonics they could be, so an overtone need not become a separate note.
const FFT_SIZE = 1024;
const MIN_MIDI = 37;
const MAX_MIDI = 96;
const CANDIDATES = 4;
const HARMONIC_WEIGHTS = [1, 0.85, 0.72, 0.58, 0.42];

function spectrumReader(size) {
  const real = new Float32Array(size);
  const imag = new Float32Array(size);
  const magnitudes = new Float32Array(size / 2);
  const hann = new Float32Array(size);
  const reverse = new Uint16Array(size);
  const cos = new Float32Array(size / 2);
  const sin = new Float32Array(size / 2);
  for (let i = 0; i < size; i++) {
    hann[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / size);
    reverse[i] = (reverse[i >> 1] >> 1) | ((i & 1) * (size / 2));
    if (i < size / 2) {
      cos[i] = Math.cos(-2 * Math.PI * i / size);
      sin[i] = Math.sin(-2 * Math.PI * i / size);
    }
  }
  return (samples, start) => {
    imag.fill(0);
    for (let i = 0; i < size; i++) real[reverse[i]] = (samples[start + i] || 0) * hann[i];
    for (let half = 1; half < size; half *= 2) {
      const stride = size / (2 * half);
      for (let base = 0; base < size; base += 2 * half) {
        for (let j = 0; j < half; j++) {
          const a = base + j, b = a + half, k = j * stride;
          const re = real[b] * cos[k] - imag[b] * sin[k];
          const im = real[b] * sin[k] + imag[b] * cos[k];
          real[b] = real[a] - re;
          imag[b] = imag[a] - im;
          real[a] += re;
          imag[a] += im;
        }
      }
    }
    for (let i = 0; i < magnitudes.length; i++) {
      magnitudes[i] = Math.sqrt(real[i] * real[i] + imag[i] * imag[i]);
    }
    return magnitudes;
  };
}

function pitchVotes(spectrum, binHz, votes, averageSpectrum) {
  votes.fill(0);
  let peak = 0, power = 0;
  const firstBin = Math.max(2, Math.floor(60 / binHz));
  for (let i = firstBin; i < spectrum.length; i++) {
    const value = spectrum[i];
    peak = Math.max(peak, value);
    power += value * value;
  }
  // A transient or broadband hiss offers insufficient evidence for a pitch.
  if (peak === 0 || peak * peak < power * 0.025) return;
  for (let i = firstBin; i < spectrum.length - 1; i++) {
    const a = spectrum[i - 1], b = spectrum[i], c = spectrum[i + 1];
    if (b < peak * 0.07 || b <= a || b < c) continue;
    const left = Math.log(Math.max(a, 1e-12) / b);
    const right = Math.log(Math.max(c, 1e-12) / b);
    const offset = 0.5 * (left - right) / (left + right || -1);
    const hz = (i + offset) * binHz;
    // Give a changing lead a modest advantage over sustained accompaniment.
    const sustained = Math.min(1, averageSpectrum[i] / b);
    const strength = Math.pow(b / peak, 0.82) * (1 - 0.4 * sustained);
    for (let h = 1; h <= HARMONIC_WEIGHTS.length; h++) {
      const midi = 69 + 12 * Math.log2(hz / (440 * h));
      // Let vibrato support both adjacent notes until the contour settles.
      const lower = Math.floor(midi), fraction = midi - lower;
      const weight = strength * HARMONIC_WEIGHTS[h - 1];
      if (lower >= MIN_MIDI && lower <= MAX_MIDI) votes[lower] += weight * (1 - fraction);
      if (lower + 1 >= MIN_MIDI && lower + 1 <= MAX_MIDI) votes[lower + 1] += weight * fraction;
    }
  }
  for (let i = firstBin; i < spectrum.length; i++) {
    averageSpectrum[i] += 0.022 * (spectrum[i] - averageSpectrum[i]);
  }
  // Favor clearly pitched mids over an equally loud backing bass line.
  for (let midi = MIN_MIDI; midi < 58; midi++) {
    votes[midi] *= 0.60 + 0.40 * (midi - MIN_MIDI) / (58 - MIN_MIDI);
  }
}

function transitionCost(previous, next) {
  if (previous === next) return 0;
  if (!previous || !next) return 0.3;
  return 0.44 + Math.min(0.36, 0.045 * Math.abs(next - previous));
}

function collectNotes(pitches, levels, step, duration, peakLevel) {
  const notes = [];
  let first = 0;
  for (let i = 1; i <= pitches.length; i++) {
    // A second attack on the same pitch can otherwise merge two sung syllables.
    const reattack = i - first >= 4 && pitches[i] && i + 2 < pitches.length
      && levels[i - 1] < levels[i] && levels[i - 1] <= levels[i - 2]
      && levels[i - 1] * 2.8 < Math.min(levels[i - 3], levels[i + 2]);
    if (i < pitches.length && pitches[i] === pitches[first] && !reattack) continue;
    const start = first * step;
    const length = Math.min(duration, i * step) - start;
    if (pitches[first] && length >= 0.045) {
      let rmsSum = 0;
      for (let j = first; j < i; j++) rmsSum += levels[j];
      notes.push({
        start, duration: length, midi: pitches[first],
        velocity: Math.min(1, Math.sqrt(rmsSum / ((i - first) * peakLevel)))
      });
    }
    first = i;
  }
  return notes;
}

export function extractMelody(samples, sampleRate, duration = samples.length / sampleRate, onProgress = () => {}) {
  const hop = Math.round(0.020 * sampleRate), step = hop / sampleRate;
  const frames = Math.ceil(samples.length / hop);
  const levels = new Float32Array(frames);
  let peakLevel = 0;
  for (let i = 0; i < frames; i++) {
    const start = i * hop, end = Math.min(samples.length, start + hop);
    let power = 0;
    for (let j = start; j < end; j++) power += samples[j] * samples[j];
    levels[i] = Math.sqrt(power / (end - start));
    peakLevel = Math.max(peakLevel, levels[i]);
  }
  if (peakLevel < 1e-6) return [];

  const spectrum = spectrumReader(FFT_SIZE);
  const averageSpectrum = new Float32Array(FFT_SIZE / 2);
  const votes = new Float32Array(MAX_MIDI + 1);
  const pitches = new Uint8Array(frames * CANDIDATES);
  const back = new Uint8Array(frames * CANDIDATES);
  const scores = new Float64Array(CANDIDATES), prevScores = new Float64Array(CANDIDATES);
  let lastProgress = -1;
  for (let frame = 0; frame < frames; frame++) {
    const index = frame * CANDIDATES;
    scores.fill(-Infinity);
    const audible = levels[frame] > Math.max(1e-6, peakLevel * 0.009);
    if (audible) {
      const center = Math.floor((frame + 0.5) * hop);
      pitchVotes(spectrum(samples, center - FFT_SIZE / 2), sampleRate / FFT_SIZE, votes, averageSpectrum);
    } else {
      averageSpectrum.fill(0);
    }
    let bestVote = 0;
    for (let k = 0; k < CANDIDATES; k++) {
      let best = 0;
      if (audible) {
        for (let midi = MIN_MIDI; midi <= MAX_MIDI; midi++) {
          if (votes[midi] > votes[best]) best = midi;
        }
      }
      if (!best && k > 0) break;
      if (k === 0) bestVote = votes[best];
      const salience = best ? votes[best] / bestVote : 0;
      if (best && salience < 0.30) break;
      pitches[index + k] = best;
      votes[best] = 0;
      let value = 0;
      if (frame > 0) {
        value = -Infinity;
        for (let prev = 0; prev < CANDIDATES; prev++) {
          const score = prevScores[prev] - transitionCost(pitches[index - CANDIDATES + prev], best);
          if (score > value) {
            value = score;
            back[index + k] = prev;
          }
        }
      }
      scores[k] = value + salience;
    }
    prevScores.set(scores);
    const percent = Math.floor(100 * (frame + 1) / frames);
    if (percent !== lastProgress) {
      onProgress(percent / 100);
      lastProgress = percent;
    }
  }
  // Trace the highest-scoring path through the competing frame pitches.
  const path = new Uint8Array(frames);
  let candidate = scores.indexOf(Math.max(...scores));
  for (let frame = frames - 1; frame >= 0; frame--) {
    const index = frame * CANDIDATES + candidate;
    path[frame] = pitches[index];
    candidate = back[index];
  }
  return collectNotes(path, levels, step, duration, peakLevel);
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  self.onmessage = ({ data }) => {
    const { samples, sampleRate, duration } = data;
    const notes = extractMelody(samples, sampleRate, duration, value => self.postMessage({ type: 'progress', value }));
    self.postMessage({ type: 'result', notes });
  };
}
