// Transverse sections through the head, gular region, breast and abdomen.
// Each row gives height, left/right margins and depth toward the camera in
// the same coordinates as the animal's painted plate.
const sections = [
  [-.535,.144,.174,.012], [-.514,.103,.216,.063], [-.480,.075,.248,.103],
  [-.423,.048,.268,.125], [-.366,.031,.265,.119], [-.306,-.006,.267,.122],
  [-.216,-.080,.262,.144], [-.113,-.156,.260,.170], [-.015,-.237,.264,.204],
  [.105,-.315,.258,.232], [.206,-.374,.239,.242], [.290,-.414,.217,.218],
  [.352,-.439,.178,.179], [.390,-.448,.116,.129], [.407,-.410,.048,.083],
  [.426,-.347,-.150,.032], [.436,-.272,-.245,.004],
];
const clamp = (n, a = 0, b = 1) => Math.max(a, Math.min(b, n));
const mix = (a, b, t) => a + (b - a) * t;
function smooth(a, b, x) {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

function transverse(y) {
  let i = 1;
  while (i < sections.length - 1 && sections[i][0] < y) i++;
  const a = sections[i - 1], b = sections[i];
  const prev = sections[Math.max(0, i - 2)], next = sections[Math.min(sections.length - 1, i + 1)];
  const span = b[0] - a[0], t = clamp((y - a[0]) / span);
  const result = [];
  for (let k = 1; k <= 3; k++) {
    const m = (b[k] - prev[k]) * span / (b[0] - prev[0]);
    const n = (next[k] - a[k]) * span / (next[0] - a[0]);
    result.push(a[k] + t * (m + t * (3 * (b[k] - a[k]) - 2 * m - n
      + t * (2 * (a[k] - b[k]) + m + n))));
  }
  return [(result[1] + result[0]) * .5, Math.max(.008, (result[1] - result[0]) * .5), result[2]];
}

function surfaceNormal(u, depthRatio, centerSlope, radiusSlope, depthSlope, out) {
  const front = Math.sqrt(Math.max(.010, 1 - u * u));
  out[0] = depthRatio * u;
  out[1] = -(depthSlope * front * front + depthRatio * u * (centerSlope + u * radiusSlope));
  out[2] = front;
  return out;
}

// An approximately circular pigment mark on the tangent plane projects to
// an ellipse. Its short axis follows the outward normal in screen space.
export function spotProjection(x, y) {
  const [center, radius, depth] = transverse(y);
  const before = transverse(y - .0025), after = transverse(y + .0025);
  const slope = field => (after[field] - before[field]) * 200;
  const u = clamp((x - center) / radius, -.995, .995);
  const [nx, ny, nz] = surfaceNormal(u, depth / radius, slope(0), slope(1), slope(2), []);
  const facing = nz / Math.hypot(nx, ny, nz);
  return {angle: Math.atan2(ny, nx), width: clamp(.16 + .91 * facing, .38, 1)};
}

// Warm upper-left key and cooler reflected light on surfaces facing away.
// The shaft and tips retain the underlying painted pigment.
function irradiance(nx, ny, nz) {
  return Math.max(0, (-.46 * nx - .65 * ny + .61 * nz) / Math.hypot(nx, ny, nz));
}

// Tightly packed contour feathers curve in rows around the breast. The
// short, antialiased relief at each distal lip casts a shadow on the next.
function featherSurface(x, y, head, u, footprint) {
  const spacing = mix(.034, .018, head);
  const along = y - .17 * x + .105 * u * u + .013 * Math.sin(x * 19 + y * 7);
  const row = Math.floor(along / spacing);
  const across = (x + .31 * y + .10 * y * y) / (spacing * .81) + row * .47;
  const col = Math.floor(across);
  const noise = Math.sin(row * 24.71 + col * 31.36) * 177.37;
  const random = noise - Math.floor(noise);
  const cross = across - col - .5;
  const shaft = along / spacing - row;
  const tip = shaft - .70 + cross * cross * (1.2 + random * .35) + (random - .5) * .19;
  const width = Math.max(.035, footprint / spacing);
  const soft = Math.exp(-tip * tip / (.015 + width * width));
  const dark = Math.exp(-Math.pow((tip - .114) / (.112 + width), 2));
  const strand = Math.sin(cross * 42 + shaft * 9 + random * 3) * .007;
  return (soft * .043 - dark * .062) * (.47 + random * .69) + strand * (1 - smooth(.10,.30,width));
}

// Additional raised coverts follow the long axis of the folded wing. Curved
// distal edges, offset rows and fine vane streaks soften its printed outline.
function coverts(t, cross, footprint) {
  const longitudinal = t * 8.3 + .46 * cross * cross;
  const row = Math.floor(longitudinal);
  const along = longitudinal - row;
  const across = cross * (2.55 + t * .8) + row * .51;
  const side = across - Math.floor(across) - .5;
  const lip = along - .76 + side * side * 1.18;
  const aa = Math.max(.060, footprint * 9);
  return .084 * Math.exp(-Math.pow(lip / (.095 + aa), 2))
    - .090 * Math.exp(-Math.pow((lip - .17) / (.095 + aa), 2))
    + .014 * Math.cos(side * 38 + along * 9) * (1 - smooth(.09,.3,aa));
}

// The same species is drawn at several sizes in the lineup, on the branch
// and in flight. Cache its lighting in model space. The vector feather art
// and original feature markings always stay at full display resolution.
const fields = new Map();
const fieldScale = 224;
const fieldLeft = -.735, fieldTop = -.564;
const fieldWidth = 240, fieldHeight = 260;

function buildField(foldedWing) {
  const data = new Float32Array(fieldWidth * fieldHeight * 3);
  const footprint = 1 / fieldScale;
  const normal = [0, 0, 1];
  for (let py = 0; py < fieldHeight; py++) {
    const y = fieldTop + py / fieldScale;
    const adjustedY = y;
    const [center, radius, depth] = transverse(adjustedY);
    const before = transverse(adjustedY - .0025), after = transverse(adjustedY + .0025);
    const dc = (after[0] - before[0]) * 200, dr = (after[1] - before[1]) * 200;
    const dd = (after[2] - before[2]) * 200;
    const head = 1 - smooth(-.335,-.204,y);
    for (let px = 0; px < fieldWidth; px++) {
      const k = (py * fieldWidth + px) * 3;
      const x = fieldLeft + px / fieldScale;
      const rawU = (x - center) / radius;
      const u = clamp(rawU, -.995, .995);
      const bodyMask = (1 - smooth(1.00, 1.18, Math.abs(rawU)))
        * smooth(-.549, -.515, adjustedY) * (1 - smooth(.414, .440, adjustedY));
      if (bodyMask === 0 && (!foldedWing || x > -.022 || x < -.72 || y < -.15 || y > .56)) {
        data[k] = 1;
        continue;
      }
      const depthRatio = depth / radius;
      surfaceNormal(u, depthRatio, dc, dr, dd, normal);
      const bodyLight = irradiance(normal[0], normal[1], normal[2]);
      let light = bodyLight, mask = bodyMask;
      let texture = bodyMask > .05 ? featherSurface(x, y, head, u, footprint) : 0;
      let contact = 0;
      if (foldedWing) {
        // Shoulder-to-primary axis, and the outward normal of the covert bed.
        const dx = x + .127, dy = y + .100;
        const t = (dx * -.606 + dy * .796) / .70;
        const z = dx * .796 + dy * .606;
        if (t > -.12 && t < 1.08) {
          const spread = Math.max(.016, .072 * Math.sqrt(Math.max(0, 1 - ((t - .32) / .67) ** 2)) * (1.16 - t * .69));
          const c = (z + .014 + t * .013) / spread;
          const extent = smooth(-.12,.05,t) * (1 - smooth(.82,1.07,t));
          const wing = (1 - smooth(.77,1.16,Math.abs(c))) * extent;
          if (wing > 0) {
            mask = Math.max(mask, wing);
            const wc = clamp(c, -.99, .99);
            const dome = Math.sqrt(1 - wc * wc);
            const wLight = irradiance(.75 * wc + (t-.30) * -.54,
              .57 * wc + (t-.30) * .77, .69 * dome);
            light = mix(light, wLight, wing);
            texture = mix(texture, coverts(t, c, footprint), wing);
          }
          if (c > .5) contact = .15 * extent * Math.exp(-((c-1.12) ** 2) / .12);
        }
      }


      const shade = 1 - light;
      const key = Math.max(0, light - .68);
      data[k] = mix(1, .56 + .64 * light + texture - contact, mask);
      data[k + 1] = shade * shade * mask;
      data[k + 2] = key * key * mask;
    }
  }
  return data;
}

// Apply the cached coat to the animal's actual raster. All alpha and fine
// pigment markings are preserved, including the edges used for chip masking.
export function applyPlumageRelief(ctx, model, {foldedWing = true} = {}) {
  const species = model.currentSpecies;
  if (species.isSynthBird) return;
  if (!fields.has(foldedWing)) fields.set(foldedWing, buildField(foldedWing));
  const field = fields.get(foldedWing);
  const neckOffset = model.landmarks.headCy + .394;
  const wingReach = species.plumage.morph?.wingReach || 1;
  const {scale, cx, cy} = model.layout;
  const tf = ctx.getTransform();
  const sx = scale * tf.a, sy = scale * tf.d;
  if (sx <= 0 || sy <= 0) return;
  const ox = cx * tf.a + tf.e, oy = cy * tf.d + tf.f;
  const x0 = Math.max(0, Math.ceil(ox + fieldLeft * sx));
  const y0 = Math.max(0, Math.ceil(oy + fieldTop * sy));
  const x1 = Math.min(ctx.canvas.width, Math.floor(ox + (fieldLeft + (fieldWidth - 1) / fieldScale) * sx));
  const y1 = Math.min(ctx.canvas.height, Math.floor(oy + (fieldTop + (fieldHeight - 1) / fieldScale) * sy));
  if (x1 <= x0 || y1 <= y0) return;
  const image = ctx.getImageData(x0, y0, x1 - x0, y1 - y0);
  const pixels = image.data;
  const stride = fieldWidth * 3;
  const dx = fieldScale / sx, dy = fieldScale / sy;
  const u0 = ((x0 + .5 - ox) / sx - fieldLeft) * fieldScale;
  const v0 = ((y0 + .5 - oy) / sy - fieldTop) * fieldScale;
  let k = 0;
  for (let py = 0; py < image.height; py++) {
    const y = (y0 + py + .5 - oy) / sy;
    const v = clamp(v0 + py * dy - neckOffset * fieldScale * (1 - smooth(-.33, -.08, y)), 0, fieldHeight - 1.001);
    const row = Math.floor(v);
    const wingRow = foldedWing && y > -.16;
    const fy = v - row;
    for (let px = 0; px < image.width; px++, k += 4) {
      if (!pixels[k + 3]) continue;
      let u = u0 + px * dx;
      if (wingRow && wingReach !== 1) {
        const x = u / fieldScale + fieldLeft;
        if (x < -.045) u = clamp(u + x * (1 / wingReach - 1) * fieldScale * smooth(.045, .23, -x), 0, fieldWidth - 1.001);
      }
      const col = Math.floor(u);
      const fx = u - col, at = row * stride + col * 3;
      const a = (1 - fx) * (1 - fy), b = fx * (1 - fy), c = (1 - fx) * fy, d = fx * fy;
      const gain = a * field[at] + b * field[at + 3] + c * field[at + stride] + d * field[at + stride + 3];
      if (gain === 1) continue;
      const shade = a * field[at + 1] + b * field[at + 4] + c * field[at + stride + 1] + d * field[at + stride + 4];
      const key = a * field[at + 2] + b * field[at + 5] + c * field[at + stride + 2] + d * field[at + stride + 5];
      const red = pixels[k], green = pixels[k + 1], blue = pixels[k + 2];
      const luminance = .29 * red + .58 * green + .13 * blue;
      const bounce = shade * (.055 * luminance + 2);
      const sheen = key * (34 + .08 * luminance);
      pixels[k] = red * gain + bounce * .49 + sheen * 1.05;
      pixels[k + 1] = green * gain + bounce * .94 + sheen * .96;
      pixels[k + 2] = blue * gain + bounce * 1.75 + sheen * .79;
    }
  }
  ctx.putImageData(image, x0, y0);
}

// Folded remiges are stacked from the furthest primary toward the shoulder.
// Geometry is expressed along the shaft and across its two asymmetric vanes.
function pigment(a, b, proportion) {
  const aa = parseInt(a.slice(1), 16), bb = parseInt(b.slice(1), 16);
  return 'rgb(' + [16, 8, 0].map(shift =>
    Math.round(mix((aa >> shift) & 255, (bb >> shift) & 255, proportion))).join(',') + ')';
}

export function drawLayeredWing(ctx, model) {
  const p = model.currentSpecies.plumage;
  if (p.isCyborg) return;
  const reach = p.morph?.wingReach || 1;
  const {cx, cy, scale} = model.layout;
  ctx.save();
  ctx.translate(cx - .095 * scale, cy - .103 * scale);
  // Local x points along the folded wing. Local y points toward the mantle.
  ctx.transform(-.628 * scale * reach, .778 * scale * reach, -.778 * scale, -.628 * scale, 0, 0);
  function socket() {
    ctx.beginPath();
    ctx.moveTo(-.022,.003);
    ctx.bezierCurveTo(-.019,.059, .076,.090, .161,.097);
    ctx.bezierCurveTo(.307,.105, .402,.060, .535,.020);
    ctx.quadraticCurveTo(.438,-.055, .242,-.075);
    ctx.bezierCurveTo(.118,-.083, -.010,-.054, -.022,.003);
    ctx.closePath();
  }

  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  for (let pass = 3; pass >= 1; pass--) {
    ctx.save();
    ctx.translate(.005 * pass,-.009 * pass);
    socket();
    ctx.fillStyle = 'rgba(40,32,28,.058)';
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  function feather(root, cross, end, tip, width, base, seed, barbs) {
    const dx = end - root, dy = tip - cross, length = Math.hypot(dx,dy);
    ctx.save();
    ctx.translate(root,cross);
    ctx.rotate(Math.atan2(dy,dx));
    const shade = ctx.createLinearGradient(0,-width,0,width);
    shade.addColorStop(0, pigment(base,p.wingEdge,.65));
    shade.addColorStop(.38, pigment(base,'#262b30',.14));
    shade.addColorStop(.53, pigment(base,p.wingEdge,.16));
    shade.addColorStop(.72, pigment(base,p.wingBar,.16));
    shade.addColorStop(1, pigment(base,p.wingBar,.37));
    const bend = (.10 + .12 * Math.sin(seed * 8.71)) * width;
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.moveTo(0,-width*.12);
    ctx.bezierCurveTo(length*.28,-width*.93, length*.83,-width*.70+bend, length,bend);
    ctx.bezierCurveTo(length*.94,width*.41+bend, length*.58,width*.93, length*.30,width*.84);
    ctx.quadraticCurveTo(length*.09,width*.65,0,-width*.12);
    ctx.fill();

    ctx.lineWidth = Math.min(.0026,width*.10);
    ctx.strokeStyle = 'rgba(45,33,26,.27)';
    ctx.beginPath();
    ctx.moveTo(length*.30,-width*.60);
    ctx.quadraticCurveTo(length*.88,-width*.58+bend,length,bend);
    ctx.stroke();
    ctx.lineWidth = .0017;
    ctx.strokeStyle = 'rgba(246,233,202,.51)';
    ctx.beginPath();
    ctx.moveTo(length*.18,0);
    ctx.quadraticCurveTo(length*.62,width*.025,length*.91,bend);
    ctx.stroke();
    ctx.lineWidth = .0012;
    ctx.strokeStyle = 'rgba(247,231,202,.28)';
    ctx.beginPath();
    for (let f=1; f<=barbs; f++) {
      const u=.18+.65*f/(barbs+1);
      const span=Math.sin(Math.PI*u)*width;
      ctx.moveTo(length*u,bend*u);
      ctx.quadraticCurveTo(length*u+span*.75,span*.33+bend*u,
        length*u+span*1.32,span*.66+bend*u);
    }
    ctx.stroke();
    ctx.restore();
  }

  for(let i=7;i>=0;i--) {
    const t=i/7;
    feather(.177+.052*t,-.041+.111*t, .673+.154*t,-.040+.072*t,
      .023 + .004*Math.sin(t*3),p.wingEdge,i,9);
  }
  socket();
  const coat=ctx.createLinearGradient(.02,.07,.35,-.067);
  coat.addColorStop(0,pigment(p.body,p.wingBar,.20));
  coat.addColorStop(.55,p.wing);
  coat.addColorStop(1,pigment(p.wing,p.wingEdge,.72));
  ctx.fillStyle=coat;
  ctx.fill();
  for (let i=7;i>=0;i--) {
    const t=i/7;
    feather(.105+.061*t,-.038+.114*t,.422+.215*t,-.084+.145*t,
      .030 + .005*Math.sin(t*3),p.wing,i+11,8);
  }
  // Shingle the shorter coverts down the leading edge. The ends overlap in
  // arcs and narrow toward the carpal joint instead of ending in a solid band.
  for (let row=2; row>=0; row--) {
    const count=row===0?7:8;
    for (let i=count-1;i>=0;i--) {
      const t=i/(count-1), across=-.048+.127*t;
      const curve=.036*Math.sin(t*Math.PI);
      const root=.006+row*.070+curve+.022*t;
      const length=.105+row*.020+curve*.42 + .008*Math.sin(i*1.74+row);
      feather(root,across*.81,root+length,across + (t-.5)*.014,
        .024-.005*Math.abs(t-.52), row===0?p.body:p.wing, i+row*7, 4);
    }
  }
  // Narrow scapular filaments bridge the shoulder into the adjacent back.
  for (let i=0;i<12;i++) {
    const u=i/11;
    feather(-.009+u*.07,.009+u*.067,.080+u*.085,.002+u*.089,
      .012 + .003*Math.sin(Math.PI*u),p.body,i+35,2);
  }
  ctx.restore();
}
