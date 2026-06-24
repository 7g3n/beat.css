# beat.css

Tiny Web Audio to CSS variables for audio reactive UI.

`beat.css` listens to an `HTMLAudioElement`, analyzes the sound with the Web Audio API, and writes normalized values to CSS custom properties on a target element. The UI stays in CSS; JavaScript only feeds the signal.

```ts
import { beatCSS } from "beat.css";

const controller = await beatCSS(audioElement, {
  target: document.documentElement,
  prefix: "beat",
  smoothing: 0.82,
  sensitivity: 1.0
});
```

```css
.cover {
  transform: scale(calc(1 + var(--beat-volume) * 0.12));
  filter: saturate(calc(1 + var(--beat-treble) * 1.8));
}

.pulse {
  opacity: calc(0.28 + var(--beat-beat) * 0.72);
}
```

## Install

```sh
npm install beat.css
```

The package is ready for npm publishing, but until it is published you can import from a local checkout or bundle the source directly.

### Browser script

After building, the UMD bundle exposes `BeatCSS`:

```html
<script src="./dist/beat-css.umd.js"></script>
<script>
  const audio = document.querySelector("audio");

  BeatCSS.beatCSS(audio, {
    target: document.documentElement
  });
</script>
```

## API

```ts
const controller = await beatCSS(audioElement, options);
```

### Options

| Option | Type | Default | Notes |
| --- | --- | --- | --- |
| `target` | `HTMLElement` | `document.documentElement` | Element that receives CSS variables. |
| `prefix` | `string` | `"beat"` | Produces variables like `--beat-volume`. |
| `smoothing` | `number` | `0.82` | Higher values move more slowly. Range: `0` to `0.99`. |
| `sensitivity` | `number` | `1` | Multiplier for normalized audio levels. |
| `fftSize` | `number` | `1024` | Analyzer FFT size. Must be a power of two. |
| `minDecibels` | `number` | `-90` | Passed to `AnalyserNode`. |
| `maxDecibels` | `number` | `-10` | Passed to `AnalyserNode`. |
| `autoStart` | `boolean` | `true` | Starts the animation loop immediately. |
| `autoResume` | `boolean` | `true` | Attempts to resume the audio context. Browser gesture rules still apply. |
| `connectToDestination` | `boolean` | `true` | Keeps the media element audible after it is routed into Web Audio. |
| `audioContext` | `AudioContext` | new context | Reuse an existing context when needed. |

### CSS variables

All values are unitless unless noted.

| Variable | Range | Meaning |
| --- | --- | --- |
| `--beat-volume` | `0..1` | Smoothed overall loudness. |
| `--beat-rms` | `0..1` | Smoothed RMS level. |
| `--beat-peak` | `0..1` | Smoothed peak amplitude. |
| `--beat-bass` | `0..1` | Energy around 20-250 Hz. |
| `--beat-mid` | `0..1` | Energy around 250-2000 Hz. |
| `--beat-treble` | `0..1` | Energy around 2000-8000 Hz. |
| `--beat-onset` | `0..1` | Positive change in energy. |
| `--beat-beat` | `0..1` | Short pulse on detected hits. |
| `--beat-active` | `0` or `1` | Whether the update loop is running. |
| `--beat-frame` | integer | Animation frame counter. |

### Controller

```ts
controller.start();
controller.stop();
await controller.resume();
controller.getSnapshot();
controller.dispose();
```

`dispose()` disconnects the analyzer and stops updates, but it does not close the `AudioContext`. Browsers bind each media element to one `MediaElementAudioSourceNode`, so keeping the context alive avoids making the same audio element unusable after disposal.

## Demo

```sh
npm install
npm run dev
```

Open the Vite URL and choose an audio file.

## Development

```sh
npm run typecheck
npm run build
```

## License

MIT
