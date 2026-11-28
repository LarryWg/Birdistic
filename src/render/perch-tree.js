// Everything is placed in the bird's camera coordinates. The two foot
// anchors determine the upper surface of the perch for every species.
export function drawPerchTree(ctx, renderer) {
  const model = renderer.model;
  const {scale} = model.layout;
  const rng = seededRandom(1205);
  const unit = scale / 220;
  const p = (x, y, radius) => {
    const point = model.toScreen(x, y);
    return [point.x, point.y, radius * scale];
  };
  const wood = points => paintLimb(ctx, points, unit, rng);

  // Diffuse blue-grey grounding, with narrower contact shadows beneath the
  // two low forks. The gradient fades into the transparent stage at its edge.
  function shadow(x, y, rx, ry, opacity) {
    const point = model.toScreen(x, y);
    ctx.save();
    ctx.translate(point.x, point.y);
    ctx.scale(rx * scale, ry * scale);
    const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    shade.addColorStop(0, 'rgba(67,89,101,' + opacity + ')');
    shade.addColorStop(0.56, 'rgba(87,110,123,' + (opacity * 0.45) + ')');
    shade.addColorStop(1, 'rgba(103,125,137,0)');
    ctx.fillStyle = shade;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  shadow(-0.05, 0.960, 1.04, 0.085, 0.17);
  shadow(-0.56, 0.94, 0.32, 0.040, 0.13);
  shadow(0.42, 0.943, 0.23, 0.031, 0.11);

  // Lateral twigs sit behind the main limb. The fork tips taper to intact
  // buds and the shaded underside follows the rise of the central bough.
  wood([p(-0.52, 0.799, 0.038), p(-0.685, 0.738, 0.027), p(-0.760, 0.625, 0.017),
    p(-0.846, 0.586, 0.010), p(-0.903, 0.505, 0.003), p(-0.962, 0.467, 0.0009)]);
  wood([p(-0.800, 0.600, 0.010), p(-0.844, 0.632, 0.007), p(-0.920, 0.623, 0.001)]);
  wood([p(0.29, 0.710, 0.022), p(0.428, 0.750, 0.018), p(0.476, 0.855, 0.014),
    p(0.548, 0.901, 0.009), p(0.604, 0.886, 0.003)]);
  wood([p(0.48, 0.677, 0.018), p(0.576, 0.578, 0.014), p(0.675, 0.557, 0.009),
    p(0.738, 0.454, 0.003), p(0.795, 0.422, 0.001)]);

  wood([p(-1.095, 0.773, 0.001), p(-1.018, 0.800, 0.010), p(-0.866, 0.811, 0.022),
    p(-0.731, 0.880, 0.038), p(-0.620, 0.855, 0.048), p(-0.528, 0.786, 0.051),
    p(-0.405, 0.791, 0.038), p(-0.230, 0.758, 0.031),
    p(-0.022, 0.678 + 0.030, 0.030), p(0.136, 0.676 + 0.027, 0.027),
    p(0.292, 0.710, 0.026), p(0.475, 0.677, 0.023), p(0.658, 0.663, 0.017),
    p(0.796, 0.609, 0.011), p(0.914, 0.609, 0.006), p(0.984, 0.584, 0.001)]);
  const flora = model.currentSpecies.plumage.botanicalType;
  function leaf(x, y, angle, length, shade = false) {
    if (flora === 'treefern') {
      renderer._drawTreeFernFrond(ctx, x, y, angle, length, 1, shade ? 0.85 : 1);
    } else if (flora === 'wattle') {
      renderer._drawPhyllodeLeaf(ctx, x, y, angle, length, shade ? 0.85 : 1);
    } else {
      renderer._drawBotanicalLeaf(ctx, x, y, angle, length,
        length * (flora === 'mallow' ? 0.42 : 0.28),
        shade ? '#75836a' : '#869377', shade ? '#969a7d' : '#a9ab82',
        shade ? -1 : 1, flora === 'mallow');
    }
  }
  leaf(0.695, 0.530, -1.50, 0.136, true);
  leaf(0.750, 0.450, -0.20, 0.15);
  leaf(-0.898, 0.513, -2.34, 0.100, true);
}

function seededRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// A Catmull–Rom spine defines a smoothly tapering round limb. Each sample
// carries its screen normal so bark furrows turn around bends with the wood.
function traceLimb(points, unit) {
  const result = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[Math.max(0, i - 1)];
    const b = points[i];
    const c = points[i + 1];
    const d = points[Math.min(points.length - 1, i + 2)];
    const count = Math.max(4, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / (6 * unit)));
    for (let s = 0; s <= count; s++) {
      if (i > 0 && s === 0) continue;
      const t = s / count;
      function interpolate(k) {
        const v = (c[k] - a[k]) * 0.5;
        const w = (d[k] - b[k]) * 0.5;
        return b[k] + t * (v + t * (3 * (c[k] - b[k]) - 2 * v - w
          + t * (2 * (b[k] - c[k]) + v + w)));
      }
      result.push({x: interpolate(0), y: interpolate(1), r: interpolate(2)});
    }
  }
  let distance = 0;
  for (let i = 0; i < result.length; i++) {
    const a = result[Math.max(0, i - 1)], b = result[Math.min(result.length - 1, i + 1)];
    const dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy) || 1;
    const point = result[i];
    distance += Math.hypot(point.x - a.x, point.y - a.y) / unit;
    point.nx = dy / length;
    point.ny = -dx / length;
    point.r *= 1 + 0.035 * Math.sin(distance * 0.15) + 0.014 * Math.sin(distance * 0.61);
    point.distance = distance;
  }
  return result;
}

function edge(ctx, point, fraction, move) {
  const x = point.x + point.nx * point.r * fraction;
  const y = point.y + point.ny * point.r * fraction;
  if (move) ctx.moveTo(x, y);
  else ctx.lineTo(x, y);
}

function paintLimb(ctx, controls, unit, rng) {
  const spine = traceLimb(controls, unit);
  const last = spine.length - 1;
  ctx.save();
  ctx.beginPath();
  spine.forEach((point, i) => edge(ctx, point, 1, i === 0));
  for (let i = last; i >= 0; i--) edge(ctx, spine[i], -1, false);
  ctx.closePath();
  ctx.fillStyle = '#4c4939';
  ctx.fill();
  ctx.clip();

  // Light from above-right models a rounded section. The right side of an
  // upright trunk and the upper surface of a horizontal limb catch the sun.
  for (let i = 1; i <= last; i++) {
    const a = spine[i - 1], b = spine[i];
    const grad = ctx.createLinearGradient(a.x - a.nx * a.r, a.y - a.ny * a.r,
      a.x + a.nx * a.r, a.y + a.ny * a.r);
    for (let k = 0; k <= 8; k++) {
      const across = k / 4 - 1;
      const front = Math.sqrt(Math.max(0, 1 - across * across));
      const light = Math.max(0, across * (a.nx * 0.50 - a.ny * 0.69) + front * 0.50);
      grad.addColorStop(k / 8, 'rgb(' + [44 + 88 * light, 47 + 72 * light, 37 + 48 * light].map(Math.round).join(',') + ')');
    }
    ctx.beginPath();
    edge(ctx, a, 1, true); edge(ctx, b, 1, false);
    edge(ctx, b, -1, false); edge(ctx, a, -1, false);
    ctx.closePath();
    ctx.fillStyle = ctx.strokeStyle = grad;
    ctx.lineWidth = 0.7 * unit;
    ctx.fill();
    ctx.stroke();
  }

  // Uneven broken fissures and the sunlit lips of bark plates. Length and
  // depth increase with branch girth; younger twigs keep smooth skin.
  ctx.lineCap = 'round';
  for (let i = 0; i < last; i++) {
    const girth = spine[i].r / unit;
    const marks = Math.ceil(girth * 0.43);
    for (let m = 0; m < marks; m++) {
      const across = rng() * 2 - 1;
      const n = Math.min(last, i + 1 + Math.floor(rng() * Math.min(6, girth * 0.24)));
      const phase = rng() * Math.PI * 2;
      const drift = (rng() - 0.5) * 0.10;
      const width = unit * (0.34 + rng() * Math.min(2.3, girth * 0.113));
      const dark = rng() < 0.56;
      const lightFacing = across * (spine[i].nx * 0.50 - spine[i].ny * 0.69);
      ctx.strokeStyle = dark ? 'rgba(25,27,21,0.32)'
        : lightFacing > 0 ? 'rgba(197,179,133,0.28)' : 'rgba(155,150,121,0.15)';
      ctx.lineWidth = dark ? width : Math.max(0.4 * unit, width * 0.54);
      ctx.beginPath();
      for (let j = i; j <= n; j++) {
        const u = (j - i) / (n - i);
        const bump = 0.045 * Math.sin(phase + spine[j].distance * 0.104);
        edge(ctx, spine[j], across + drift * u + bump, j === i);
      }
      ctx.stroke();
    }
  }
  // Old branch scars interrupt the lengthwise grain. Small grey-green
  // lichens gather on the lit rim of the larger, slower-growing branches.
  for (let i = 7; i < last - 2; i += 5 + Math.floor(rng() * 9)) {
    const point = spine[i], radius = point.r;
    if (radius < unit * 7) continue;
    const facing = Math.sign(point.nx * 0.50 - point.ny * 0.69);
    const across = (0.45 + rng() * 0.46) * facing;
    ctx.save();
    ctx.translate(point.x + point.nx * radius * across, point.y + point.ny * radius * across);
    ctx.rotate(Math.atan2(point.nx, -point.ny));
    for (let l = 0; l < 12; l++) {
      const x = (rng() - 0.5) * radius * 1.05;
      const y = (rng() - 0.5) * radius * 0.24;
      const size = unit * (0.55 + rng() * 1.7);
      ctx.fillStyle = l % 4 === 0 ? 'rgba(177,180,147,.45)' : 'rgba(137,152,127,.42)';
      ctx.beginPath();
      ctx.ellipse(x, y, size * 1.5, size, rng(), 0, 2 * Math.PI);
      ctx.fill();
    }
    ctx.restore();
  }
  if (Math.max(...controls.map(point => point[2])) > 10 * unit) {
    const point = spine[Math.floor(last * 0.26)], r = point.r;
    ctx.save();
    ctx.translate(point.x - point.nx * r * 0.08, point.y - point.ny * r * 0.08);
    ctx.rotate(Math.atan2(point.nx, -point.ny) - 0.14);
    for (let ring = 3; ring >= 1; ring--) {
      ctx.beginPath();
      const rad = r * ring / 4;
      ctx.ellipse(0, 0, rad * 1.26, rad * 0.33, 0, 0, Math.PI * 2);
      ctx.fillStyle = ring === 1 ? 'rgba(35,34,24,0.65)' : 'rgba(107,97,67,0.42)';
      ctx.fill();
      ctx.lineWidth = unit;
      ctx.strokeStyle = 'rgba(53,50,34,0.65)';
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}
