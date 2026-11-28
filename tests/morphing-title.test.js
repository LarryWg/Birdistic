import assert from 'node:assert/strict'
import test from 'node:test'
import { createMorphingTitle } from '../src/components/morphing-title.js'

test('the titles alternate, hold each word, and loop back without a jump', () => {
  const captures = []
  const element = { animate(frames, options) {
    captures.push(frames)
    assert.equal(options.duration, 4000)
    assert.equal(options.iterations, Infinity)
    assert.deepEqual(frames[0], frames.at(-1))
    assert.ok(frames.every(frame => /^blur\([\d.]+px\)$/.test(frame.filter)))
    return { play() {}, pause() {} }
  } }
  assert.equal(createMorphingTitle(element, element).length, 2)
  const [birdistic, futuristic] = captures
  for (const index of [0, 20, 160]) {
    assert.deepEqual(birdistic[index], { filter: 'blur(0px)', opacity: 1 })
    assert.equal(futuristic[index].opacity, 0)
  }
  for (const index of [80, 100]) {
    assert.deepEqual(futuristic[index], { filter: 'blur(0px)', opacity: 1 })
    assert.equal(birdistic[index].opacity, 0)
  }
})
