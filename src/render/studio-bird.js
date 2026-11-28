import { applyPlumageRelief, drawLayeredWing } from './plumage-relief.js';
import { FlightBird } from './flight-bird.js';
import { SpecimenDepth } from './specimen-depth.js';
import { drawPerchTree } from './perch-tree.js';
import { SPECIES_PRESETS } from '../driver/birdsong-presets.js';
import { SyrinxAnatomyModel } from '../physics/anatomy-model.js';
import { SyrinxAnatomicalRenderer } from './anatomical-renderer.js';

export function studioCamera(width, height, species) {
  const lyre = species.plumage.hasLyreTail;
  const scale = Math.min(width * (lyre ? .37 : .42), height * (lyre ? .49 : .53));
  return { scale, cx: width * .5 + scale * (lyre ? .13 : .052),
    cy: height * .5 - scale * (lyre ? .20 : .17) };
}

// The studio and anatomy views share one live animal but have different
// camera frames. The inherited toScreen() reads this view's own layout.
export class StudioBird extends SyrinxAnatomicalRenderer {
  constructor(model) {
    const view = Object.create(model);
    view.layout = { ...model.layout };
    super(view);
    this.feathers = document.createElement('canvas');
    this.scene = document.createElement('canvas');
    this.hitArea = null;
    this.flight = new FlightBird();
    this.depth = new SpecimenDepth();
    this.cachedSpecies = null;
  }

  render(ctx, width, height, telemetry, { hideBird = false } = {}) {
    if (!width || !height) return;
    const { model, feathers } = this;
    const { layout, currentSpecies, landmarks } = model;
    Object.assign(layout, studioCamera(width, height, currentSpecies));
    const { scale } = layout;
    const dpr = ctx.getTransform().a;
    const pixelWidth = Math.round(width * dpr);
    const pixelHeight = Math.round(height * dpr);
    const resized = !this.viewport || this.viewport.width !== width || this.viewport.height !== height
      || this.viewport.dpr !== dpr;
    if (this.cachedSpecies !== currentSpecies || this.cachedPlumage !== currentSpecies.plumage || resized) {
      feathers.width = pixelWidth;
      feathers.height = pixelHeight;
      const paint = feathers.getContext('2d');
      paint.scale(dpr, dpr);
      // Thousands of watercolor and ink strokes remain static between notes.
      // Keep these in one transparent layer; animate the bill and eye on top.
      this._drawBirdExteriorBack(paint, landmarks, null, { fullPlumage: true, showPerch: false, showFoldedWing: Boolean(currentSpecies.isSynthBird) });
      drawLayeredWing(paint, model);
      applyPlumageRelief(paint, model);
      this.viewport = {width, height, dpr};
      this.measureHitArea(width, height);

      this.depth.rebuild(this, width, height, dpr);
      // The supporting limb is shared. Only the lyrebird uses a wider camera.
      if (resized || this.cachedSpecies?.plumage.hasLyreTail !== currentSpecies.plumage.hasLyreTail) {
        this.scene.width = pixelWidth;
        this.scene.height = pixelHeight;
        const scene = this.scene.getContext('2d');
        scene.scale(dpr, dpr);
        drawPerchTree(scene, this, 'front');
      }
      this.flight.invalidate();
      this.cachedSpecies = currentSpecies;
      this.cachedPlumage = currentSpecies.plumage;
    }
    ctx.clearRect(0, 0, width, height);
    this.depth.draw(ctx, width, height, scale, hideBird);
    ctx.drawImage(this.scene, 0, 0, width, height);
    if (hideBird) return;
    const singing = (telemetry?.activeL || telemetry?.activeR) && model.dofs.pSub.value > 0.55;
    const face = singing
      ? { ...landmarks, beakOpenNorm: Math.min(1, landmarks.beakOpenNorm * 2.1) }
      : landmarks;
    this.drawFeatheredBird(ctx, width, height, face);

    if (singing) {
      const tip = model.getPartAnchorNorm('beak');
      const origin = model.toScreen(tip.nx + 0.035, tip.ny);
      ctx.save();
      ctx.strokeStyle = '#a4603b';
      ctx.lineWidth = Math.max(1, scale * 0.006);
      ctx.lineCap = 'round';
      for (const offset of [0, 0.5]) {
        const phase = (model.time * 1.9 + offset) % 1;
        ctx.globalAlpha = Math.sin(phase * Math.PI) * 0.58;
        ctx.beginPath();
        ctx.arc(origin.x, origin.y, scale * (0.05 + phase * 0.16), -0.63, 0.28);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawFeatheredBird(ctx, width, height, face) {
    ctx.drawImage(this.feathers, 0, 0, width, height);
    this._drawBirdFaceAndFeet(ctx, face, null, {roundPerch: true});
  }

  drawFlightPose(ctx, rectangle, progress) {
    this.flight.draw(ctx, this, rectangle, progress);
  }

  getHitArea() {
    return this.hitArea;
  }

  // Measure the rendered bird before adding the branch or its ground shadow.
  // The small mask is rebuilt only when the species or viewport changes.
  measureHitArea(width, height) {
    const mask = document.createElement('canvas');
    const ratio = Math.min(1, 160 / Math.max(width, height));
    mask.width = Math.max(1, Math.round(width * ratio));
    mask.height = Math.max(1, Math.round(height * ratio));
    const ctx = mask.getContext('2d', {willReadFrequently: true});
    ctx.scale(mask.width / width, mask.height / height);
    this.drawFeatheredBird(ctx, width, height, this.model.landmarks);
    const pixels = ctx.getImageData(0, 0, mask.width, mask.height).data;
    let left = mask.width, right = 0, top = mask.height, bottom = 0;
    for (let y = 0; y < mask.height; y++) {
      for (let x = 0; x < mask.width; x++) {
        if (pixels[(y * mask.width + x) * 4 + 3] < 16) continue;
        left = Math.min(left, x);
        right = Math.max(right, x + 1);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y + 1);
      }
    }
    this.hitArea = {left: left / mask.width, top: top / mask.height,
      width: (right - left) / mask.width, height: (bottom - top) / mask.height};
  }

}

let portraitModel;
let portraitRenderer;

export function portraitCamera(width, height, species) {
  const scale = Math.min(width / 256, height / 192) * (species.plumage.hasLyreTail ? 97 : 109);
  return {scale, cx: width * 0.58, cy: height * 0.48};
}

export function drawVoicePortrait(canvas, species, customColor) {
  if (!portraitModel) {
    portraitModel = new SyrinxAnatomyModel();
    portraitRenderer = new SyrinxAnatomicalRenderer(portraitModel);
  }
  portraitModel.selectSpecies(SPECIES_PRESETS.indexOf(species), false);
  // Draw at illustration resolution before the browser downsamples to the
  // button. Fine pen strokes keep their proportions even on a tiny portrait.
  const width = 256;
  const height = 192;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  Object.assign(portraitModel.layout, portraitCamera(width, height, species));
  // Saved synth portraits each have their own color, independent of the live bird.
  if (customColor && species.isSynthBird) {
    const plumage = { ...species.plumage, customColor, body: customColor, crown: customColor, wing: customColor };
    portraitRenderer.model = Object.create(portraitModel, { currentSpecies: { value: { ...species, plumage } } });
  }
  try {
    const view = portraitRenderer.model;
    portraitRenderer._drawBirdExteriorBack(ctx, view.landmarks, null, { fullPlumage: true, showFoldedWing: Boolean(species.isSynthBird) });
    drawLayeredWing(ctx, view);
    applyPlumageRelief(ctx, view);
    portraitRenderer._drawBirdFaceAndFeet(ctx, view.landmarks, null);
  } finally {
    portraitRenderer.model = portraitModel;
  }
}
