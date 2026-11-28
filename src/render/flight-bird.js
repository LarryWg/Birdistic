import { applyPlumageRelief } from './plumage-relief.js';

const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Wing in its own shoulder frame. The wrist turns out on the upstroke and
// the longest primaries splay apart. The rear wing is seen in foreshortening.
function wing(ctx, plumage, lift, spread, near) {
  ctx.save();
  const reach = plumage.morph?.wingReach ?? 1;
  ctx.translate(near ? -.086 : -.035, near ? -.085 : -.123);
  const fold = 1 - spread;
  ctx.transform(
    mix(.91, .32, fold) * (near ? 1 : .78),
    mix(near ? .12 : -.18, .22, fold),
    mix(near ? .23 + .12 * (1 - lift) : -.43, .49, fold),
    mix(lift * (near ? 1 : .83), -.56, fold),
    0, 0
  );
  ctx.scale(reach, reach);
  const edge = plumage.wingEdge;
  const wingColor = near ? plumage.wing : plumage.wingEdge;
  const mantle = ctx.createLinearGradient(0, -.85, -.24, -.03);
  mantle.addColorStop(0, edge);
  mantle.addColorStop(.55, near ? wingColor : plumage.wing);
  mantle.addColorStop(1, near ? plumage.body : plumage.wing);
  ctx.fillStyle = mantle;
  ctx.beginPath();
  ctx.moveTo(.055, .025);
  ctx.bezierCurveTo(.10, -.19, .19, -.43, .15, -.50);
  ctx.bezierCurveTo(.12, -.64, -.095, -.89, -.255, -.99);
  ctx.quadraticCurveTo(-.434, -.90, -.56, -.62);
  ctx.quadraticCurveTo(-.50, -.26, -.27, -.091);
  ctx.quadraticCurveTo(-.148, .022, .055, .025);
  ctx.fill();

  const fan = .018 * spread * (lift + 1);
  for (let f = 8; f >= 0; f--) {
    const u = f / 8;
    const rootX = .112 - .206 * u, rootY = -.47 + .37 * u;
    const endX = -.254 - .30 * Math.sin(u * Math.PI * .72) - fan * u;
    const endY = -1.022 + .79 * Math.pow(u, 1.19);
    const width = .039 + .022 * u;
    const midX = (rootX + endX) / 2 + .035;
    const midY = (rootY + endY) / 2;
    ctx.fillStyle = f % 3 === 2 ? wingColor : mantle;
    ctx.beginPath();
    ctx.moveTo(rootX, rootY);
    ctx.quadraticCurveTo(midX + width, midY - width, endX, endY);
    ctx.quadraticCurveTo(midX - width * 1.12, midY + width * 1.05, rootX - width * .5, rootY + .06);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(42,34,28,.38)';
    ctx.lineWidth = .004;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(242,229,199,.43)';
    ctx.lineWidth = .0028;
    ctx.beginPath();
    ctx.moveTo(rootX - .008, rootY + .012);
    ctx.quadraticCurveTo(midX, midY, mix(endX, midX, .12), mix(endY, midY, .12));
    ctx.stroke();
  }

  // Overlapping scapulars cover the quill bases at the wrist and shoulder.
  const covert = ctx.createLinearGradient(.10, -.50, -.22, -.01);
  covert.addColorStop(0, plumage.nape || plumage.body);
  covert.addColorStop(.38, near ? plumage.body : plumage.wing);
  covert.addColorStop(1, wingColor);
  ctx.fillStyle = covert;
  ctx.beginPath();
  ctx.moveTo(.055, .025);
  ctx.bezierCurveTo(.08, -.19, .188, -.38, .15, -.50);
  ctx.quadraticCurveTo(.11, -.565, -.09, -.664);
  ctx.quadraticCurveTo(-.04, -.55, -.043, -.502);
  ctx.quadraticCurveTo(-.13, -.54, -.19, -.55);
  ctx.quadraticCurveTo(-.155, -.454, -.134, -.409);
  ctx.quadraticCurveTo(-.23, -.446, -.277, -.432);
  ctx.quadraticCurveTo(-.232, -.349, -.217, -.321);
  ctx.quadraticCurveTo(-.312, -.326, -.356, -.307);
  ctx.quadraticCurveTo(-.27, -.115, -.18, -.064);
  ctx.quadraticCurveTo(-.08, .021, .055, .025);
  ctx.fill();

  ctx.save();
  ctx.clip();
  ctx.strokeStyle = 'rgba(50,42,32,.25)';
  ctx.fillStyle = 'rgba(244,228,198,.12)';
  ctx.lineWidth = .0022;
  for (let row = 0; row < 3; row++) {
    for (let f = 0; f < 7; f++) {
      const x = -.18 + f * .043 - row * .034;
      const y = -.112 - f * .046 - row * .071;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x - .070, y - .023, x - .079, y - .087);
      ctx.quadraticCurveTo(x - .023, y - .063, x, y);
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();

  ctx.strokeStyle = plumage.wingBar;
  ctx.lineWidth = near ? .0065 : .004;
  ctx.globalAlpha *= plumage.hasZebraBars ? .85 : .40;
  ctx.beginPath();
  for (let i = 1; i <= 5; i++) {
    const u = i / 6;
    const x = -.23 + .35 * u, y = -.12 - .36 * u;
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x - .054, y - .075, x - .094, y - .10);
  }
  ctx.stroke();
  ctx.restore();
}

function feet(ctx, plumage, spread) {
  ctx.save();
  ctx.lineCap = 'round';
  // As the wings flare, the ankle unfolds and the toes reach forward to grip.
  for (const x of [-.09, .071]) {
    const kneeX = x - .06, kneeY = mix(.53, .42, spread);
    const toeX = mix(x + .07, x - .18, spread);
    const toeY = mix(.675, .438, spread);
    ctx.strokeStyle = plumage.legColor;
    ctx.lineWidth = .0115;
    ctx.beginPath();
    ctx.moveTo(x, .344); ctx.lineTo(kneeX, kneeY); ctx.lineTo(toeX, toeY);
    ctx.stroke();
    ctx.lineWidth = .005;
    for (const [dx, dy] of [[-.035,.022],[.038,.023],[.060,.013]]) {
      ctx.beginPath();
      ctx.moveTo(toeX, toeY);
      ctx.quadraticCurveTo(toeX + dx * .8, toeY + dy * .16, toeX + dx, toeY + dy);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// The body cache is the actual species drawing without tucked wings or legs.
// Idle and landing reuse the original live face, resting feet and folded coat.
export class FlightBird {
  invalidate() { this.body = null; }

  draw(ctx, bird, rectangle, progress) {
    const area = bird.getHitArea();
    if (!area || !rectangle?.width || !rectangle.height) return;
    const model = bird.model, {scale, cx, cy} = model.layout;
    const {width, height} = bird.viewport;
    const left = area.left * width, top = area.top * height;
    const w = area.width * width, h = area.height * height;
    ctx.save();
    ctx.translate(rectangle.x, rectangle.y);
    ctx.scale(rectangle.width / w, rectangle.height / h);
    ctx.translate(-left, -top);
    const perched = () => {
      bird.drawFeatheredBird(ctx, width, height, model.landmarks);
    };
    if (progress <= 0 || progress >= 1) {
      perched();
      ctx.restore();
      return;
    }
    if (!this.body) {
      const body = document.createElement('canvas');
      const dpr = Math.min(2, bird.feathers.width / width);
      body.width = Math.ceil(w * dpr);
      body.height = Math.ceil(h * dpr);
      const paint = body.getContext('2d');
      paint.scale(body.width / w, body.height / h);
      paint.translate(-left, -top);
      bird._drawBirdExteriorBack(paint, model.landmarks, null,
        {fullPlumage: true, showPerch: false, showFoldedWing: false, showLegPlumage: false});
      applyPlumageRelief(paint, model, {foldedWing: false});
      bird._drawBirdFaceAndFeet(paint, model.landmarks, null, {showFeet: false});
      this.body = body;
    }

    const spread = smooth(0, .16, progress) * (1 - smooth(.76, 1, progress));
    const realCoat = 1 - smooth(.04, .43, spread);
    const flapping = progress * Math.PI * 2 * 3.2;
    const braking = smooth(.68, .87, progress);
    const lift = mix(Math.cos(flapping), .94, braking);
    const plumage = model.currentSpecies.plumage;
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    // The torso pitches forward into the airflow. A horizontal shear keeps
    // the bill level while the slim body and long tail trail behind it.
    ctx.transform(1 + .025 * spread, 0, -.42 * spread, 1 - .23 * spread, .025 * spread, 0);
    const opacity = ctx.globalAlpha;
    ctx.globalAlpha = opacity * Math.min(1, spread * 3);
    wing(ctx, plumage, mix(Math.cos(flapping - .33), .85, braking), spread, false);
    feet(ctx, plumage, spread);
    ctx.globalAlpha = opacity;
    ctx.drawImage(this.body, (left - cx) / scale, (top - cy) / scale, w / scale, h / scale);
    if (realCoat > 0) {
      ctx.save();
      ctx.globalAlpha = opacity * realCoat;
      ctx.scale(1 / scale, 1 / scale);
      ctx.translate(-cx, -cy);
      perched();
      ctx.restore();
    }
    ctx.globalAlpha = opacity * (1 - realCoat);
    wing(ctx, plumage, lift, spread, true);
    ctx.restore();
  }
}
