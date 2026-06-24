import type { BeatCSSController, BeatCSSOptions, BeatCSSSnapshot } from "./types";

type AudioContextConstructor = typeof AudioContext;

interface MediaSourceEntry {
  context: AudioContext;
  source: MediaElementAudioSourceNode;
}

interface RuntimeOptions {
  target: HTMLElement;
  prefix: string;
  smoothing: number;
  sensitivity: number;
  fftSize: number;
  minDecibels: number;
  maxDecibels: number;
  autoStart: boolean;
  autoResume: boolean;
  connectToDestination: boolean;
  audioContext?: AudioContext;
}

const DEFAULT_SNAPSHOT: BeatCSSSnapshot = {
  volume: 0,
  rms: 0,
  peak: 0,
  bass: 0,
  mid: 0,
  treble: 0,
  onset: 0,
  beat: 0,
  frame: 0,
  contextState: "suspended"
};

const mediaSources = new WeakMap<HTMLMediaElement, MediaSourceEntry>();

export async function beatCSS(
  audio: HTMLMediaElement,
  options: BeatCSSOptions = {}
): Promise<BeatCSSController> {
  const runtime = resolveOptions(options);
  const context = runtime.audioContext ?? newAudioContext();
  const source = getMediaElementSource(audio, context);
  const analyser = context.createAnalyser();

  analyser.fftSize = runtime.fftSize;
  analyser.minDecibels = runtime.minDecibels;
  analyser.maxDecibels = runtime.maxDecibels;
  analyser.smoothingTimeConstant = runtime.smoothing;

  source.connect(analyser);

  if (runtime.connectToDestination) {
    analyser.connect(context.destination);
  }

  const controller = new BeatCSSRuntime(audio, runtime, context, analyser, source);

  if (runtime.autoStart) {
    controller.start();
  }

  if (runtime.autoResume) {
    await controller.resume().catch(() => undefined);
  }

  return controller;
}

class BeatCSSRuntime implements BeatCSSController {
  readonly audio: HTMLMediaElement;
  readonly target: HTMLElement;
  readonly context: AudioContext;
  readonly analyser: AnalyserNode;
  readonly source: MediaElementAudioSourceNode;
  readonly prefix: string;

  private readonly smoothing: number;
  private readonly sensitivity: number;
  private readonly frequencyData: Uint8Array<ArrayBuffer>;
  private readonly timeData: Uint8Array<ArrayBuffer>;
  private animationFrame = 0;
  private running = false;
  private disposed = false;
  private snapshot: BeatCSSSnapshot = { ...DEFAULT_SNAPSHOT };
  private previousEnergy = 0;
  private energyFloor = 0.02;
  private beatPulse = 0;

  constructor(
    audio: HTMLMediaElement,
    options: RuntimeOptions,
    context: AudioContext,
    analyser: AnalyserNode,
    source: MediaElementAudioSourceNode
  ) {
    this.audio = audio;
    this.target = options.target;
    this.context = context;
    this.analyser = analyser;
    this.source = source;
    this.prefix = options.prefix;
    this.smoothing = options.smoothing;
    this.sensitivity = options.sensitivity;
    this.frequencyData = new Uint8Array(analyser.frequencyBinCount);
    this.timeData = new Uint8Array(analyser.fftSize);
    this.writeSnapshot();
  }

  get isRunning(): boolean {
    return this.running;
  }

  start(): void {
    if (this.disposed || this.running) {
      return;
    }

    this.running = true;
    this.target.style.setProperty(this.variableName("active"), "1");
    this.tick();
  }

  stop(): void {
    if (!this.running) {
      return;
    }

    this.running = false;
    cancelAnimationFrame(this.animationFrame);
    this.animationFrame = 0;
    this.beatPulse = 0;
    this.snapshot = {
      ...this.snapshot,
      beat: 0,
      onset: 0,
      contextState: this.context.state
    };
    this.writeSnapshot();
    this.target.style.setProperty(this.variableName("active"), "0");
  }

  async resume(): Promise<void> {
    if (this.context.state === "suspended") {
      await this.context.resume();
    }
  }

  getSnapshot(): BeatCSSSnapshot {
    return { ...this.snapshot, contextState: this.context.state };
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }

    this.stop();
    this.disposed = true;

    try {
      this.source.disconnect(this.analyser);
    } catch {
      // Disconnecting a specific edge can fail if the browser already removed it.
    }

    try {
      this.analyser.disconnect();
    } catch {
      // The analyzer may already be disconnected.
    }

    this.target.style.setProperty(this.variableName("active"), "0");
  }

  private tick = (): void => {
    if (!this.running) {
      return;
    }

    this.update();
    this.writeSnapshot();
    this.animationFrame = requestAnimationFrame(this.tick);
  };

  private update(): void {
    this.analyser.getByteFrequencyData(this.frequencyData);
    this.analyser.getByteTimeDomainData(this.timeData);

    const { rms, peak } = readWaveform(this.timeData);
    const bass = readFrequencyBand(this.frequencyData, this.context.sampleRate, 20, 250);
    const mid = readFrequencyBand(this.frequencyData, this.context.sampleRate, 250, 2000);
    const treble = readFrequencyBand(this.frequencyData, this.context.sampleRate, 2000, 8000);
    const volume = clamp01(rms * Math.SQRT2 * this.sensitivity);
    const energy = clamp01((volume * 0.5 + bass * 0.35 + mid * 0.15) * this.sensitivity);
    const onset = clamp01(Math.max(0, energy - this.previousEnergy) * 6);

    this.energyFloor = Math.max(0.015, this.energyFloor * 0.985 + energy * 0.015);

    const threshold = this.energyFloor * clamp(1.28 - this.sensitivity * 0.08, 1.04, 1.35);
    const hit = energy > threshold && onset > clamp(0.08 / this.sensitivity, 0.025, 0.16);
    this.beatPulse = hit ? 1 : this.beatPulse * 0.86;
    this.previousEnergy = energy;

    this.snapshot = {
      volume: smooth(this.snapshot.volume, volume, this.smoothing),
      rms: smooth(this.snapshot.rms, clamp01(rms * this.sensitivity), this.smoothing),
      peak: smooth(this.snapshot.peak, clamp01(peak * this.sensitivity), this.smoothing),
      bass: smooth(this.snapshot.bass, clamp01(bass * this.sensitivity), this.smoothing),
      mid: smooth(this.snapshot.mid, clamp01(mid * this.sensitivity), this.smoothing),
      treble: smooth(this.snapshot.treble, clamp01(treble * this.sensitivity), this.smoothing),
      onset: smooth(this.snapshot.onset, onset, this.smoothing),
      beat: this.beatPulse,
      frame: this.snapshot.frame + 1,
      contextState: this.context.state
    };
  }

  private writeSnapshot(): void {
    this.target.style.setProperty(this.variableName("volume"), formatNumber(this.snapshot.volume));
    this.target.style.setProperty(this.variableName("rms"), formatNumber(this.snapshot.rms));
    this.target.style.setProperty(this.variableName("peak"), formatNumber(this.snapshot.peak));
    this.target.style.setProperty(this.variableName("bass"), formatNumber(this.snapshot.bass));
    this.target.style.setProperty(this.variableName("mid"), formatNumber(this.snapshot.mid));
    this.target.style.setProperty(this.variableName("treble"), formatNumber(this.snapshot.treble));
    this.target.style.setProperty(this.variableName("onset"), formatNumber(this.snapshot.onset));
    this.target.style.setProperty(this.variableName("beat"), formatNumber(this.snapshot.beat));
    this.target.style.setProperty(this.variableName("frame"), String(this.snapshot.frame));
  }

  private variableName(name: string): string {
    return `--${this.prefix}-${name}`;
  }
}

function resolveOptions(options: BeatCSSOptions): RuntimeOptions {
  const target = options.target ?? getDefaultTarget();
  const prefix = normalizePrefix(options.prefix ?? "beat");
  const smoothing = clamp(options.smoothing ?? 0.82, 0, 0.99);
  const sensitivity = Math.max(0.01, options.sensitivity ?? 1);

  return {
    target,
    prefix,
    smoothing,
    sensitivity,
    fftSize: normalizeFftSize(options.fftSize ?? 1024),
    minDecibels: options.minDecibels ?? -90,
    maxDecibels: options.maxDecibels ?? -10,
    autoStart: options.autoStart ?? true,
    autoResume: options.autoResume ?? true,
    connectToDestination: options.connectToDestination ?? true,
    audioContext: options.audioContext
  };
}

function getDefaultTarget(): HTMLElement {
  if (typeof document === "undefined" || !document.documentElement) {
    throw new Error("beat.css requires a target element outside the browser.");
  }

  return document.documentElement;
}

function normalizePrefix(prefix: string): string {
  const normalized = prefix.trim().replace(/^--/, "");

  if (!/^[a-zA-Z_][a-zA-Z0-9_-]*$/.test(normalized)) {
    throw new Error(`Invalid CSS variable prefix: "${prefix}"`);
  }

  return normalized;
}

function normalizeFftSize(value: number): number {
  const rounded = Math.round(value);
  const clamped = clamp(rounded, 32, 32768);
  const power = 2 ** Math.round(Math.log2(clamped));
  return clamp(power, 32, 32768);
}

function getMediaElementSource(
  audio: HTMLMediaElement,
  context: AudioContext
): MediaElementAudioSourceNode {
  const existing = mediaSources.get(audio);

  if (existing) {
    if (existing.context !== context) {
      throw new Error(
        "This media element is already connected to a different AudioContext."
      );
    }

    return existing.source;
  }

  const source = context.createMediaElementSource(audio);
  mediaSources.set(audio, { context, source });
  return source;
}

function newAudioContext(): AudioContext {
  const globalScope = globalThis as typeof globalThis & {
    webkitAudioContext?: AudioContextConstructor;
  };
  const AudioContextClass = globalScope.AudioContext ?? globalScope.webkitAudioContext;

  if (!AudioContextClass) {
    throw new Error("beat.css requires the Web Audio API.");
  }

  return new AudioContextClass();
}

function readWaveform(data: ArrayLike<number>): { rms: number; peak: number } {
  let sumSquares = 0;
  let peak = 0;

  for (let index = 0; index < data.length; index += 1) {
    const byte = data[index] ?? 128;
    const sample = (byte - 128) / 128;
    const absolute = Math.abs(sample);
    sumSquares += sample * sample;
    peak = Math.max(peak, absolute);
  }

  return {
    rms: Math.sqrt(sumSquares / data.length),
    peak
  };
}

function readFrequencyBand(
  data: ArrayLike<number>,
  sampleRate: number,
  minFrequency: number,
  maxFrequency: number
): number {
  const nyquist = sampleRate / 2;
  const start = frequencyToIndex(minFrequency, nyquist, data.length);
  const end = Math.max(start, frequencyToIndex(maxFrequency, nyquist, data.length));
  let sum = 0;

  for (let index = start; index <= end; index += 1) {
    sum += data[index] ?? 0;
  }

  return sum / ((end - start + 1) * 255);
}

function frequencyToIndex(frequency: number, nyquist: number, binCount: number): number {
  return clamp(Math.round((frequency / nyquist) * (binCount - 1)), 0, binCount - 1);
}

function smooth(previous: number, next: number, amount: number): number {
  return previous * amount + next * (1 - amount);
}

function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function formatNumber(value: number): string {
  if (!Number.isFinite(value)) {
    return "0";
  }

  return value.toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
}
