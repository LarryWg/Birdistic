/*! DOM adaptation of React Bits Tilted Card for live canvases. Copyright (c) 2026 David Haz. See public/licenses/React-Bits.txt */
import { spring } from './motion-spring.js';

const NEUTRAL = [0, 0, 1];
const SPRING = { damping: 30, stiffness: 100, mass: 2, restDelta: 0.0001, restSpeed: 0.001 };
const fraction = value => Math.max(0, Math.min(1, value));

function mountCard(host, onTilt) {
  const surface = host.querySelector('[data-tilt-surface]');
  const precise = host.dataset.tiltedCard === 'anatomy';
  const degrees = precise ? 2.5 : 7;
  const zoom = precise ? 1.004 : 1.018;
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const held = new Set();
  const events = new AbortController();
  const options = { signal: events.signal };
  let pose = NEUTRAL;
  let goal = NEUTRAL;
  let axes = [];
  let started = 0;
  let frameId = 0;

  function paint() {
    const [rx, ry, scale] = pose;
    onTilt?.(ry / degrees, -rx / degrees);
    const flat = rx === 0 && ry === 0 && scale === 1;
    surface.style.transform = flat ? '' : `rotateX(${rx}deg) rotateY(${ry}deg) scale(${scale})`;
    surface.style.setProperty('--tilt-glare', String(fraction((scale - 1) / (zoom - 1))));
  }

  function tick(now) {
    const sample = axes.map(axis => axis.next(Math.max(0, now - started)));
    pose = sample.map(axis => axis.value);
    paint();
    if (sample.some(axis => !axis.done)) {
      frameId = requestAnimationFrame(tick);
    } else {
      axes = [];
      frameId = 0;
    }
  }

  function aim(next) {
    if (next.every((value, i) => value === goal[i])) return;
    const now = performance.now();
    const elapsed = Math.max(0, now - started);
    axes = next.map((target, i) => spring({
      ...SPRING,
      keyframes: [axes[i]?.next(elapsed).value ?? pose[i], target],
      velocity: axes[i]?.velocity(elapsed) ?? 0,
    }));
    goal = next;
    started = now;
    if (!frameId) frameId = requestAnimationFrame(tick);
  }

  function freeze() {
    cancelAnimationFrame(frameId);
    frameId = 0;
    axes = [];
    goal = pose;
  }

  function reset() {
    freeze();
    held.clear();
    pose = goal = NEUTRAL;
    paint();
  }

  function point(event) {
    if (held.size) return;
    if (event.pointerType === 'touch' || reducedMotion.matches || !finePointer.matches) {
      reset();
      return;
    }
    if (host.querySelector(':focus-visible')) return;
    const box = host.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const x = fraction((event.clientX - box.left) / box.width);
    const y = fraction((event.clientY - box.top) / box.height);
    surface.style.setProperty('--tilt-x', `${x * 100}%`);
    surface.style.setProperty('--tilt-y', `${y * 100}%`);
    aim([(1 - 2 * y) * degrees, (2 * x - 1) * degrees, zoom]);
  }

  host.addEventListener('pointerenter', point, options);
  host.addEventListener('pointermove', point, options);
  host.addEventListener('pointerleave', () => { if (!held.size) aim(NEUTRAL); }, options);
  host.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch') reset();
    freeze();
    held.add(event.pointerId);
  }, { ...options, capture: true });
  function release(event) {
    if (held.delete(event.pointerId) && !held.size && !host.matches(':hover')) aim(NEUTRAL);
  }
  window.addEventListener('pointerup', release, options);
  window.addEventListener('pointercancel', release, options);
  host.addEventListener('focusin', event => { if (event.target.matches(':focus-visible')) reset(); }, options);
  host.closest('dialog')?.addEventListener('close', reset, options);
  window.addEventListener('blur', reset, options);
  document.addEventListener('visibilitychange', () => { if (document.hidden) reset(); }, options);
  finePointer.addEventListener('change', reset, options);
  reducedMotion.addEventListener('change', reset, options);

  return () => {
    events.abort();
    reset();
  };
}

export function mountTiltedCards(root = document, onStudioTilt) {
  const unmount = [...root.querySelectorAll('[data-tilted-card]')].map(host =>
    mountCard(host, host.dataset.tiltedCard === 'studio' ? onStudioTilt : undefined));
  return () => unmount.forEach(remove => remove());
}
