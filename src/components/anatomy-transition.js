// Keep the same bird in place on screen as the Studio camera moves into the
// cutaway. The canvas and its pointer-mapping probes travel on the same plane.
export class AnatomyTransition {
  constructor(dialog, host, cover) {
    this.dialog = dialog;
    this.host = host;
    this.cover = cover;
    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.reduced.addEventListener('change', () => this.finish());
    dialog.addEventListener('close', () => {
      this.animation?.cancel();
      this.animation = null;
      this.closing = false;
    });
  }

  move(open, studio, anatomy) {
    if (!open && this.closing) return;
    this.closing = !open;
    if (this.reduced.matches || !this.host.animate || !studio.scale || !anatomy.scale) {
      this.finish();
      return;
    }
    if (!open && this.animation) {
      this.animation.reverse();
      return;
    }
    const source = this.cover.getBoundingClientRect();
    const destination = this.host.getBoundingClientRect();
    const screenScale = source.width / this.cover.clientWidth;
    const zoom = studio.scale * screenScale / anatomy.scale;
    const x = source.left - destination.left + studio.cx * screenScale - anatomy.cx * zoom;
    const y = source.top - destination.top + studio.cy * screenScale - anatomy.cy * zoom;
    this.animation = this.host.animate([
      { transform: `translate(${x}px, ${y}px) scale(${zoom})` },
      { transform: 'none' }
    ], { duration: 620, easing: 'cubic-bezier(.33,0,.2,1)', fill: 'both' });
    if (!open) {
      this.animation.currentTime = 620;
      this.animation.reverse();
    }
    this.animation.onfinish = () => this.finish();
  }

  get reveal() {
    if (!this.animation) return 1;
    const t = Math.max(0, Math.min(1, ((this.animation.currentTime ?? 0) - 60) / 480));
    return t * t * (3 - 2 * t);
  }

  finish() {
    this.animation?.cancel();
    this.animation = null;
    if (this.closing && this.dialog.open) this.dialog.close();
    this.closing = false;
  }
}
