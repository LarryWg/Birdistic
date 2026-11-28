// A CSS perspective transform turns the rectangular plate into a quadrilateral.
// Zero-size probes share the full-size canvas plane and give its actual viewport
// corners, including ancestor transforms, animation, scroll and browser zoom.
export function createCanvasCoordinateMapper(canvas) {
  const stage = canvas.parentElement;
  const corners = [[0, 0], [100, 0], [100, 100], [0, 100]].map(([x, y]) => {
    const probe = document.createElement('span');
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = 'position:absolute;display:block;width:0;height:0;visibility:hidden;pointer-events:none;';
    probe.style.left = x + '%';
    probe.style.top = y + '%';
    stage.appendChild(probe);
    return probe;
  });

  return (clientX, clientY, width, height) => {
    const [origin, right, opposite, bottom] = corners.map(probe => probe.getBoundingClientRect());
    const rx = right.left - origin.left, ry = right.top - origin.top;
    const bx = bottom.left - origin.left, by = bottom.top - origin.top;
    const ox = opposite.left - origin.left, oy = opposite.top - origin.top;
    const px = clientX - origin.left, py = clientY - origin.top;

    // In local unit coordinates the projected point is
    // ((1+g) u right + (1+h) v bottom) / (1+g u+h v), relative to origin.
    // The opposite corner gives g and h. Both are zero for an affine map.
    const dx = rx - ox, dy = ry - oy;
    const ex = bx - ox, ey = by - oy;
    const sx = ox - rx - bx, sy = oy - ry - by;
    const cornerDet = dx * ey - ex * dy;
    if (Math.abs(cornerDet) < 1e-8) return null;
    const g = (sx * ey - ex * sy) / cornerDet;
    const h = (dx * sy - sx * dy) / cornerDet;

    // Solve the two linear equations for u and v. Leaving them unclamped
    // preserves movement when a captured pointer drags outside the card.
    const ux = rx + g * (rx - px), uy = ry + g * (ry - py);
    const vx = bx + h * (bx - px), vy = by + h * (by - py);
    const det = ux * vy - vx * uy;
    if (Math.abs(det) < 1e-8) return null;
    return {
      x: width * (px * vy - py * vx) / det,
      y: height * (ux * py - uy * px) / det,
    };
  };
}
