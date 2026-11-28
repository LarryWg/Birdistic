import { drawImplantChip } from './implant-chip.js';

import { PlumageCircuit } from './plumage-circuit.js';

const DURATION = 6000;
const SEATED = 2.49;
const clamp01 = value => Math.max(0, Math.min(1, value));
const mix = (a, b, t) => a + (b - a) * t;
function ramp(time, start, end) {
  const t = clamp01((time - start) / (end - start));
  return t * t * (3 - 2 * t);
}

export class NeuralImplant {
  constructor(cover) {
    this.cover = cover;
    this.hud = document.getElementById('neural-hud');
    this.title = document.getElementById('neural-title');
    this.bar = document.getElementById('neural-progress-bar');
    this.announcement = document.getElementById('neural-announcement');
    this.trigger = document.getElementById('activate-bird');
    this.skip = document.getElementById('skip-implant');
    this.layer = document.createElement('canvas');
    this.circuit = new PlumageCircuit();
    this.motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.active = false;
    this.skip.addEventListener('click', () => this.finish());
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && this.active) this.finish();
    });
    this.motion.addEventListener('change', () => this.finish());
  }

  start(species) {
    if (species.isSynthBird) return;
    this.active = true;
    this.startedAt = performance.now();
    this.species = species;
    this.reduced = this.motion.matches;
    this.duration = this.reduced ? 700 : DURATION;
    this.cover.dataset.implanting = 'true';
    this.trigger.setAttribute('aria-busy', 'true');
    this.hud.hidden = false;
    this.hud.style.opacity = '1';
    this.announcement.textContent = `Connecting the neural chip to ${species.commonName}.`;
    this.updateReadout(0);
  }

  finish(announce = true) {
    if (!this.active) return;
    this.active = false;
    delete this.cover.dataset.implanting;
    this.trigger.removeAttribute('aria-busy');
    const returnFocus = document.activeElement === this.skip;
    this.hud.hidden = true;
    if (returnFocus) this.trigger.focus({ preventScroll: true });
    if (announce) this.announcement.textContent = `${this.species.commonName} connected. Ready to sing.`;
  }

  updateReadout(t) {
    const title = this.reduced || t >= 4.98 ? 'Ready to sing' : t >= 4.14 ? 'Circuit online' :
      t >= SEATED ? 'Routing signal' :
      t >= 1.12 ? 'Placing implant' : 'Aligning implant';
    if (this.title.textContent !== title) this.title.textContent = title;
    this.bar.style.transform = 'scaleX(' + (this.reduced ? 1 : clamp01(t / 4.98)) + ')';
  }

  render(ctx, width, height, bird, timestamp) {
    if (!this.active || !width || !height) return;
    const elapsed = Math.max(0, timestamp - this.startedAt);
    if (elapsed >= this.duration || bird.model.currentSpecies !== this.species) {
      this.finish();
      return;
    }
    const t = elapsed / 1000;
    this.updateReadout(t);
    this.hud.style.opacity = String(this.reduced ? 1 - ramp(t, .45, .7) : 1 - ramp(t, 5.35, 5.92));
    if (this.reduced) return;

    // The main renderer has just drawn the live transparent scene, including
    // the moving eye and bill. Sample it before compositing back onto that canvas.
    const layer = this.layer;
    if (layer.width !== ctx.canvas.width || layer.height !== ctx.canvas.height) {
      layer.width = ctx.canvas.width;
      layer.height = ctx.canvas.height;
    }
    const paint = layer.getContext('2d');
    const dpr = ctx.getTransform().a;
    paint.setTransform(dpr, 0, 0, dpr, 0, 0);
    const { model } = bird;
    const { layout, landmarks } = model;
    const target = model.toScreen(landmarks.headCx - .055, landmarks.headCy - .053);
    const closeup = ramp(t, 0, 1.12) * (1 - ramp(t, 3.38, 4.76));
    // Frame the whole perch against the page. A cropped wing or branch would
    // otherwise expose the rectangular edge of the transparent canvas.
    const hit = bird.getHitArea();
    const perch = model.toScreen(-1.12, 1.05);
    const left = Math.min(hit.left * width, perch.x);
    const right = Math.max((hit.left + hit.width) * width, model.toScreen(1.02, 0).x);
    const top = hit.top * height;
    const bottom = Math.max((hit.top + hit.height) * height, perch.y);
    const pad = Math.min(width, height) * .018;
    const fullZoom = Math.max(1, Math.min(1.44, (width - 2 * pad) / (right - left),
      (height - 2 * pad) / (bottom - top)));
    const zoom = mix(1, fullZoom, closeup);
    const pan = (preferred, extent, min, max) =>
      Math.min(Math.max(preferred, pad - min * fullZoom), extent - pad - max * fullZoom);
    const offsetX = pan(width * .62 - target.x * fullZoom, width, left, right) * closeup;
    const offsetY = pan(height * .37 - target.y * fullZoom, height, top, bottom) * closeup;
    const screenX = target.x * zoom + offsetX;
    const screenY = target.y * zoom + offsetY;

    paint.clearRect(0, 0, width, height);
    // The chip approaches the back of the crown from clear space. Drawing
    // the live feathers in front gives the implant a real occlusion boundary.
    if (t < SEATED) {
      const travel = ramp(t, 1.03, SEATED);
      const assembly = 1 - ramp(t, .65, 1.50);
      const foreheadSize = layout.scale * .072 * zoom;
      const heroSize = Math.min(width * .205, height * .255, 170);
      const depthScale = 1 / mix(foreheadSize / heroSize, 1, ramp(t, 1.18, SEATED));
      const chipX = mix(width * .27, screenX, travel);
      const chipY = mix(height * .36, screenY, travel) - height * .12 * Math.sin(Math.PI * travel);
      paint.save();
      paint.globalAlpha = ramp(t, 0, .28);
      drawImplantChip(paint, {
        x: chipX, y: chipY, size: foreheadSize * depthScale,
        yaw: mix(-.96, .49, ramp(t, 0, 1.30)) - .74 * travel,
        pitch: mix(-.79, -.45, ramp(t, .1, 1.15)) - .44 * travel,
        roll: mix(-.38, -.12, ramp(t, 0, 1.5)) + .31 * travel,
        spread: assembly * 1.32,
      });
      paint.restore();
    }

    paint.save();
    paint.translate(screenX - zoom * target.x, screenY - zoom * target.y);
    paint.scale(zoom, zoom);
    paint.drawImage(ctx.canvas, 0, 0, width, height);
    this.circuit.draw(paint, bird, width, height, t - SEATED);
    paint.restore();

    // Replace the original pose with this camera frame. The stage stays
    // transparent and the live bird appears exactly once throughout the shot.
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(layer, 0, 0, width, height);
  }
}
