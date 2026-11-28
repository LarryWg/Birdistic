import { createSongVoice } from '../audio/song-voice.js';
import { parseMidiSong } from '../driver/midi-song.js';
import { transcribeSong } from '../driver/song-transcription.js';
import { MelodyWaveform } from '../render/melody-waveform.js';

const formatTime = seconds => {
  const whole = Math.floor(seconds);
  return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
};

function odeToJoy() {
  const beats = [
    [64, 1], [64, 1], [65, 1], [67, 1], [67, 1], [65, 1], [64, 1], [62, 1],
    [60, 1], [60, 1], [62, 1], [64, 1], [64, 1.5], [62, 0.5], [62, 2],
    [64, 1], [64, 1], [65, 1], [67, 1], [67, 1], [65, 1], [64, 1], [62, 1],
    [60, 1], [60, 1], [62, 1], [64, 1], [62, 1.5], [60, 0.5], [60, 2],
  ];
  let duration = 0;
  const notes = beats.map(([midi, length]) => {
    const start = duration;
    duration += length * 0.37;
    return { midi, start, duration: length * 0.37 - 0.042, velocity: 0.8 };
  });
  return { notes, duration };
}

export class SongPlayer {
  constructor(model, audio) {
    this.model = model;
    this.audio = audio;
    this.duration = 0;
    this.position = 0;
    this.playing = false;
    this.playRequest = 0;
    this.voice = null;
    this.importJob = null;
    const element = name => document.getElementById('song-' + name);
    this.panel = element('panel');
    this.transport = element('transport');
    this.playButton = element('play');
    this.quickPlay = document.getElementById('quick-play');
    this.quickTrack = document.getElementById('quick-track');
    this.togglePanel = document.getElementById('toggle-song-panel');
    this.workspace = document.getElementById('studio');
    this.cover = document.getElementById('studio-cover');
    this.status = element('status');
    this.seek = element('seek');
    this.title = element('title');
    this.source = element('source');
    this.waveform = new MelodyWaveform(element('waveform'));
    this.elapsed = element('elapsed');
    this.endTime = element('duration');

    const fileInput = element('file');
    this.togglePanel.addEventListener('click', () => this.openPanel());
    document.getElementById('close-song-panel').addEventListener('click', () => this.panel.close());
    this.panel.addEventListener('close', () => {
      if (this.panel.open) return;
      this.togglePanel.setAttribute('aria-expanded', 'false');
      if (!this.workspace.hidden) this.togglePanel.focus({ preventScroll: true });
    });
    this.panel.addEventListener('click', event => {
      if (event.target !== this.panel) return;
      const box = this.panel.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right ||
          event.clientY < box.top || event.clientY > box.bottom) this.panel.close();
    });
    // Escape belongs to the topmost drawer even while a bird intro is running.
    document.addEventListener('keydown', event => {
      if (!this.panel.open || event.key !== 'Escape' || event.isComposing) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      this.panel.close();
    }, true);
    fileInput.addEventListener('change', () => {
      const file = fileInput.files[0];
      fileInput.value = '';
      if (file) this.importFile(file);
    });
    element('demo').addEventListener('click', () => {
      this.cancelImport();
      this.pause();
      this.loadDemo();
      this.play();
    });
    const togglePlay = () => {
      if (this.playing) this.pause();
      else this.play();
    };
    this.playButton.addEventListener('click', togglePlay);
    this.quickPlay.addEventListener('click', togglePlay);
    this.seek.addEventListener('input', () => this.seekTo(this.seek.valueAsNumber));
    this.seek.addEventListener('keydown', event => {
      const step = this.duration < 60 ? 1 : 5;
      const offset = { ArrowLeft: -step, ArrowDown: -step, ArrowRight: step, ArrowUp: step }[event.key];
      if (!offset) return;
      event.preventDefault();
      this.seekTo(this.seek.valueAsNumber + offset);
    });

    let dragDepth = 0;
    const includesFile = event => Array.from(event.dataTransfer?.types ?? []).includes('Files');
    const canDrop = () => !this.workspace.hidden && !document.querySelector('dialog[open]:not(#song-panel)');
    const showDropTarget = enabled => {
      this.cover.classList.toggle('is-dragging', enabled);
      this.panel.classList.toggle('is-dragging', enabled);
    };
    window.addEventListener('dragenter', event => {
      if (!includesFile(event)) return;
      event.preventDefault();
      if (!canDrop()) return;
      dragDepth++;
      showDropTarget(true);
    });
    window.addEventListener('dragover', event => {
      if (!includesFile(event)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = canDrop() ? 'copy' : 'none';
    });
    window.addEventListener('dragleave', () => {
      dragDepth = Math.max(0, dragDepth - 1);
      if (!dragDepth) showDropTarget(false);
    });
    window.addEventListener('drop', event => {
      dragDepth = 0;
      showDropTarget(false);
      const file = event.dataTransfer.files[0];
      if (!file) return;
      event.preventDefault();
      if (canDrop()) {
        this.openPanel();
        this.importFile(file);
      }
    });
    window.addEventListener('dragend', () => {
      dragDepth = 0;
      showDropTarget(false);
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.pause();
    });

    this.loadDemo();
  }

  loadDemo() {
    this.load('Ode to Joy', odeToJoy(), 'Demo melody');
  }

  openPanel() {
    if (this.panel.open) return;
    this.panel.showModal();
    this.togglePanel.setAttribute('aria-expanded', 'true');
    this.waveform.rebuild();
  }

  setPlayDisabled(disabled) {
    this.playButton.disabled = this.quickPlay.disabled = disabled;
  }

  message(text, error = false) {
    this.status.textContent = text;
    this.status.dataset.error = String(error);
  }

  cancelImport() {
    this.importJob?.abort();
    this.importJob = null;
    this.setPlayDisabled(false);
  }

  async importFile(file) {
    this.cancelImport();
    this.pause();
    const job = new AbortController();
    this.importJob = job;
    this.setPlayDisabled(true);
    this.message('Reading ' + file.name + '…');
    try {
      const buffer = await file.arrayBuffer();
      if (job.signal.aborted) return;
      const header = String.fromCharCode(...new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 4)));
      let song;
      const isMidi = header === 'MThd' || /\.midi?$/i.test(file.name);
      if (isMidi) {
        song = parseMidiSong(buffer);
      } else {
        // Decode at a modest rate for pitch analysis. This graph has no speaker output.
        const decoder = new OfflineAudioContext(1, 1, 22050);
        let decoded;
        try {
          decoded = await decoder.decodeAudioData(buffer);
        } catch {
          if (file.type === 'video/mp4' || /\.mp4$/i.test(file.name)) {
            throw new Error('Couldn’t read the MP4 audio track. Try exporting the audio as MP3 or WAV.');
          }
          throw new Error('Couldn’t read that recording. Try an MP3, WAV, or MIDI file.');
        }
        if (job.signal.aborted) return;
        song = await transcribeSong(decoded, {
          signal: job.signal,
          onProgress: fraction => this.message('Finding the melody… ' + Math.round(100 * fraction) + '%'),
        });
      }
      if (job.signal.aborted) return;
      if (!song.notes.length) throw new Error('No clear melody found. Try a solo vocal, an instrument recording, or a melody MIDI.');
      this.load(file.name, song, isMidi ? 'MIDI file' : 'Audio file');
      this.message('Melody ready. Press Play to hear the bird.');
    } catch (error) {
      if (!job.signal.aborted) this.message(error.message || 'Couldn’t open that song.', true);
    } finally {
      if (this.importJob === job) {
        this.importJob = null;
        this.setPlayDisabled(false);
      }
    }
  }

  load(name, song, source) {
    this.voice = createSongVoice(song.notes);
    this.duration = song.duration;
    this.position = 0;
    this.title.textContent = name;
    this.title.title = name;
    this.quickTrack.textContent = name;
    this.quickTrack.title = name;
    this.source.textContent = source + ' · ' + song.notes.length + (song.notes.length === 1 ? ' note' : ' notes');
    this.seek.setAttribute('aria-label', 'Seek in ' + name);
    this.seek.max = String(this.duration);
    this.endTime.textContent = formatTime(this.duration);
    this.transport.hidden = false;
    this.waveform.setSong(song);
    this.showPosition(0);
    this.showPlayButton();
  }

  async play() {
    if (!this.voice || this.importJob) return;
    const request = ++this.playRequest;
    this.setPlayDisabled(true);
    try {
      await this.audio.unlock();
      if (request !== this.playRequest) return;
      if (!this.audio.isReady || this.audio.ctx.state !== 'running') {
        throw new Error('Audio could not start. Open this page in Chrome or Safari and press Play again.');
      }
      if (this.model.currentSpecies.isSynthBird) this.model.selectSpecies(0, false);
      this.model.driverPlaying = false;
      if (this.position >= this.duration) this.position = 0;
      this.startedAt = this.audio.ctx.currentTime - this.position;
      this.playing = true;
      this.showPlayButton();
      this.showSinger();
    } catch (error) {
      if (request === this.playRequest) {
        this.message(error.message, true);
        if (!document.querySelector('dialog[open]')) this.openPanel();
      }
    } finally {
      if (request === this.playRequest) this.setPlayDisabled(false);
    }
  }

  pause() {
    this.playRequest++;
    if (this.playing) {
      this.position = Math.min(this.duration, this.audio.ctx.currentTime - this.startedAt);
      this.playing = false;
      // Release pressure even if the tab is hidden before the next animation frame.
      for (const key of ['pSub', 'pIcas']) {
        this.model.dofs[key].value = 0;
        this.model.dofs[key].vel = 0;
      }
      this.audio.updateParams(this.model.getAudioParams());
      this.showPosition(this.position);
      this.message(this.position >= this.duration ? 'Song complete.' : 'Song paused.');
    }
    this.setPlayDisabled(Boolean(this.importJob));
    this.showPlayButton();
  }

  showPlayButton() {
    const action = this.playing ? 'Pause' : this.duration && this.position >= this.duration ? 'Replay' : 'Play';
    for (const button of [this.playButton, this.quickPlay]) {
      button.textContent = action;
      button.setAttribute('aria-label', action + ' ' + this.title.textContent);
      button.setAttribute('aria-pressed', String(this.playing));
    }
  }

  seekTo(seconds) {
    this.position = Math.max(0, Math.min(this.duration, seconds));
    if (this.playing) this.startedAt = this.audio.ctx.currentTime - this.position;
    this.showPosition(this.position);
    if (!this.playing) this.showPlayButton();
  }

  showPosition(seconds) {
    this.seek.value = String(seconds);
    this.waveform.setProgress(this.duration ? seconds / this.duration : 0);
    const clock = formatTime(seconds);
    const valueText = clock + ' of ' + this.endTime.textContent;
    if (this.seek.getAttribute('aria-valuetext') !== valueText) this.seek.setAttribute('aria-valuetext', valueText);
    if (this.elapsed.textContent !== clock) this.elapsed.textContent = clock;
  }

  showSinger() {
    this.singer = this.model.currentSpecies;
    this.message(this.singer.commonName + ' is singing.');
  }

  sample() {
    if (!this.playing) return null;
    const seconds = this.audio.ctx.currentTime - this.startedAt;
    if (seconds >= this.duration || this.model.driverPlaying || this.model.currentSpecies.isSynthBird) {
      this.pause();
      return null;
    }
    if (this.singer !== this.model.currentSpecies) this.showSinger();
    this.showPosition(seconds);
    return this.voice(seconds, this.model.currentSpecies);
  }
}
