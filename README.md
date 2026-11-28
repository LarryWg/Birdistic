# Birdistic

Birdistic lets you hear the same melody sung by six different birds. Each voice comes from a physical model of the syrinx, the organ birds use to sing. Your browser processes the music and synthesizes the birdsong on your device.

## Run locally

Run these commands from the project directory with Node.js 22.12 or later.

```sh
npm install --legacy-peer-deps
npm run dev
```

Open the localhost URL printed by Vite. To create a production build in `dist/`, run `npm run build`.

## Try the studio

1. Choose **Enter**, then **Play** to hear a Wood Thrush sing *Ode to Joy*. Select another bird to hear how its voice changes the tune.
2. Open **Import song** to choose a built-in tune under **Song preset**, then click **Play preset**. You can also drop in your own song. MIDI provides exact pitches and timing. For MP3, WAV, or an MP4 audio track, a solo voice or instrument gives the clearest result.
3. Click the bird to watch the neural chip light up a circuit through its feathers. Open **Anatomy** and drag the labeled structures to hear how they shape the bird’s call.
4. In **Anatomy**, select **SynthBird** to design a bird. Choose a feather color, adjust its voice, give it a name, and click **Save bird**. Select its portrait to recall it on this browser. Saving the same name updates that bird.

Birdistic builds on the [original interactive syrinx model](https://ai.studio/apps/d65b7cc3-b6d6-4724-b241-6f3fa22a2d9e).
