// Resample into a private, disconnected audio graph. Only the derived notes
// reach the bird. The imported recording is never routed to the speakers.
const ANALYSIS_RATE = 11025;

export async function transcribeSong(audioBuffer, { onProgress = () => {}, signal } = {}) {
  signal?.throwIfAborted();
  const duration = audioBuffer.duration;
  if (!duration) return { duration: 0, notes: [] };

  onProgress(0);
  const offline = new OfflineAudioContext(1, Math.ceil(duration * ANALYSIS_RATE), ANALYSIS_RATE);
  const source = offline.createBufferSource();
  source.buffer = audioBuffer;
  source.connect(offline.destination);
  source.start();
  const mono = await offline.startRendering();
  signal?.throwIfAborted();
  onProgress(0.08);
  signal?.throwIfAborted();

  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./song-transcription-worker.js', import.meta.url), { type: 'module' });
    const close = () => {
      worker.terminate();
      signal?.removeEventListener('abort', onAbort);
    };
    const onAbort = () => {
      close();
      reject(signal.reason);
    };
    signal?.addEventListener('abort', onAbort, { once: true });

    worker.onmessage = ({ data }) => {
      if (data.type === 'progress') {
        onProgress(0.08 + 0.92 * data.value);
      } else {
        close();
        onProgress(1);
        resolve({ duration, notes: data.notes });
      }
    };
    worker.onerror = (event) => {
      close();
      reject(new Error(event.message || 'The melody analysis could not finish.'));
    };

    const samples = new Float32Array(mono.length);
    mono.copyFromChannel(samples, 0);
    try {
      worker.postMessage({ samples, sampleRate: ANALYSIS_RATE, duration }, [samples.buffer]);
    } catch (error) {
      close();
      reject(error);
    }
  });
}
