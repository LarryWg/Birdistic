// The import only retains notes. Build the overview from their actual timing,
// pitch and velocity and keep the gaps between phrases empty.
export class MelodyWaveform {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.track = canvas.parentElement;
    this.fraction = 0;
    this.resizeObserver = new ResizeObserver(() => this.rebuild());
    this.resizeObserver.observe(canvas);
  }

  setSong(song) {
    this.song = song;
    this.fraction = 0;
    this.rebuild();
  }

  rebuild() {
    const { canvas, song } = this;
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!song || !width || !height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.width = width;
    this.height = height;

    const count = Math.max(1, Math.floor(width / 4));
    const spacing = width / count;
    const span = song.duration / count;
    const heights = new Float32Array(count);
    let low = Infinity, high = -Infinity;
    for (const { midi } of song.notes) {
      low = Math.min(low, midi);
      high = Math.max(high, midi);
    }

    for (const note of song.notes) {
      const end = note.start + note.duration;
      const first = Math.max(0, Math.floor(note.start / span));
      const last = Math.min(count - 1, Math.ceil(end / span) - 1);
      const pitch = (note.midi - low) / Math.max(8, high - low);
      const velocity = Math.sqrt(note.velocity ?? 0.8);
      const peak = (0.48 + 0.52 * pitch) * velocity;
      for (let i = first; i <= last; i++) {
        const startInBin = Math.max(note.start, i * span);
        const endInBin = Math.min(end, (i + 1) * span);
        const phase = ((startInBin + endInBin) * 0.5 - note.start) / note.duration;
        const articulation = 0.4 + 0.6 * Math.sin(Math.PI * phase);
        const coverage = Math.sqrt(Math.max(0, (endInBin - startInBin) / span));
        heights[i] = Math.max(heights[i], peak * articulation * coverage);
      }
    }

    this.bars = new Path2D();
    this.ctx.lineWidth = Math.min(2.5, spacing * 0.61);
    this.ctx.lineCap = 'round';
    const mid = height / 2;
    heights.forEach((amplitude, i) => {
      if (!amplitude) return;
      const half = amplitude * Math.max(1, mid - 2);
      const x = (i + 0.5) * spacing;
      this.bars.moveTo(x, mid - half);
      this.bars.lineTo(x, mid + half);
    });
    this.draw();
  }

  setProgress(fraction) {
    this.fraction = Math.max(0, Math.min(1, fraction));
    this.track.style.setProperty('--progress', (this.fraction * 100).toFixed(3) + '%');
    const column = Math.round(this.fraction * this.canvas.width);
    if (column !== this.lastColumn && this.bars) this.draw();
  }

  draw() {
    const { ctx, width, height } = this;
    this.lastColumn = Math.round(this.fraction * this.canvas.width);
    ctx.clearRect(0, 0, width, height);
    ctx.strokeStyle = '#ac815d';
    ctx.stroke(this.bars);
    if (!this.fraction) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, width * this.fraction, height);
    ctx.clip();
    ctx.strokeStyle = '#682f36';
    ctx.stroke(this.bars);
    ctx.restore();
  }
}
