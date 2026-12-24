// Third-party code under the MIT license, changed for Novogent: see THIRD_PARTY_NOTICES.md, "Live voice engines".
import { Meter, type LivePeer, type LivePeerEvents } from "@novogent/core";

import { listenTo, VOICE_CONSTRAINTS } from "../audio";
import { openTalkOverTap, type TalkOverTap } from "./voice-talk-over";

// Host candidates gather in a few ms (no STUN/TURN servers are configured) and the vendor
// answers with what it got, so never hold the call for a full gather.
const ICE_GATHER_TIMEOUT_MS = 400;

async function waitForIceGathering(connection: RTCPeerConnection): Promise<void> {
  if (connection.iceGatheringState === "complete") return;
  await new Promise<void>((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      connection.removeEventListener("icegatheringstatechange", onState);
      resolve();
    }, ICE_GATHER_TIMEOUT_MS);
    function onState() {
      if (connection.iceGatheringState !== "complete") return;
      window.clearTimeout(timeout);
      connection.removeEventListener("icegatheringstatechange", onState);
      resolve();
    }
    connection.addEventListener("icegatheringstatechange", onState);
    connection.addEventListener("connectionstatechange", () => {
      if (connection.connectionState !== "failed") return;
      window.clearTimeout(timeout);
      reject(new Error("WebRTC connection failed"));
    });
  });
}

/** The browser's WebRTC side of a live voice; the voice plays through an audio element. */
export class VoicePeer implements LivePeer {
  private readonly events: LivePeerEvents;
  private readonly audio = new Audio();
  private connection: RTCPeerConnection | null = null;
  private channel: RTCDataChannel | null = null;
  private microphone: MediaStream | null = null;
  private micMeter: ReturnType<typeof listenTo> | null = null;
  private talkOverTap: TalkOverTap | null = null;
  private probe: number | null = null;
  private probeContext: AudioContext | null = null;
  private meter: Meter | null = null;
  private muted = false;
  /** The media is let go for good: nothing that arrives late may open or sound. */
  private stopped = false;

  constructor(events: LivePeerEvents) {
    this.events = events;
    this.audio.autoplay = true;
  }

  get open(): boolean {
    return this.channel?.readyState === "open";
  }

  async offer(): Promise<string | null> {
    const connection = new RTCPeerConnection();
    this.connection = connection;
    connection.addEventListener("track", (event) => {
      if (this.stopped) return;
      const stream = new MediaStream([event.track]);
      this.audio.srcObject = stream;
      void this.audio.play().catch(() => undefined);
      this.listenToVoice(stream);
    });
    connection.addEventListener("connectionstatechange", () => {
      if (connection.connectionState === "failed" || connection.connectionState === "disconnected")
        this.events.onLost();
    });

    const microphone = await navigator.mediaDevices.getUserMedia({ audio: VOICE_CONSTRAINTS });
    // Stopped while the microphone opened: let go of what arrived late.
    if (this.stopped) {
      for (const track of microphone.getTracks()) track.stop();
      return null;
    }
    this.microphone = microphone;
    this.setMuted(this.muted);
    const meter = listenTo(microphone);
    this.micMeter = meter;
    this.events.onMicOpen(meter.level);
    void openTalkOverTap(microphone, {
      muted: () => this.muted,
      onTalkOver: this.events.onTalkOver,
      voiceAudible: this.events.voiceAudible,
    }).then((tap) => {
      if (this.stopped) tap?.close();
      else this.talkOverTap = tap;
    });
    for (const track of microphone.getAudioTracks()) connection.addTrack(track, microphone);

    // Register the data channel before the offer so its m-line is negotiated.
    const channel = connection.createDataChannel("oai-events");
    this.channel = channel;
    channel.addEventListener("message", ({ data }) => this.events.onMessage(String(data)));
    channel.addEventListener("close", () => this.events.onLost());

    await connection.setLocalDescription(await connection.createOffer());
    await waitForIceGathering(connection);
    return connection.localDescription?.sdp ?? null;
  }

  async answer(sdp: string): Promise<void> {
    await this.connection?.setRemoteDescription({ sdp, type: "answer" });
  }

  send(data: string): void {
    this.channel?.send(data);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    for (const track of this.microphone?.getAudioTracks() ?? []) track.enabled = !muted;
  }

  silence(silent: boolean): void {
    this.audio.muted = silent || this.stopped;
  }

  level(): number {
    return this.meter?.level() ?? 0;
  }

  stopMedia(): void {
    this.stopped = true;
    this.talkOverTap?.close();
    this.talkOverTap = null;
    this.micMeter?.close();
    this.micMeter = null;
    for (const track of this.microphone?.getTracks() ?? []) track.stop();
    if (this.probe !== null) window.clearInterval(this.probe);
    this.probe = null;
    this.meter?.node.disconnect();
    this.audio.muted = true;
    this.audio.pause();
  }

  close(): void {
    this.stopMedia();
    void this.probeContext?.close().catch(() => undefined);
    this.probeContext = null;
    this.meter = null;
    this.connection?.close();
    this.audio.srcObject = null;
  }

  private listenToVoice(stream: MediaStream): void {
    try {
      const context = new AudioContext();
      const analyser = context.createAnalyser();
      // The voice plays through the audio element; the meter only listens.
      const meter = new Meter({ createAnalyser: () => analyser, destination: analyser }, true);
      context.createMediaStreamSource(stream).connect(analyser);
      this.probeContext = context;
      this.meter = meter;
      const buffer = new Uint8Array(analyser.frequencyBinCount);
      this.probe = window.setInterval(() => {
        analyser.getByteTimeDomainData(buffer);
        let peak = 0;
        for (const sample of buffer) peak = Math.max(peak, Math.abs(sample - 128));
        this.events.onVoice(peak > 6);
      }, 100);
    } catch {
      // Without an analyser nothing says that the voice speaks; the conversation still works.
    }
  }
}
