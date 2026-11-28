// Routes are expressed in the same coordinates as the illustrated feathers.
// Distance from the implant determines when each fork receives the signal.
function routeBoard(model) {
  const { headCx, headCy } = model.landmarks;
  const species = model.currentSpecies;
  const plumage = species.plumage;
  const routes = [];
  const root = { x: headCx - .055, y: headCy - .053, distance: 0 };
  const chips = [root];

  function connect(parent, kind, ...coordinates) {
    const points = [parent];
    let tip = parent;
    for (const [x, y] of coordinates) {
      tip = { x, y, distance: tip.distance + Math.hypot(x - tip.x, y - tip.y) };
      points.push(tip);
    }
    routes.push({ points, kind });
    return tip;
  }

  const crown = connect(root, 'main', [.082, headCy - .025], [.082, -.343]);
  connect(root, 'fine', [.132, headCy - .075], [.157, headCy - .075]);
  const neck = connect(crown, 'main', [.048, -.309], [.048, -.242]);
  connect(crown, 'copper', [.125, -.300], [.168, -.300], [.197, -.329], [.228, -.329]);
  const throat = connect(neck, 'fine', [.096, -.194], [.146, -.194]);
  connect(throat, 'fine', [.178, -.226]);
  connect(throat, 'fine', [.186, -.154], [.198, -.154], [.210, -.142]);
  connect(crown, 'fine', [.058, -.319], [.058, -.298], [.005, -.245], [.005, -.219]);
  const shoulder = connect(neck, 'main', [-.018, -.176], [-.018, -.146], [-.111, -.053]);
  const chest = connect(neck, 'main', [.09, -.200], [.09, -.104], [.052, -.066], [.052, -.018]);
  chips.push(shoulder, chest);

  // The copper bus follows the breast, stepping into short contact fingers.
  const ribs = connect(chest, 'copper', [.115, -.018], [.157, .024]);
  const innerRib = connect(chest, 'fine', [.082, .012], [.103, .012], [.128, .037], [.128, .092]);
  connect(innerRib, 'fine', [.142, .106], [.142, .179], [.126, .195]);
  const lowRib = connect(innerRib, 'fine', [.106, .114], [.106, .163]);
  connect(lowRib, 'copper', [.088, .181], [.057, .181]);
  connect(chest, 'fine', [.031, -.039], [.031, -.093], [.006, -.118], [-.012, -.118]);
  let outside = ribs;
  for (let i = 0; i < 4; i++) {
    const y = .05 + i * .055;
    const x = .17 - Math.max(0, i - 1) * .015;
    outside = connect(outside, 'copper', [x, y], [x, y + .011]);
    connect(outside, 'fine', [x + .018, y + .029], [x + .055, y + .029]);
  }
  const keel = connect(chest, 'main', [.013, .021], [.013, .095], [-.018, .126], [-.018, .182]);
  connect(keel, 'fine', [.03, .23], [.081, .23], [.124, .273], [.131, .273]);
  const belly = connect(keel, 'main', [-.061, .225], [-.061, .29]);
  const innerFlank = connect(keel, 'fine', [-.044, .156], [-.073, .156], [-.105, .124]);
  connect(innerFlank, 'fine', [-.105, .090], [-.086, .071], [-.086, .042]);
  const breast = connect(chest, 'fine', [-.001, -.018], [-.048, .029], [-.048, .090]);
  connect(breast, 'copper', [-.073, .115], [-.073, .13]);
  connect(belly, 'fine', [-.026, .255], [.004, .255], [.042, .293], [.100, .293]);
  connect(belly, 'copper', [-.104, .333], [-.154, .333], [-.174, .353]);

  // Folded primaries fan out from the shoulder in separate parallel lanes.
  const reach = plumage.morph.wingReach;
  let wing = shoulder;
  for (let i = 0; i < 5; i++) {
    const startX = -.119 - .022 * i, startY = -.047 - .003 * i;
    wing = connect(wing, 'fine', [startX, startY]);
    const endX = (-.387 - i * .051) * reach, endY = (.297 + i * .049) * reach;
    const laneX = -.180 - i * .037, laneY = .073 + i * .003;
    const metal = i === 2 ? 'copper' : i % 2 ? 'main' : 'fine';
    const vane = connect(wing, metal, [startX, startY + .022], [laneX, laneY]);
    const spine = connect(vane, metal, [laneX, laneY + .026], [endX + .048, endY - .053]);
    connect(spine, metal, [endX, endY]);
    if (i % 2 === 0) {
      connect(vane, 'fine', [laneX - .001, laneY - .018], [laneX - .026, laneY + .007]);
      connect(spine, 'fine', [endX + .048, endY - .032], [endX + .034, endY - .018]);
    }
  }
  connect(shoulder, 'copper', [-.092, -.034], [-.092, .001], [-.116, .025], [-.116, .048]);
  const flank = connect(keel, 'fine', [-.081, .182], [-.130, .231], [-.196, .231]);
  const tail = connect(flank, 'main', [-.27, .305], [-.312, .305], [-.418, .411]);
  if (plumage.hasLyreTail) {
    connect(tail, 'main', [-.52,.422], [-.72,.458], [-.92,.504], [-1.11,.56], [-1.26,.617]);
    connect(tail, 'copper', [-.507,.538], [-.694,.716], [-.868,.869], [-1.027,.979]);
  } else {
    const length = plumage.morph.tailLenMul;
    for (const offset of [-.012, .013]) {
      connect(tail, offset < 0 ? 'main' : 'copper', [-.448 + offset, .444 + offset],
        [-.418 - .397 * length + offset, .402 + .397 * length + offset]);
    }
  }

  const mass = species.organ.bodyMassG;
  const hockDrop = mass <= 14 ? .036 : mass <= 22 ? .018 : plumage.hasLyreTail ? -.008 : 0;
  const hip = connect(belly, 'fine', [-.022, .329], [.038, .329], [.062, .365]);
  connect(hip, 'fine', [.028 + .35 * hockDrop, .506 + hockDrop], [.136, .676]);
  const farHip = connect(belly, 'fine', [-.092, .321], [-.092, .382]);
  connect(farHip, 'fine', [-.138 + .35 * hockDrop, .52 + hockDrop], [-.022, .678]);
  return { root, chips, routes };
}

const styles = {
  main: { width: .007, color: '#ffda8c' },
  copper: { width: .0055, color: '#f0a879' },
  fine: { width: .0038, color: '#e5bb8d' },
};

// Draw only the part of each polyline reached by a wave, at constant speed
// through bends. The same geometry is used by the etching and moving charges.
function section(ctx, points, from, to) {
  let started = false;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    if (a.distance >= to) break;
    if (b.distance <= from) continue;
    const span = b.distance - a.distance;
    if (!started) {
      const u = Math.max(0, (from - a.distance) / span);
      ctx.moveTo(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u);
      started = true;
    }
    const v = Math.min(1, (to - a.distance) / span);
    ctx.lineTo(a.x + (b.x - a.x) * v, a.y + (b.y - a.y) * v);
  }
}

function drawChip(ctx, point, radius) {
  ctx.save();
  ctx.translate(point.x, point.y);
  ctx.rotate(-.38);
  ctx.fillStyle = '#dfb679';
  for (const i of [-1, 0, 1]) {
    ctx.fillRect(-radius * 1.4, i * radius * .55 - .0015, 2.8 * radius, .003);
  }
  ctx.fillStyle = '#40282c';
  ctx.fillRect(-radius, -radius, 2 * radius, 2 * radius);
  ctx.lineWidth = .0038;
  ctx.strokeStyle = '#f0ce95';
  ctx.strokeRect(-radius, -radius, 2 * radius, 2 * radius);
  ctx.fillStyle = '#aa6440';
  ctx.fillRect(-radius * .67, -radius * .65, radius * 1.34, radius * 1.3);
  ctx.fillStyle = '#fbdda0';
  ctx.fillRect(-radius * .33, -radius * .33, radius * .66, radius * .66);
  ctx.restore();
}

const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

export class PlumageCircuit {
  constructor() {
    this.surface = document.createElement('canvas');
    this.mask = document.createElement('canvas');
  }

  prepare(bird, width, height) {
    const { model } = bird;
    const dpr = bird.feathers.width / width;
    const hit = bird.getHitArea();
    this.x = Math.floor(hit.left * width) - 4;
    this.y = Math.floor(hit.top * height) - 4;
    this.surface.width = this.mask.width = Math.ceil((hit.width * width + 8) * dpr);
    this.surface.height = this.mask.height = Math.ceil((hit.height * height + 8) * dpr);
    const mask = this.mask.getContext('2d');
    mask.setTransform(dpr, 0, 0, dpr, -this.x * dpr, -this.y * dpr);
    bird.drawFeatheredBird(mask, width, height, model.landmarks);
    this.board = routeBoard(model);
    this.hit = hit;
    this.dpr = dpr;
  }

  draw(ctx, bird, width, height, age) {
    if (age <= 0 || age >= 3.5) return;
    if (this.hit !== bird.getHitArea()) this.prepare(bird, width, height);
    const paint = this.surface.getContext('2d');
    const { root, routes, chips } = this.board;
    const { cx, cy, scale } = bird.model.layout;
    const dpr = this.dpr;
    const front = age * 1.20;
    paint.setTransform(1, 0, 0, 1, 0, 0);
    paint.clearRect(0, 0, this.surface.width, this.surface.height);
    paint.setTransform(scale * dpr, 0, 0, scale * dpr, (cx - this.x) * dpr, (cy - this.y) * dpr);

    // A tinted wave under the traces leaves the feather grain visible.
    const radius = Math.max(.035, age * 1.42);
    const coating = paint.createRadialGradient(root.x, root.y, radius * .63, root.x, root.y, radius);
    coating.addColorStop(0, 'rgba(49,26,38,.58)');
    coating.addColorStop(.68, 'rgba(85,43,42,.59)');
    coating.addColorStop(1, 'rgba(125,66,45,0)');
    paint.fillStyle = coating;
    paint.fillRect(-1.55, -.85, 2.25, 2.1);
    paint.lineJoin = 'round';
    paint.lineCap = 'round';

    for (const route of routes) {
      const { points, kind } = route;
      if (points[0].distance >= front) continue;
      const style = styles[kind];
      paint.beginPath();
      section(paint, points, 0, front);
      paint.lineWidth = style.width + .006;
      paint.strokeStyle = '#4c2b33';
      paint.stroke();
      paint.lineWidth = style.width;
      paint.strokeStyle = style.color;
      paint.stroke();
      const end = points[points.length - 1];
      if (front >= end.distance) {
        const size = kind === 'fine' ? .006 : .009;
        paint.fillStyle = kind === 'copper' ? '#ffe3a2' : '#fff1cb';
        paint.fillRect(end.x - size / 2, end.y - size / 2, size, size);
      }
    }
    // Each signal splits at the junctions. Two later signals travel across
    // the finished board while the bird holds its pose.
    for (const launch of [0, .81, 1.5]) {
      const head = (age - launch) * 1.20;
      if (head <= 0) continue;
      paint.beginPath();
      for (const { points } of routes) section(paint, points, head - .115, head);
      paint.lineWidth = .017;
      paint.strokeStyle = 'rgba(255,166,70,.40)';
      paint.stroke();
      paint.lineWidth = .008;
      paint.strokeStyle = '#ffe09a';
      paint.stroke();
      paint.beginPath();
      for (const { points } of routes) section(paint, points, head - .033, head);
      paint.lineWidth = .011;
      paint.strokeStyle = '#fff6c9';
      paint.stroke();
    }
    for (const chip of chips) {
      if (front < chip.distance) continue;
      const radius = chip === root ? .023 : .020;
      const sinceArrival = (front - chip.distance) / 1.20;
      const glow = paint.createRadialGradient(chip.x, chip.y, 0, chip.x, chip.y, radius * 3.4);
      glow.addColorStop(0, 'rgba(255,202,118,.72)');
      glow.addColorStop(1, 'rgba(255,184,83,0)');
      paint.fillStyle = glow;
      paint.globalAlpha = .28 + .72 * Math.exp(-3.8 * sinceArrival);
      paint.fillRect(chip.x - radius * 3.4, chip.y - radius * 3.4, radius * 6.8, radius * 6.8);
      paint.globalAlpha = 1;
      drawChip(paint, chip, radius);
    }
    const { headCx, headCy } = bird.model.landmarks;
    paint.globalCompositeOperation = 'destination-out';
    const eye = paint.createRadialGradient(headCx + .026, headCy - .056, .011, headCx + .026, headCy - .056, .029);
    eye.addColorStop(0, '#000'); eye.addColorStop(1, 'transparent');
    paint.fillStyle = eye;
    paint.fillRect(headCx - .012, headCy - .096, .076, .08);
    paint.setTransform(1, 0, 0, 1, 0, 0);
    paint.globalCompositeOperation = 'destination-in';
    paint.drawImage(this.mask, 0, 0);
    paint.globalCompositeOperation = 'source-over';

    ctx.save();
    ctx.globalAlpha = smooth(age / .11) * (1 - smooth((age - 2.56) / .94));
    ctx.drawImage(this.surface, this.x, this.y, this.surface.width / dpr, this.surface.height / dpr);
    ctx.restore();
  }
}
