import { drawPerchTree } from './perch-tree.js';

const castRight = .44;
const castForward = .058;

// Soften a projected silhouette while it is still small. This is run only
// when a new species or camera size invalidates the artwork.
function soften(source, target, dx, dy) {
  const ctx = target.getContext('2d');
  const weights = [1, 4, 6, 4, 1];
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < weights.length; i++) {
    ctx.globalAlpha = weights[i] / 16;
    ctx.drawImage(source, (i - 2) * dx, (i - 2) * dy);
  }
  ctx.restore();
}

export class SpecimenDepth {
  constructor() {
    this.cast = document.createElement('canvas');
    this.rear = document.createElement('canvas');
    this.lookX = 0;
    this.lookY = 0;
  }

  setView(x, y) {
    this.lookX = x;
    this.lookY = y;
  }

  rebuild(bird, width, height, dpr) {
    this.rear.width = bird.feathers.width;
    this.rear.height = bird.feathers.height;
    const rear = this.rear.getContext('2d');
    rear.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawPerchTree(rear, bird, 'rear');

    const silhouette = document.createElement('canvas');
    const horizontal = document.createElement('canvas');
    const resolution = Math.min(1, 256 / width);
    const softCast = document.createElement('canvas');
    for (const layer of [silhouette, horizontal, softCast]) {
      layer.width = Math.max(1, Math.ceil(width * resolution));
      layer.height = Math.max(1, Math.ceil(height * resolution));
    }
    const ground = bird.model.toScreen(0, .95).y;
    const paint = silhouette.getContext('2d');
    paint.scale(resolution, resolution);
    // Project the actual outline down and to the right of the upper-left light.
    // A taller crown casts farther across the floor than a low tail feather.
    paint.transform(1, 0, -castRight, -castForward, castRight * ground, (1 + castForward) * ground);
    paint.drawImage(bird.feathers, 0, 0, width, height);
    paint.setTransform(1, 0, 0, 1, 0, 0);
    paint.globalCompositeOperation = 'source-in';
    paint.fillStyle = 'rgba(43, 65, 79, .20)';
    paint.fillRect(0, 0, silhouette.width, silhouette.height);
    const softness = Math.max(1, bird.model.layout.scale * resolution * .038);
    soften(silhouette, horizontal, softness, 0);
    soften(horizontal, softCast, 0, softness * .8);

    // Upscale only once. The shadow covers a short strip of ground, especially
    // on Retina displays where stretching the whole stage each frame is costly.
    const bounds = bird.getHitArea();
    const headY = bounds.top * height;
    const feetY = (bounds.top + bounds.height) * height;
    const pad = (2 * softness + 2) / resolution;
    const x = Math.max(0, Math.floor(bounds.left * width + castRight * (ground - feetY) - pad));
    const y = Math.max(0, Math.floor(ground + castForward * (ground - feetY) - pad));
    const right = Math.min(width, Math.ceil((bounds.left + bounds.width) * width + castRight * (ground - headY) + pad));
    const bottom = Math.min(height, Math.ceil(ground + castForward * (ground - headY) + pad));
    this.castX = x;
    this.castY = y;
    this.castWidth = Math.max(1, right - x);
    this.castHeight = Math.max(1, bottom - y);
    this.cast.width = Math.ceil(this.castWidth * dpr);
    this.cast.height = Math.ceil(this.castHeight * dpr);
    this.cast.getContext('2d').drawImage(softCast,
      x * resolution, y * resolution, this.castWidth * resolution, this.castHeight * resolution,
      0, 0, this.cast.width, this.cast.height);
  }

  draw(ctx, width, height, scale, hideBird) {
    // Near toes and their supporting bark stay registered. The back fork and
    // floor sit at different depths relative to that plane as the camera tilts.
    if (!hideBird) ctx.drawImage(this.cast,
      this.castX - this.lookX * .033 * scale, this.castY - this.lookY * .015 * scale,
      this.castWidth, this.castHeight);
    ctx.drawImage(this.rear,
      -this.lookX * .014 * scale, -this.lookY * .006 * scale, width, height);
  }
}
