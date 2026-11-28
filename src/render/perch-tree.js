// The two central knots remain level with the studio and anatomical foot anchors.
// Each control contains screen-plane x/y, section radius, and depth toward the camera.
const mainBough = [
  [-1.038, .807, .062, .075], [-.972, .828, .076, .045],
  [-.858, .876, .067, -.040], [-.735, .900, .078, -.084],
  [-.631, .854, .082, -.091], [-.534, .804, .069, -.048],
  [-.424, .805, .057, .010], [-.305, .777, .047, .032],
  [-.130, .725, .041, .020], [-.022, .718, .040, .011],
  [.136, .7135, .0375, .011], [.252, .719, .036, -.004],
  [.345, .711, .039, -.031], [.479, .666, .032, -.054],
  [.605, .659, .023, -.048], [.700, .629, .016, -.022],
  [.784, .590, .012, .025], [.879, .588, .008, .057],
  [.954, .557, .0045, .093], [1.001, .560, .0013, .101],
];

const forks = [
  [[-.664,.879,.051,-.09],[-.701,.788,.039,-.13],[-.777,.716,.027,-.17],
    [-.827,.642,.018,-.15],[-.911,.608,.011,-.12],[-.949,.543,.005,-.08],[-1.009,.521,.001,-.06]],
  [[-.828,.645,.011,-.15],[-.836,.588,.007,-.19],[-.805,.528,.002,-.21]],
  [[.304,.72,.028,-.03],[.383,.769,.023,.016],[.407,.852,.018,.042],
    [.479,.917,.016,.083],[.552,.948,.010,.116],[.603,.93,.002,.128]],
  [[.452,.680,.023,-.05],[.496,.607,.018,-.09],[.573,.573,.013,-.10],
    [.630,.516,.008,-.07],[.639,.467,.0032,-.04],[.685,.432,.001,-.01]],
  [[.580,.566,.009,-.10],[.656,.563,.006,-.14],[.719,.520,.0015,-.15]],
];
const TAU = Math.PI * 2;

function seededRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function shadow(ctx, x, y, rx, ry, alpha) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  shade.addColorStop(0, 'rgba(77,49,39,' + alpha + ')');
  shade.addColorStop(.48, 'rgba(101,69,48,' + alpha * .48 + ')');
  shade.addColorStop(1, 'rgba(138,100,72,0)');
  ctx.fillStyle = shade;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

// Interpolate before constructing the local radial basis, so the section turns
// continuously through the fork. Its near-facing vector tilts out of the page.
function tubeSpine(controls) {
  const spine = [];
  for (let i = 0; i + 1 < controls.length; i++) {
    const a = controls[Math.max(0, i - 1)], b = controls[i];
    const c = controls[i + 1], d = controls[Math.min(controls.length - 1, i + 2)];
    const count = Math.max(3, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / .018));
    for (let j = i === 0 ? 0 : 1; j <= count; j++) {
      const t = j / count;
      const [x, y, r, z] = b.map((value, k) => {
        const v = (c[k] - a[k]) / 2, w = (d[k] - b[k]) / 2;
        const delta = c[k] - value;
        return value + t * (v + t * (3 * delta - 2 * v - w + t * (v + w - 2 * delta)));
      });
      spine.push({x,y,r,z});
    }
  }
  let travel = 0;
  for (let i = 0; i < spine.length; i++) {
    const p = spine[i], prev = spine[Math.max(0, i - 1)], next = spine[Math.min(spine.length - 1, i + 1)];
    const dx = next.x - prev.x, dy = next.y - prev.y, dz = next.z - prev.z;
    const screenLen = Math.hypot(dx, dy) || 1, spaceLen = Math.hypot(screenLen, dz);
    travel += Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z);
    p.s = travel;
    p.nx = dy / screenLen;
    p.ny = -dx / screenLen;
    p.bx = -dx / screenLen * dz / spaceLen;
    p.by = -dy / screenLen * dz / spaceLen;
    p.bz = screenLen / spaceLen;
  }
  return spine;
}

function vertex(p, u) {
  const front = Math.sqrt(Math.max(0, 1 - u * u));
  return [p.x + p.r * (p.nx * u + p.bx * front), p.y + p.r * (p.ny * u + p.by * front)];
}

function edge(ctx, p, u, move = false) {
  const [x, y] = vertex(p, u);
  if (move) ctx.moveTo(x, y);
  else ctx.lineTo(x, y);
}

function surfaceColor(p, u, seed) {
  const front = Math.sqrt(Math.max(0, 1 - u * u));
  const nx = p.nx * u + p.bx * front, ny = p.ny * u + p.by * front;
  const nz = p.bz * front;
  const diffuse = Math.max(0, -.44 * nx - .76 * ny + .48 * nz);
  const spec = Math.pow(Math.max(0, -.25 * nx - .44 * ny + .86 * nz), 13);
  const growth = Math.sin(p.s * 9.1 + seed) * 3.5 + Math.sin(p.s * 29 + seed) * 1.4;
  const curl = Math.cos(16 * Math.asin(u) + 4 * p.s + .9 * Math.sin(6 * p.s + seed));
  const light = Math.min(1, diffuse) ** .85;
  const red = 63 + 110 * light + 22 * spec + growth + curl * 2.4;
  const green = 54 + 68 * light + 22 * spec + growth * .75 + curl * 1.8;
  const blue = 57 + 33 * light + 16 * spec + growth * .4 + curl;
  return 'rgb(' + [red,green,blue].map(Math.round).join(',') + ')';
}

// An irregular grain line rises and falls over the cylindrical face. Long
// fibers bend apart near a knot, while tiny interruptions break up the bark.
function grainAcross(p, across, phase, total) {
  const s = p.s / total;
  const knot = Math.exp(-(((s - .255) / .046) ** 2));
  const split = .20 * across / (Math.abs(across) + .15) * knot;
  return Math.max(-.99, Math.min(.99, across + split +
    .091 * Math.sin(6.7 * p.s + phase) + .033 * Math.sin(15 * p.s - phase)));
}

function markGrain(ctx, spine, rng, heavy) {
  const last = spine.length - 1, total = spine[last].s;
  for (let line = 0; line < (heavy ? 18 : 9); line++) {
    const lane = -1 + 2 * (line + rng()) / (heavy ? 18 : 9);
    const phase = rng() * TAU;
    let start = Math.floor(rng() * 5);
    while (start < last - 1) {
      const end = Math.min(last, start + 2 + Math.floor(rng() * (heavy ? 15 : 9)));
      const girth = spine[(start + end) >> 1].r;
      if (girth < .008) break;
      const groove = rng() < .64, strength = groove ? rng() * .22 + .16 : rng() * .28 + .08;
      ctx.strokeStyle = groove ? 'rgba(60,34,37,' + strength + ')' : 'rgba(240,189,137,' + strength + ')';
      ctx.lineWidth = Math.min(.0053, girth * (.025 + rng() * .055));
      ctx.beginPath();
      for (let j = start; j <= end; j++) {
        edge(ctx, spine[j], grainAcross(spine[j],lane,phase,total), j === start);
      }
      ctx.stroke();
      start = end + 1 + Math.floor(rng() * 5);
    }
  }
  if (!heavy) return;
  // Dry lenticels lie across the fibers. Their brighter lower lip casts a
  // minute shadow when the bark curls outward.
  for (let i = 3; i < last - 2; i += 2) {
    const p = spine[i];
    if (p.r < .019 || rng() < .39) continue;
    const u = rng() * 1.6 - .8, [x,y] = vertex(p, u);
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(Math.atan2(p.nx,-p.ny) + (rng() - .5) * .3);
    const w = p.r * (.07 + rng() * .15), h = w * .44;
    ctx.beginPath();
    ctx.moveTo(-w, -h * .22);
    ctx.bezierCurveTo(-w * .6,-h,w * .4,-h,w,0);
    ctx.quadraticCurveTo(0,h * .68,-w,-h * .22);
    ctx.fillStyle = 'rgba(55,39,43,.50)';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-w,0);
    ctx.quadraticCurveTo(-w * .1,h * 1.1,w,.0005);
    ctx.strokeStyle = 'rgba(225,169,124,.48)';
    ctx.lineWidth = .0018;
    ctx.stroke();
    ctx.restore();
  }
}

function knot(ctx, p, rad) {
  const [x,y] = vertex(p, -.14);
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(Math.atan2(p.nx,-p.ny) - .05);
  ctx.scale(rad,rad);
  for (let i = 4; i > 0; i--) {
    const k = i / 4;
    ctx.beginPath();
    ctx.moveTo(-1.4*k,.03);
    ctx.bezierCurveTo(-.65*k,-.43*k,.42*k,-.66*k,1.65*k,-.1);
    ctx.bezierCurveTo(.61*k,.39*k,-.30*k,.57*k,-1.4*k,.03);
    ctx.fillStyle = ['#573d3b','#7b4c39','#925d40','#9d704f'][i-1];
    ctx.fill();
    ctx.strokeStyle = i === 4 ? 'rgba(217,155,101,.75)' : 'rgba(80,52,43,.70)';
    ctx.lineWidth = .065;
    ctx.stroke();
  }
  ctx.restore();
}

function barkFlake(ctx, spine, start, count, lane, spread) {
  const end = Math.min(spine.length - 1, start + count);
  const ridge = (i, upper) => {
    const t = (i - start) / (end - start);
    const width = Math.sin(t * Math.PI) * spread;
    const meander = .055 * Math.sin(t * 5) - .030 * Math.cos(16 * t);
    return lane + meander + width * (upper ? 1 + .18 * Math.sin(31 * t) : -.48);
  };
  ctx.beginPath();
  for (let i = start; i <= end; i++) edge(ctx,spine[i],ridge(i,true),i === start);
  for (let i = end; i >= start; i--) edge(ctx,spine[i],ridge(i,false));
  ctx.closePath();
  ctx.fillStyle = 'rgba(193,143,100,.39)';
  ctx.fill();
  ctx.beginPath();
  for (let i = start + 1; i < end; i++) edge(ctx,spine[i],ridge(i,false),i === start + 1);
  ctx.lineWidth = .0025;
  ctx.strokeStyle = 'rgba(76,46,40,.63)';
  ctx.stroke();
  ctx.beginPath();
  for (let i = start; i <= end; i++) edge(ctx,spine[i],ridge(i,true),i === start);
  ctx.strokeStyle = 'rgba(238,191,141,.53)';
  ctx.lineWidth = .0020;
  ctx.stroke();
}

function paintTube(ctx, points, rng, heavy = false) {
  const spine = tubeSpine(points), last = spine.length - 1, seed = rng() * TAU;
  ctx.save();
  ctx.beginPath();
  spine.forEach((p,i) => edge(ctx,p,1,i === 0));
  for (let i = last; i >= 0; i--) edge(ctx,spine[i],-1);
  ctx.closePath();
  ctx.fillStyle = '#60473f';
  ctx.fill();
  ctx.clip();
  // Per-section illumination includes the camera-facing normal. A small
  // overlap between adjacent strips closes antialias seams in the taper.
  for (let i = 1; i <= last; i++) {
    const a = spine[i-1], b = spine[i];
    const top = vertex(a,1), bottom = vertex(a,-1);
    const shade = ctx.createLinearGradient(...bottom,...top);
    for (let j = 0; j <= 10; j++) shade.addColorStop(j/10, surfaceColor(a,j/5-1,seed));
    ctx.beginPath();
    edge(ctx,a,1,true); edge(ctx,b,1); edge(ctx,b,-1); edge(ctx,a,-1);
    ctx.closePath();
    ctx.fillStyle = ctx.strokeStyle = shade;
    ctx.lineWidth = .0026;
    ctx.fill();
    ctx.stroke();
  }
  ctx.lineCap = 'round';
  markGrain(ctx,spine,rng,heavy);
  if (heavy) {
    barkFlake(ctx,spine,Math.floor(last * .067),9,.37,.21);
    barkFlake(ctx,spine,Math.floor(last * .34),7,.01,.23);
    barkFlake(ctx,spine,Math.floor(last * .67),8,-.38,.17);
    knot(ctx,spine[Math.floor(last * .255)],.026);
  }
  ctx.restore();
  return spine;
}

function exposedEnd(ctx, p) {
  // A short, oblique break exposes the lighter sapwood inside the bark.
  ctx.save();
  ctx.translate(p.x,p.y);
  ctx.rotate(Math.atan2(p.nx,-p.ny) - .11);
  ctx.scale(p.r * .50,p.r);
  const perimeter = new Path2D();
  for (let i = 0; i < 48; i++) {
    const a = i / 48 * TAU;
    const r = 1 + .024 * Math.sin(5*a) + .019 * Math.cos(9*a+.4);
    const x = r * Math.cos(a), y = r * Math.sin(a);
    if (!i) perimeter.moveTo(x,y);
    else perimeter.lineTo(x,y);
  }
  perimeter.closePath();
  ctx.fillStyle = '#5b403d';
  ctx.fill(perimeter);
  ctx.clip(perimeter);
  ctx.scale(.90,.925);
  const wood = ctx.createLinearGradient(-.6,-1,.6,1);
  wood.addColorStop(0,'#e0b68b'); wood.addColorStop(.48,'#c69165'); wood.addColorStop(1,'#93664d');
  ctx.fillStyle = wood;
  ctx.fill(perimeter);
  for (let ring = 1; ring <= 6; ring++) {
    const r = .14 * ring;
    ctx.beginPath();
    for (let i = 0; i <= 36; i++) {
      const a = i / 36 * TAU;
      const radius = r * (1 + .055 * Math.sin(3*a+.7) + .022 * Math.cos(6*a+ring));
      const x = -.11 + radius * Math.cos(a), y = .12 + radius * Math.sin(a) * .95;
      if (!i) ctx.moveTo(x,y); else ctx.lineTo(x,y);
    }
    ctx.strokeStyle = ring % 2 ? 'rgba(109,64,47,.72)' : 'rgba(130,79,53,.55)';
    ctx.lineWidth = .029;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(-.78,-.78); ctx.lineTo(-.54,-.4); ctx.lineTo(-.60,-.26); ctx.lineTo(-.27,-.03);
  ctx.moveTo(.47,.97); ctx.lineTo(.50,.68); ctx.lineTo(.32,.47);
  ctx.lineWidth = .045; ctx.strokeStyle = '#79523f'; ctx.stroke();
  ctx.restore();
}

const leafTones = {
  wattle: ['#647c63','#99a77d','#c2c399'],
  mallow: ['#627665','#8d9c73','#bdc095'],
  treefern: ['#556e60','#84987b','#bbc6a1'],
  default: ['#596e62','#869970','#c1c798'],
};

function leaf(ctx, x, y, angle, length, width, tones, turn = 1) {
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(angle);
  ctx.scale(length,width);
  // The central ridge climbs above the tip. Two continuous color planes
  // taper into one curled point, so the blades read at small scene sizes.
  ctx.beginPath();
  ctx.moveTo(0,0);
  ctx.bezierCurveTo(.24,-.90,.59,-1.04,1,-.12*turn);
  ctx.bezierCurveTo(.78,.57,.45,.81,0,0);
  ctx.closePath();
  const body = ctx.createLinearGradient(.25,-.75,.64,.75);
  body.addColorStop(0,tones[2]); body.addColorStop(.52,tones[1]); body.addColorStop(1,tones[0]);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.beginPath();
  ctx.moveTo(0,0);
  ctx.bezierCurveTo(.33,.18*turn,.68,-.22*turn,1,-.12*turn);
  ctx.lineTo(1,1); ctx.lineTo(0,1); ctx.closePath();
  ctx.fillStyle = 'rgba(54,80,69,.26)'; ctx.fill();
  ctx.strokeStyle = 'rgba(63,85,66,.30)';
  ctx.lineWidth = .010;
  for (const n of [.22,.42,.59,.73]) {
    ctx.beginPath(); ctx.moveTo(n,0); ctx.quadraticCurveTo(n+.12,.26,n+.22,.43);
    ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(.02,0); ctx.bezierCurveTo(.35,.18*turn,.70,-.22*turn,.96,-.115*turn);
  ctx.strokeStyle = 'rgba(215,215,168,.96)'; ctx.lineWidth = .017; ctx.stroke();
  ctx.restore();
  ctx.restore();
}

export function drawPerchTree(ctx, renderer, layer = 'all') {
  const model = renderer.model, origin = model.toScreen(0,0);
  ctx.save();
  ctx.translate(origin.x,origin.y);
  ctx.scale(model.layout.scale,model.layout.scale);

  if (layer !== 'front') {
    shadow(ctx,.075,.970,1.03,.089,.17);
    shadow(ctx,.526,.959,.17,.018,.24);
    forks.forEach((limb,i) => paintTube(ctx,limb,seededRandom(1806 + 997*i)));

    const type = model.currentSpecies.plumage.botanicalType;
    const tones = leafTones[type] || leafTones.default;
    const bladeWidth = type === 'wattle' ? .023 : type === 'mallow' ? .043 : .034;
    leaf(ctx,-.949,.542,-2.31,.118,bladeWidth*.80,tones,-1);
    leaf(ctx,-.815,.547,-1.21,.074,bladeWidth*.53,tones);
    leaf(ctx,.637,.469,-1.64,.172,bladeWidth*.98,tones);
    leaf(ctx,.676,.438,-.23,.150,bladeWidth,tones,-1);
    leaf(ctx,.702,.530,.21,.093,bladeWidth*.58,tones);
  }
  // The fork roots terminate inside the solid front bough. The rear image
  // can move slightly with the camera without separating their junctions.
  if (layer !== 'rear') {
    shadow(ctx,-.67,.972,.39,.032,.34);
    const main = paintTube(ctx,mainBough,seededRandom(2206),true);
    exposedEnd(ctx,main[0]);
  }
  ctx.restore();
}
