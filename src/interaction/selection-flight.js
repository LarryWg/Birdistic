import { portraitCamera } from '../render/studio-bird.js';

const FLIGHT_MS = 920;
const mix = (a, b, t) => a + (b - a) * t;
const ease = t => {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
};
const curve = (p0, p1, p2, p3, t) => {
  const a = mix(p0, p1, t), b = mix(p1, p2, t), c = mix(p2, p3, t);
  return mix(mix(a, b, t), mix(b, c, t), t);
};

// Transform the isolated bird's bounds from the studio camera into the actual
// portrait camera, including the letterboxing of its CSS object-fit: contain.
function portraitBounds(canvas, species, camera, bounds, width, height) {
  const tile = canvas.getBoundingClientRect();
  const fit = Math.min(tile.width / canvas.width, tile.height / canvas.height);
  const portrait = portraitCamera(canvas.width, canvas.height, species);
  const ratio = fit * portrait.scale / camera.scale;
  return {
    cx: tile.left + (tile.width - fit * canvas.width) / 2 + fit * portrait.cx +
      ((bounds.left + bounds.width / 2) * width - camera.cx) * ratio,
    cy: tile.top + (tile.height - fit * canvas.height) / 2 + fit * portrait.cy +
      ((bounds.top + bounds.height / 2) * height - camera.cy) * ratio,
    width: bounds.width * width * ratio,
    height: bounds.height * height * ratio,
  };
}

export class SelectionFlight {
  constructor(cover, bird, onLand) {
    this.cover = cover;
    this.bird = bird;
    this.onLand = onLand;
    this.overlay = document.createElement('canvas');
    this.overlay.id = 'selection-flight';
    this.overlay.setAttribute('aria-hidden', 'true');
    this.overlay.hidden = true;
    document.body.appendChild(this.overlay);
    this.ctx = this.overlay.getContext('2d');
    this.active = false;
    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.reduced.addEventListener('change', () => {
      if (this.active && this.reduced.matches) this.land();
    });
    window.addEventListener('hashchange', () => this.cancel());
    window.addEventListener('resize', () => this.cancel());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.cancel(); });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') this.cancel();
    });
  }

  start(portrait) {
    this.cancel();
    if (this.reduced.matches || !portrait || !portrait.clientWidth) {
      this.onLand();
      return;
    }
    this.active = true;
    this.portrait = portrait;
    this.portraitVisibility = portrait.style.visibility;
    portrait.style.visibility = 'hidden';
    this.origin = null;
    this.overlay.hidden = false;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.overlay.width = Math.round(this.overlay.clientWidth * this.dpr);
    this.overlay.height = Math.round(this.overlay.clientHeight * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  cancel() {
    if (!this.active) return;
    this.active = false;
    this.portrait.style.visibility = this.portraitVisibility;
    this.overlay.hidden = true;
    this.overlay.style.transform = '';
    this.portrait = null;
  }

  land() {
    this.cancel();
    this.onLand();
  }

  // The overlay is in viewport coordinates. Bring it into the studio's real
  // perspective plane as it lands, including any current cursor-driven tilt.
  alignToPerch(host, progress) {
    const transform = this.cover.style.transform;
    if (!transform || progress <= .65) {
      this.overlay.style.transform = '';
      return;
    }
    const tilt = new DOMMatrix(getComputedStyle(this.cover).transform).toFloat64Array();
    const amount = ease((progress - .65) / .35);
    const matrix = new DOMMatrix().toFloat64Array().map((v, i) => mix(v, tilt[i], amount));
    this.overlay.style.transformOrigin = `${host.left + host.width / 2}px ${host.top + host.height / 2}px`;
    const perspective = getComputedStyle(this.cover.parentElement).perspective;
    this.overlay.style.transform = `perspective(${perspective}) matrix3d(${matrix.join(',')})`;
  }

  draw(timestamp, width, height) {
    const bounds = this.bird.getHitArea();
    if (!bounds || !width || !height) {
      this.cancel();
      return;
    }
    const { model } = this.bird;
    if (!this.origin) {
      this.origin = portraitBounds(this.portrait, model.currentSpecies, model.layout, bounds, width, height);
      this.started = timestamp;
    }
    const t = Math.min(1, (timestamp - this.started) / FLIGHT_MS);
    if (t >= 1) {
      this.land();
      return;
    }
    const host = this.cover.parentElement.getBoundingClientRect();
    const endX = host.left + (bounds.left + bounds.width / 2) * host.width;
    const endY = host.top + (bounds.top + bounds.height / 2) * host.height;
    const start = this.origin;
    const climb = Math.max(42, Math.abs(start.cy - endY) * .43);
    const leadIn = Math.min(76, Math.max(24, host.width * .085));
    const progress = ease(t);
    const x = curve(start.cx, start.cx, endX - leadIn, endX, progress);
    const y = curve(start.cy, start.cy - climb * 1.5, endY - climb, endY, progress);
    const w = mix(start.width, bounds.width * host.width, progress);
    const h = mix(start.height, bounds.height * host.height, progress);

    // Right-hand dock birds turn left during the crossing and swing back
    // around for a forward-facing flare onto the branch.
    const leftward = start.cx - endX > leadIn;
    const turn = leftward ? ease(t / .19) * (1 - ease((t - .46) / .29)) : 0;
    const yaw = Math.cos(Math.PI * turn);
    const facing = Math.sign(yaw) * (.25 + .75 * Math.abs(yaw));
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.overlay.width / this.dpr, this.overlay.height / this.dpr);
    this.alignToPerch(host, t);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-Math.sign(facing) * .16 * Math.sin(Math.PI * t));
    ctx.scale(facing, 1);
    this.bird.drawFlightPose(ctx, { x: -w / 2, y: -h / 2, width: w, height: h }, t);
    ctx.restore();
  }
}
