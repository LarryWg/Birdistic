import { mountLanding } from './interaction/landing.js'
import { SyrinxAudioEngine } from './audio/audio-engine.js';
import { SyrinxAnatomyModel } from './physics/anatomy-model.js';
import { SyrinxAnatomicalRenderer } from './render/anatomical-renderer.js';
import { FloatingLabelsRenderer } from './render/floating-labels.js';
import { BioacousticKymograph } from './render/kymograph.js';
import { AnatomyTransition } from './components/anatomy-transition.js';
import { StudioBird, studioCamera } from './render/studio-bird.js';
import { NeuralImplant } from './render/neural-implant.js';
import { TactileController } from './interaction/tactile-controller.js';
import { StudioControls } from './interaction/studio-controls.js';
import { SelectionFlight } from './interaction/selection-flight.js';
import { mountTiltedCards } from './components/tilted-card.js';
import { SynthBirdEngine } from './synth/synthbird-engine.js';
import { SongPlayer } from './interaction/song-player.js';

class BirdsongStudio {
  constructor() {
    this.canvas = document.getElementById('studio-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.cover = document.getElementById('studio-cover');
    this.anatomyDialog = document.getElementById('anatomy-dialog');
    this.stage = document.getElementById('instrument-stage');
    this.plate = document.getElementById('syrinx-canvas');
    this.plateCtx = this.plate.getContext('2d');

    this.audio = new SyrinxAudioEngine();
    this.model = new SyrinxAnatomyModel();
    this.synth = new SynthBirdEngine(this.model, this.audio);
    this.model.synthEngine = this.synth;
    this.synth.mountUI(this.stage);
    this.song = new SongPlayer(this.model, this.audio);
    this.bird = new StudioBird(this.model);
    this.implant = new NeuralImplant(this.cover);
    this.anatomy = new SyrinxAnatomicalRenderer(this.model);
    this.labels = new FloatingLabelsRenderer(this.model);
    this.kymograph = new BioacousticKymograph();
    new TactileController(this.plate, this.model, this.audio, this.labels);
    this.flight = new SelectionFlight(this.cover, this.bird, () => this.implant.start(this.model.currentSpecies));
    const flyFromPortrait = portrait => {
      this.implant.finish(false);
      this.flight.start(portrait);
    };
    this.transition = new AnatomyTransition(this.anatomyDialog, this.stage.parentElement, this.cover);
    const moveAnatomy = open => {
      if (!open && this.model.currentSpecies.isSynthBird) {
        this.anatomyDialog.close();
        return;
      }
      const source = studioCamera(this.cover.clientWidth, this.cover.clientHeight, this.model.currentSpecies);
      this.transition.move(open, source, this.model.layout);
    };
    this.controls = new StudioControls(this.model, this.song, this.synth, () => this.resize(), flyFromPortrait, this.audio, moveAnatomy);
    this.birdButton = document.getElementById('activate-bird');
    this.birdButton.addEventListener('click', () => {
      this.flight.cancel();
      this.implant.start(this.model.currentSpecies);
    });
    mountTiltedCards(document, (x, y) => this.bird.depth.setView(x, y));

    const observe = new ResizeObserver(() => this.resize());
    observe.observe(this.cover);
    observe.observe(this.stage);
    window.addEventListener('resize', () => this.resize());
    this.resize();
    this.lastTimestamp = performance.now();
    this.frame = this.frame.bind(this);
    requestAnimationFrame(this.frame);
  }

  resize() {
    this.hitAreaSpecies = null;
    const detailed = this.anatomyDialog.open;
    const canvas = detailed ? this.plate : this.canvas;
    const editingSynth = detailed && this.model.currentSpecies.isSynthBird === true;
    const splitSynth = editingSynth && window.innerWidth >= 1000 && window.innerWidth > window.innerHeight * 1.05;
    this.stage.classList.toggle('synth-split', splitSynth);
    this.stage.classList.toggle('synth-stacked', editingSynth && !splitSynth);
    this.width = canvas.clientWidth;
    this.height = canvas.clientHeight;
    if (!this.width || !this.height) return;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelsW = Math.round(this.width * this.dpr);
    const pixelsH = Math.round(this.height * this.dpr);
    if (canvas.width !== pixelsW || canvas.height !== pixelsH) {
      this.flight.cancel();
      canvas.width = pixelsW;
      canvas.height = pixelsH;
    }
    this.model.setViewport(this.width, this.height, { splitSynth });
    if (!detailed) return;
    const layout = this.model.layout;
    const u = layout.uiScale || 1;
    this.stage.style.setProperty('--u', u.toFixed(4));
    if (layout.isPortrait) {
      this.stage.style.setProperty('--safe-side', layout.safeSide + 'px');
      this.stage.style.setProperty('--synth-bottom', Math.round(this.height - layout.kymoY + 6 * u) + 'px');
      this.stage.style.setProperty('--synth-top-clear', Math.round(layout.safeTop + 8 * u) + 'px');
    }
  }

  frame(timestamp) {
    const dt = Math.min(0.05, Math.max(0.001, (timestamp - this.lastTimestamp) / 1000));
    this.lastTimestamp = timestamp;
    if (document.body.classList.contains('is-home')) {
      this.flight.cancel();
      requestAnimationFrame(this.frame)
      return
    }
    this.model.step(dt, this.audio.telemetry, this.song.sample());
    this.audio.updateParams(this.model.getAudioParams());
    this.controls.refresh();

    const detailed = this.anatomyDialog.open;
    const ctx = detailed ? this.plateCtx : this.ctx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (detailed) {
      this.flight.cancel();
      this.implant.finish(false);
      const reveal = this.transition.reveal;
      this.anatomy.render(ctx, dt, this.audio.telemetry, reveal);
      ctx.globalAlpha = reveal * reveal;
      this.labels.render(ctx, dt, this.audio.telemetry);
      this.kymograph.render(ctx, this.width, this.height, this.model, this.audio, dt);
    } else {
      if (this.flight.active && document.querySelector('dialog[open]')) this.flight.cancel();
      this.bird.render(ctx, this.width, this.height, this.audio.telemetry, { hideBird: this.flight.active });
      if (this.flight.active) {
        this.flight.draw(timestamp, this.width, this.height);
        // Handoff on the same paint so the perch is never empty at touchdown.
        if (!this.flight.active) this.bird.render(ctx, this.width, this.height, this.audio.telemetry);
      }
      if (this.hitAreaSpecies !== this.model.currentSpecies) {
        const box = this.bird.getHitArea();
        if (box) {
          for (const edge of ['left', 'top', 'width', 'height']) {
            this.birdButton.style[edge] = 100 * box[edge] + '%';
          }
          this.hitAreaSpecies = this.model.currentSpecies;
        }
      }
      this.implant.render(ctx, this.width, this.height, this.bird, timestamp);
    }
    ctx.restore();
    requestAnimationFrame(this.frame);
  }
}

window.addEventListener('DOMContentLoaded', () => mountLanding(() => new BirdsongStudio()))
