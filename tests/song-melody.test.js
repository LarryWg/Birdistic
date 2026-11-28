import assert from 'node:assert/strict'
import test from 'node:test'
import { createSongVoice } from '../src/audio/song-voice.js'
import { SPECIES_PRESETS } from '../src/driver/birdsong-presets.js'
import { extractMelody } from '../src/driver/song-transcription-worker.js'

const sampleRate = 11025
const beat = 0.31
const phrase = [64, 64, 65, 67, 67, 65, 64, 62, 60, 60, 62, 64, 64, 62, 62]
const frequency = midi => 440 * 2 ** ((midi - 69) / 12)

function recording(notes, backing) {
  const samples = new Float32Array(Math.ceil((0.2 + notes.length * beat) * sampleRate))
  for (let i = 0; i < samples.length; i++) {
    const time = i / sampleRate
    const n = Math.floor((time - 0.08) / beat)
    if (n < 0 || n >= notes.length) continue
    const age = time - 0.08 - n * beat
    const envelope = Math.min(1, age / 0.014, Math.max(0, (beat - 0.015 - age) / 0.025))
    const phase = 2 * Math.PI * time
    for (let h = 1; h <= 5; h++) {
      samples[i] += 0.19 * envelope * Math.sin(phase * frequency(notes[n]) * h) / h
    }
    if (!backing) continue
    const root = [48, 43, 45, 41][Math.floor(n / 4)]
    for (let h = 1; h <= 4; h++) samples[i] += 0.24 * Math.sin(phase * frequency(root) * h) / h
    for (const interval of [0, 4, 7]) samples[i] += 0.082 * Math.sin(phase * frequency(root + 12 + interval))
    samples[i] += 0.24 * Math.sin(2 * Math.PI * 80 * age) * Math.exp(-age / 0.025)
  }
  return samples
}

test('recording imports follow the lead over bass and chords, including repeated notes', () => {
  const notes = extractMelody(recording(phrase, true), sampleRate)
  assert.deepEqual(notes.map(note => note.midi), phrase)
  notes.forEach((note, i) => assert.ok(Math.abs(note.start - (0.08 + beat * i)) < 0.065))
})

test('a low solo phrase keeps its original octave', () => {
  const low = phrase.map(pitch => pitch - 19)
  assert.deepEqual(extractMelody(recording(low, false), sampleRate).map(note => note.midi), low)
})

test('the bird holds a written note through its midpoint and releases it for the rest', () => {
  const voice = createSongVoice([{ start: 0, duration: 1, midi: 64 }])
  for (const time of [0.1, 0.3, 0.5, 0.7, 0.9]) assert.ok(voice(time, SPECIES_PRESETS[0]).pSub > 1)
  assert.equal(voice(1, SPECIES_PRESETS[0]).pSub, 0)
})

test('switching birds within a score keeps their native valves, membranes and breath patterns', () => {
  const score = createSongVoice([
    { start: 0, duration: 1, midi: 64, velocity: 1 },
    { start: 1.2, duration: 1, midi: 67, velocity: 1 },
  ])
  for (const bird of SPECIES_PRESETS.filter(bird => !bird.isSynthBird)) {
    for (const t of [0.06, 0.09, 0.28, 0.68]) {
      const native = bird.evaluate(bird.songSyllable.time(t, t))
      const sung = score(t, bird)
      for (const control of ['pSub', 'pIcas', 'gapL', 'gapR', 'mtmStretchL', 'mtmStretchR', 'tracheaLenMm']) {
        assert.equal(sung[control], native[control], bird.commonName + ' ' + control)
      }
    }
    assert.equal(score(1.1, bird).pSub, 0)
    assert.ok(score(1.4, bird).tensionL > score(0.2, bird).tensionL, bird.commonName + ' follows the rising interval')
  }
  const finch = SPECIES_PRESETS.find(bird => bird.id === 'zebra_finch')
  const nightingale = SPECIES_PRESETS.find(bird => bird.id === 'common_nightingale')
  assert.ok(score(0.5, finch).gapR > 0 && score(0.5, nightingale).gapR < 0)
  assert.ok(score(0.5, finch).mtmStretchL < score(0.5, nightingale).mtmStretchL)
})
