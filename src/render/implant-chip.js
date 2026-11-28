// Geometry is in chip widths. Positive z faces the camera. Keep the model small
// enough to render with the same Canvas 2D pipeline as the offline bird.
const graphite = [70, 53, 57];
const titanium = [185, 170, 150];
const gold = [205, 158, 79];
const glass = [112, 53, 58];
const amber = [255, 215, 146];

function plate(x, y, width, height, cut, z) {
  const left = x - width / 2, right = x + width / 2;
  const top = y - height / 2, bottom = y + height / 2;
  return [
    [left + cut, top, z], [right - cut, top, z], [right, top + cut, z],
    [right, bottom - cut, z], [right - cut, bottom, z], [left + cut, bottom, z],
    [left, bottom - cut, z], [left, top + cut, z],
  ];
}

const faces = [];
function housing(x, y, width, height, z, thickness, bevel, color, lift = 0) {
  const bottom = plate(x, y, width, height, bevel, z);
  const top = plate(x, y, width, height, bevel, z + thickness);
  faces.push({points: top, color, lift}, {points: [...bottom].reverse(), color, lift});
  for (let i = 0; i < top.length; i++) {
    const next = (i + 1) % top.length;
    faces.push({points: [bottom[i], bottom[next], top[next], top[i]], color, lift});
  }
}

// The ceramic substrate, titanium bezel and glass die separate in the opening shot.
housing(0, 0, 1, 1, -.11, .17, .105, graphite);
housing(0, 0, .98, .98, .06, .045, .10, titanium, .08);
housing(0, 0, .84, .84, .105, .06, .085, graphite, .21);
housing(0, 0, .52, .52, .165, .075, .065, glass, .38);
for (let index = -2; index <= 2; index++) {
  const p = index * .15;
  // Real side faces on the contacts catch the light as the package rolls.
  for (const edge of [-1, 1]) {
    housing(edge * .54, p, .12, .067, -.08, .075, .012, gold);
    housing(p, edge * .54, .067, .12, -.08, .075, .012, gold);
  }
}

// Etched tracks share their parent layer's depth and disappear behind its rim.
const etchings = [];
for (let i = -2; i <= 2; i++) {
  const p = i * .105;
  for (let side = 0; side < 4; side++) {
    const c = Math.cos(side * Math.PI / 2), s = Math.sin(side * Math.PI / 2);
    const points = [[p, -.28], [p, -.31], [p * 1.22, -.34], [p * 1.22, -.385]]
      .map(([x, y]) => [x*c-y*s, x*s+y*c, .166]);
    etchings.push({points, color: gold, lift: .21, width: .009});
  }
}
const signal = [[-.18,.015],[-.10,.015],[-.055,-.105],[.005,.115],[.065,-.02],[.17,-.02]];
etchings.push({points: signal.map(([x,y]) => [x,y,.241]), color: amber, lift: .38, width: .019});

export function drawImplantChip(ctx, {x, y, size, yaw, pitch, roll, spread}) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cx = Math.cos(pitch), sx = Math.sin(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const focal = 4.2;
  function project([px, py, pz], lift) {
    const z = pz + spread * lift;
    const a = cy * px + sy * z;
    const b = -sy * px + cy * z;
    const bY = cx * py - sx * b;
    const depth = sx * py + cx * b;
    const rx = a * cr - bY * sr;
    const ry = a * sr + bY * cr;
    const factor = size * focal / (focal - depth);
    return {x: x + rx * factor, y: y + ry * factor, rx, ry, depth};
  }

  const visible = [];
  for (const face of faces) {
    const points = face.points.map(point => project(point, face.lift));
    const [a, b, c] = points;
    const ux=b.rx-a.rx, uy=b.ry-a.ry, uz=b.depth-a.depth;
    const vx=c.rx-a.rx, vy=c.ry-a.ry, vz=c.depth-a.depth;
    const nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx;
    if (nz*(focal-a.depth) - nx*a.rx - ny*a.ry <= 0) continue;
    const length = Math.hypot(nx, ny, nz);
    const diffuse = Math.max(0, (-.44*nx - .60*ny + .67*nz) / length);
    const gloss = Math.pow(Math.max(0, (-.24*nx - .33*ny + .913*nz) / length), 17);
    const rgb = face.color.map(channel => Math.min(255, Math.round(channel*(.50 + .59*diffuse) + 93*gloss)));
    const sheen = (face.color === glass || face.color === titanium) && face.points.length === 8;
    visible.push({points, color: 'rgb(' + rgb.join(',') + ')', sheen,
      depth: points.reduce((sum, p) => sum+p.depth, 0) / points.length});
  }
  for (const line of etchings) {
    const points = line.points.map(point => project(point, line.lift));
    // The camera orbits only the front hemisphere. Attach the etching to the
    // hosting face's depth, so adjacent layers can occlude it when exploded.
    const center = project([0, 0, line.points[0][2]], line.lift);
    visible.push({points, depth: center.depth + .002, width: line.width * size,
      color: 'rgb(' + line.color.join(',') + ')'});
  }
  visible.sort((a, b) => a.depth - b.depth);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const surface of visible) {
    ctx.beginPath();
    surface.points.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    if (surface.width) {
      ctx.strokeStyle = surface.color;
      ctx.lineWidth = Math.max(.32, surface.width);
      ctx.stroke();
    } else {
      ctx.closePath();
      ctx.fillStyle = surface.color;
      ctx.fill();
      if (surface.sheen) {
        // A fixed strip light sweeps across polished metal as the package turns.
        const a = surface.points[0], b = surface.points[4];
        const reflection = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
        const band = .49 + .27 * Math.sin(yaw);
        reflection.addColorStop(0, '#ffe8b805');
        reflection.addColorStop(band - .19, '#fff0cd00');
        reflection.addColorStop(band, '#fff4d944');
        reflection.addColorStop(band + .1, '#fff4d907');
        reflection.addColorStop(1, '#34151c1c');
        ctx.fillStyle = reflection;
        ctx.fill();
      }
    }
  }
  ctx.restore();
}
