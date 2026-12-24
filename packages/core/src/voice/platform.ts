// What voice needs from the app it runs in: Web Audio's parts, a microphone, a recorder and, for one
// live voice, a WebRTC call. A browser and a phone each give theirs, and all above them is shared.

export interface SoundNode {
  connect(to: SoundNode): unknown;
  disconnect(): void;
}

export interface SoundParam {
  value: number;
  setValueAtTime(value: number, at: number): unknown;
  linearRampToValueAtTime(value: number, at: number): unknown;
  exponentialRampToValueAtTime(value: number, at: number): unknown;
}

export interface SoundBuffer {
  readonly duration: number;
  getChannelData(channel: number): Float32Array;
}

export interface SoundSource extends SoundNode {
  buffer: SoundBuffer | null;
  onended: ((event: never) => void) | null | undefined;
  start(at?: number): void;
  stop(at?: number): void;
}

export interface SoundGain extends SoundNode {
  readonly gain: SoundParam;
}

export interface SoundMeter extends SoundNode {
  fftSize: number;
  getFloatTimeDomainData(samples: Float32Array<ArrayBuffer>): void;
}

export interface SoundTone extends SoundNode {
  type: string;
  readonly frequency: SoundParam;
  start(at?: number): void;
  stop(at?: number): void;
}

/** The part of a Web Audio context that voice plays through. */
export interface SoundContext {
  readonly currentTime: number;
  readonly sampleRate: number;
  readonly state: string;
  readonly destination: SoundNode;
  createAnalyser(): SoundMeter;
  createBuffer(channels: number, length: number, rate: number): SoundBuffer;
  createBufferSource(): SoundSource;
  createGain(): SoundGain;
  createOscillator(): SoundTone;
  decodeAudioData(bytes: ArrayBuffer): Promise<SoundBuffer>;
  resume(): Promise<unknown>;
  close(): Promise<unknown>;
}

/** An open microphone. */
export interface Microphone {
  /** How loud the person is now, 0 to 1. */
  level(): number;
  setMuted(muted: boolean): void;
  close(): void;
}

/** The microphone of a turn-by-turn call, made inside the tap that starts the call. */
export interface TurnMicrophone extends Pick<Microphone, "setMuted" | "close"> {
  /** Hands over `samples` at a time at the speech rate; rejects with why it was refused. */
  open(samples: number, onFrame: (frame: Float32Array) => void): Promise<void>;
}

export interface LiveMicOptions {
  rate: number;
  /** Samples in one frame. */
  samples: number;
  onFrame: (frame: Float32Array) => void;
  /** The voice sounds now, so what the microphone hears may be its echo. */
  voiceAudible: () => boolean;
  /** The person talks over the voice, heard before the engine says so where the app can tell. */
  onTalkOver: () => void;
  /** Sends the capture without echo cancelling once nothing of the voice reaches the microphone. */
  keepsFirstWords: boolean;
  /** Whether the call ended while the microphone opened. */
  closed: () => boolean;
}

export interface LivePeerEvents {
  onMessage: (data: string) => void;
  /** The connection or its data channel is gone. */
  onLost: () => void;
  onMicOpen: (level: () => number) => void;
  /** Ten times a second while the voice's track is there: whether it is loud now. */
  onVoice: (loud: boolean) => void;
  onTalkOver: () => void;
  voiceAudible: () => boolean;
}

/** The WebRTC side of a live voice: the person's microphone out, the voice in, one data channel. */
export interface LivePeer {
  /** Opens the microphone and the connection; the offer to send, or null once it was stopped. */
  offer(): Promise<string | null>;
  answer(sdp: string): Promise<void>;
  readonly open: boolean;
  send(data: string): void;
  setMuted(muted: boolean): void;
  /** Silences the voice in place. */
  silence(silent: boolean): void;
  /** How loud the voice plays now, 0 to 1. */
  level(): number;
  /** Lets go of the microphone and the voice; the data channel stays for a last word. */
  stopMedia(): void;
  close(): void;
}

/** A recording under way, for dictation and voice notes. */
export interface Recording {
  /** Hands over the same speech live, or says that this app cannot. */
  listen(samples: number, onFrame: (frame: Float32Array) => void, onDeaf: () => void): void;
  level(): number;
  /** Ends it: the recording, or null when nothing was recorded. */
  finish(): Promise<File | null>;
  /** Drops it, or lets go of what is left after `finish`. */
  close(): void;
}

export interface VoicePlatform {
  /** Whether this app may ask for the microphone at all; a browser lends it to secure pages only. */
  micAvailable(): boolean;
  /** A context to play through, or null where there is none. `aloud` plays on a silent phone too. */
  soundContext(options?: { rate?: number; aloud?: boolean }): SoundContext | null;
  turnMicrophone(): TurnMicrophone;
  liveMicrophone(options: LiveMicOptions): Promise<Microphone>;
  livePeer(events: LivePeerEvents): LivePeer;
  record(): Promise<Recording>;
  /** A socket of the workspace's server at `path`, signed in. */
  socket(path: string): WebSocket;
  /** One turn's WAV as a file to send. */
  wavFile(wav: Uint8Array<ArrayBuffer>): Promise<File>;
  /** What `record` or `wavFile` made is no longer needed. */
  forget(file: File): void;
}

/** The microphone cannot be asked for here, under the name a browser gives that. */
export class NoMicrophone extends Error {
  override name = "NotSupportedError";
}
