import "./styles.css";
import { beatCSS, type BeatCSSController } from "../src";

const audio = query<HTMLAudioElement>("#audio");
const fileInput = query<HTMLInputElement>("#file");
const startButton = query<HTMLButtonElement>("#start");
const stopButton = query<HTMLButtonElement>("#stop");
const smoothingInput = query<HTMLInputElement>("#smoothing");
const sensitivityInput = query<HTMLInputElement>("#sensitivity");
const smoothingValue = query<HTMLOutputElement>("#smoothing-value");
const sensitivityValue = query<HTMLOutputElement>("#sensitivity-value");
const statusText = query<HTMLElement>("#status");
const meters = {
  volume: query<HTMLMeterElement>("#volume"),
  bass: query<HTMLMeterElement>("#bass"),
  mid: query<HTMLMeterElement>("#mid"),
  treble: query<HTMLMeterElement>("#treble")
};

let controller: BeatCSSController | undefined;
let objectUrl: string | undefined;

updateLabels();
renderMeters();

fileInput.addEventListener("change", () => {
  const file = fileInput.files?.[0];

  if (!file) {
    return;
  }

  if (objectUrl) {
    URL.revokeObjectURL(objectUrl);
  }

  objectUrl = URL.createObjectURL(file);
  audio.src = objectUrl;
  audio.load();
  statusText.textContent = "loaded";
});

startButton.addEventListener("click", async () => {
  if (!audio.src) {
    fileInput.click();
    return;
  }

  await rebuildController();
  await controller?.resume();
  await audio.play();
  statusText.textContent = "running";
});

stopButton.addEventListener("click", () => {
  audio.pause();
  controller?.stop();
  statusText.textContent = "paused";
});

smoothingInput.addEventListener("input", () => {
  updateLabels();
  void rebuildController({ keepPlaying: !audio.paused });
});

sensitivityInput.addEventListener("input", () => {
  updateLabels();
  void rebuildController({ keepPlaying: !audio.paused });
});

audio.addEventListener("ended", () => {
  controller?.stop();
  statusText.textContent = "ended";
});

window.addEventListener("beforeunload", () => {
  controller?.dispose();

  if (objectUrl) {
    URL.revokeObjectURL(objectUrl);
  }
});

async function rebuildController({ keepPlaying = false } = {}): Promise<void> {
  if (!audio.src) {
    return;
  }

  controller?.dispose();
  controller = await beatCSS(audio, {
    target: document.documentElement,
    prefix: "beat",
    smoothing: Number(smoothingInput.value),
    sensitivity: Number(sensitivityInput.value)
  });

  if (keepPlaying) {
    await controller.resume();
    await audio.play();
  }
}

function renderMeters(): void {
  const snapshot = controller?.getSnapshot();

  if (snapshot) {
    meters.volume.value = snapshot.volume;
    meters.bass.value = snapshot.bass;
    meters.mid.value = snapshot.mid;
    meters.treble.value = snapshot.treble;
  }

  requestAnimationFrame(renderMeters);
}

function updateLabels(): void {
  smoothingValue.value = Number(smoothingInput.value).toFixed(2);
  sensitivityValue.value = Number(sensitivityInput.value).toFixed(2);
}

function query<T extends HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);

  if (!element) {
    throw new Error(`Missing element: ${selector}`);
  }

  return element;
}
