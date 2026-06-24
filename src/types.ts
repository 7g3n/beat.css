export interface BeatCSSOptions {
  /**
   * Element that receives the generated CSS variables.
   *
   * @default document.documentElement
   */
  target?: HTMLElement;

  /**
   * CSS variable prefix. "beat" creates variables such as "--beat-volume".
   *
   * @default "beat"
   */
  prefix?: string;

  /**
   * Exponential smoothing amount for visible CSS values.
   *
   * @default 0.82
   */
  smoothing?: number;

  /**
   * Multiplier applied to normalized audio levels.
   *
   * @default 1
   */
  sensitivity?: number;

  /**
   * FFT size used by the analyzer.
   *
   * @default 1024
   */
  fftSize?: number;

  /**
   * Minimum decibel value passed to AnalyserNode.
   *
   * @default -90
   */
  minDecibels?: number;

  /**
   * Maximum decibel value passed to AnalyserNode.
   *
   * @default -10
   */
  maxDecibels?: number;

  /**
   * Start the requestAnimationFrame loop immediately.
   *
   * @default true
   */
  autoStart?: boolean;

  /**
   * Attempt to resume the AudioContext during setup.
   *
   * @default true
   */
  autoResume?: boolean;

  /**
   * Connect the analyzer to the audio context destination.
   *
   * @default true
   */
  connectToDestination?: boolean;

  /**
   * Reuse an existing AudioContext.
   */
  audioContext?: AudioContext;
}

export interface BeatCSSSnapshot {
  volume: number;
  rms: number;
  peak: number;
  bass: number;
  mid: number;
  treble: number;
  onset: number;
  beat: number;
  frame: number;
  contextState: AudioContextState;
}

export interface BeatCSSController {
  readonly audio: HTMLMediaElement;
  readonly target: HTMLElement;
  readonly context: AudioContext;
  readonly analyser: AnalyserNode;
  readonly source: MediaElementAudioSourceNode;
  readonly prefix: string;
  readonly isRunning: boolean;

  start(): void;
  stop(): void;
  resume(): Promise<void>;
  getSnapshot(): BeatCSSSnapshot;
  dispose(): void;
}
