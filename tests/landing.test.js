import assert from 'node:assert/strict'
import test from 'node:test'
import { mountLanding } from '../src/interaction/landing.js'

test('enter and back navigation preserve one studio instance and pause playback', () => {
  const events = {}
  const heading = { focus() {} }
  const nodes = new Map()
  for (const id of ['landing', 'studio', 'landing-enter', 'landing-title-text', 'landing-title-next']) {
    const classes = new Set()
    nodes.set(id, {
      hidden: false,
      classList: { contains: name => classes.has(name), toggle(name, force = !classes.has(name)) {
        if (force) classes.add(name)
        else classes.delete(name)
        return force
      } },
      addEventListener(name, handler) { this[name] = handler },
      setAttribute(name, value) { this[name] = value },
      querySelector() { return heading },
      focus() {},
      animate() { return { play() {}, pause() {}, finish() {} } },
    })
  }
  const oldDocument = globalThis.document
  const oldWindow = globalThis.window
  globalThis.document = {
    getElementById: id => nodes.get(id),
    body: nodes.get('landing'),
    querySelector: () => ({}),
    querySelectorAll: () => [],
    addEventListener() {},
  }
  globalThis.window = {
    location: { hash: '' },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    addEventListener: (name, callback) => { events[name] = callback },
    scrollTo() {},
  }
  let creations = 0
  let pauses = 0
  try {
    mountLanding(() => {
      creations++
      return {
        resize() {}, implant: { finish() {} },
        song: {
          pause() { pauses++ },
        },
      }
    })
    assert.equal(creations, 0)
    assert.equal(nodes.get('studio').hidden, true)
    events.keydown({ key: 'Escape' })
    assert.equal(nodes.get('landing').classList.contains('is-still'), true)
    events.keydown({ key: 'Escape' })
    assert.equal(nodes.get('landing').classList.contains('is-still'), false)
    window.location.hash = '#studio'
    events.hashchange()
    assert.equal(creations, 1)
    assert.equal(nodes.get('landing').hidden, true)
    window.location.hash = '#home'
    events.hashchange()
    assert.equal(pauses, 1)
    assert.equal(nodes.get('studio').hidden, true)
    window.location.hash = '#studio'
    events.hashchange()
    assert.equal(creations, 1)
    assert.equal(nodes.get('landing').hidden, true)
    events.keydown({ key: 'Escape' })
    assert.equal(nodes.get('landing').classList.contains('is-still'), false)
  } finally {
    globalThis.document = oldDocument
    globalThis.window = oldWindow
  }
})
