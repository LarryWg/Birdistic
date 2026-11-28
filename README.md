# Birdistic

Birdistic turns a song into a birdsong performance. Import a melody, choose one of six species, and watch the bird sing from its perch. Its modeled syrinx produces every sound. Song analysis and playback run on your device.

## Play

Open `Birdistic.html` in a desktop browser and choose **Enter**. The bird logo returns to the welcome screen and pauses playback. The title morphs between Birdistic and Futuristic. Press Escape on the welcome screen to pause or resume motion. Reduced-motion settings keep the scene still and display Birdistic.

The studio starts with a Wood Thrush on its perch and *Ode to Joy* ready to play. Press **Play** to hear it. Choose a portrait in the bottom row to watch that bird fly to the branch and hear it take over the melody. With reduced motion enabled, the bird appears directly on the perch.

Choose **Import song** to open the **Sound desk**. Browse for a file or drop one onto the studio. When the melody is ready, press **Play** and close the drawer to watch the bird. You can pause from the stage, reopen the drawer to seek in the timeline, or choose **Try demo** to return to *Ode to Joy*.

MIDI supplies note pitches and timing directly. For MP3 or WAV, a solo voice or instrument gives the clearest result. The bird reproduces the tune in whistles and chirps. A dense mix can lead it to follow the bass or another backing part. Other audio formats depend on the browser’s decoder.

Click the bird to replay its neural-chip intro. The camera moves closer as the layers of a rotating 3D chip fit together. The chip slides beneath the crown feathers and a pulse travels to the throat as the camera pulls back. The sequence lasts 4.6 seconds. **Skip intro** or Escape returns to the bird immediately, and reduced-motion settings use a brief fade. The song keeps playing throughout.

Open **Anatomy** during a performance to see the syrinx in motion. Drag the labeled structures to explore how they shape its voice.

## Run from source

To serve the source directly, run the following command in the project directory and open [localhost:3000](http://localhost:3000).

```sh
python3 -m http.server 3000 --bind 127.0.0.1
```

To use Vite for development, install the project dependencies and start the development server. The install flag accommodates the upstream Vite and esbuild peer-version ranges.

```sh
npm install --legacy-peer-deps
npm run dev
```

Build either release from the same directory.

```sh
npm run build             # dist/
npm run build:standalone  # Birdistic.html