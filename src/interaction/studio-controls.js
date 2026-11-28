import { SPECIES_PRESETS } from '../driver/birdsong-presets.js';
import { drawVoicePortrait } from '../render/studio-bird.js';

export class StudioControls {
  constructor(model, song, synth, resize, flyFromPortrait, audio, moveAnatomy) {
    this.model = model;
    this.song = song;
    this.synth = synth;
    this.flyFromPortrait = flyFromPortrait;
    this.cover = document.getElementById('studio-cover');
    this.name = document.getElementById('stage-name');
    this.latin = document.getElementById('stage-latin');
    this.anatomySpecies = document.getElementById('anatomy-species');
    this.status = document.getElementById('stage-status');
    this.anatomy = document.getElementById('anatomy-dialog');
    this.lineup = document.getElementById('voice-lineup');
    this.naturalVoice = 0;
    this.buttons = Array.from(document.querySelectorAll('#voice-lineup [data-voice]'));
    this.buttons.forEach(button => {
      const index = Number(button.dataset.voice);
      drawVoicePortrait(button.querySelector('canvas'), SPECIES_PRESETS[index]);
      button.addEventListener('click', () => this.selectVoice(index));
      button.addEventListener('keydown', event => {
        if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        event.preventDefault();
        this.cycleVoice(event.key === 'ArrowRight' ? 1 : -1);
        this.buttons[this.model.activeSpeciesIndex].focus({ preventScroll: true });
      });
    });
    document.getElementById('voice-prev').addEventListener('click', () => this.cycleVoice(-1));
    document.getElementById('voice-next').addEventListener('click', () => this.cycleVoice(1));

    this.anatomyButtons = Array.from(document.querySelectorAll('#anatomy-lineup [data-anatomy-voice]'));
    this.callButton = document.getElementById('anatomy-play');
    const anatomyVoices = document.getElementById('anatomy-voices');
    const customDock = document.getElementById('custom-bird-dock');
    const back = document.getElementById('custom-birds-back');
    const synthButton = this.anatomyButtons.find(button =>
      SPECIES_PRESETS[Number(button.dataset.anatomyVoice)].isSynthBird);
    const showCustomBirds = show => {
      anatomyVoices.hidden = show;
      customDock.hidden = !show;
    };
    back.addEventListener('click', () => {
      showCustomBirds(false);
      synthButton.focus({ preventScroll: true });
    });
    const choose = index => {
      audio.unlock();
      const isSynth = SPECIES_PRESETS[index].isSynthBird;
      if (model.activeSpeciesIndex !== index) {
        model.selectSpecies(index);
        resize();
      } else if (!isSynth) model.toggleDriver();
      showCustomBirds(isSynth);
      if (isSynth) back.focus({ preventScroll: true });
      this.refresh();
    };
    const cycle = (direction, focus) => {
      const count = this.anatomyButtons.length;
      const index = (model.activeSpeciesIndex + direction + count) % count;
      choose(index);
      if (focus && !SPECIES_PRESETS[index].isSynthBird) this.anatomyButtons[index].focus({ preventScroll: true });
    };
    this.anatomyButtons.forEach((button, index) => {
      button.addEventListener('click', () => choose(index));
      button.addEventListener('keydown', event => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        cycle(event.key === 'ArrowLeft' ? -1 : 1, true);
      });
    });
    document.getElementById('anatomy-prev').addEventListener('click', () => cycle(-1, false));
    document.getElementById('anatomy-next').addEventListener('click', () => cycle(1, false));
    this.callButton.addEventListener('click', () => {
      audio.unlock();
      model.toggleDriver();
      this.refresh();
    });

    for (const id of ['guide', 'help', 'anatomy']) {
      const dialog = document.getElementById(id + '-dialog');
      const show = () => {
        dialog.showModal();
        if (dialog === this.anatomy) {
          if (!this.anatomyPortraitsReady) {
            this.anatomyButtons.forEach((button, index) => {
              const canvas = button.querySelector('canvas');
              const source = this.buttons[index]?.querySelector('canvas');
              if (source) {
                canvas.width = source.width;
                canvas.height = source.height;
                canvas.getContext('2d').drawImage(source, 0, 0);
              } else {
                drawVoicePortrait(canvas, SPECIES_PRESETS[index]);
              }
            });
            this.anatomyPortraitsReady = true;
          }
          resize();
          this.refresh();
          moveAnatomy(true);
        }
      };
      document.getElementById('open-' + id).addEventListener('click', show);
      const close = () => dialog === this.anatomy ? moveAnatomy(false) : dialog.close();
      if (dialog === this.anatomy) dialog.addEventListener('cancel', event => {
        event.preventDefault();
        close();
      });
      dialog.querySelectorAll('[data-close-dialog]').forEach(button => {
        button.addEventListener('click', close);
      });
      dialog.addEventListener('click', event => {
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right ||
            event.clientY < rect.top || event.clientY > rect.bottom) close();
      });
    }

    this.anatomy.addEventListener('close', () => {
      showCustomBirds(false);
      this.model.activeGrabs.clear();
      this.model.clearAllLoops();
      this.model.hoveredPart = null;
      this.synth.panicReleaseAll();
      this.model.driverPlaying = false;
      if (this.model.currentSpecies.isSynthBird) this.selectVoice(this.naturalVoice, false);
      resize();
      this.refresh();
    });
    this.refresh();
  }

  selectVoice(index, animate = true) {
    if (index !== this.model.activeSpeciesIndex) this.model.selectSpecies(index, false);
    this.refresh();
    if (this.lineup.scrollWidth > this.lineup.clientWidth) {
      this.buttons[index].scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    }
    if (animate) this.flyFromPortrait(this.buttons[index].querySelector('canvas'));
  }

  cycleVoice(direction) {
    const count = this.buttons.length;
    this.selectVoice((this.naturalVoice + direction + count) % count);
  }

  refresh() {
    const species = this.model.currentSpecies;
    if (this.anatomy.open && this.anatomyVoice !== species) {
      this.anatomyVoice = species;
      this.anatomyButtons.forEach((button, index) => {
        button.setAttribute('aria-pressed', String(index === this.model.activeSpeciesIndex));
      });
      const selected = this.anatomyButtons[this.model.activeSpeciesIndex];
      if (selected.parentElement.scrollWidth > selected.parentElement.clientWidth) {
        selected.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
      this.anatomySpecies.textContent = species.commonName;
      document.getElementById('anatomy-latin').textContent = species.isSynthBird ? '' : species.scientificName;
    }
    if (this.anatomy.open) {
      const playing = this.model.driverPlaying;
      const sound = species.isSynthBird ? 'sequence' : 'call';
      const label = (playing ? 'Pause ' : 'Play ') + sound;
      if (this.callButton.textContent !== label || this.callButton.getAttribute('aria-pressed') !== String(playing)) {
        this.callButton.textContent = label;
        this.callButton.setAttribute('aria-pressed', String(playing));
      }
    }
    if (!species.isSynthBird && this.species !== species) {
      this.species = species;
      this.naturalVoice = this.model.activeSpeciesIndex;
      this.name.textContent = species.commonName;
      this.latin.textContent = species.scientificName;
      this.buttons.forEach(button => {
        const selected = Number(button.dataset.voice) === this.naturalVoice;
        button.classList.toggle('is-selected', selected);
        button.setAttribute('aria-pressed', String(selected));
      });
    }
    const singing = this.song.playing || this.model.driverPlaying;
    if (singing !== this.singing) {
      this.singing = singing;
      this.cover.dataset.playing = String(singing);
      this.status.textContent = singing ? 'On air' : 'Standby';
    }
  }
}
