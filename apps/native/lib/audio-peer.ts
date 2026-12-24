// Third-party code under the MIT license, changed for Novogent: see THIRD_PARTY_NOTICES.md, "Live voice engines".
import { type LivePeer, PeerLine } from "@novogent/core";
import {
  mediaDevices,
  type MediaStream,
  type MediaStreamTrack,
  RTCPeerConnection,
} from "react-native-webrtc";
import { z } from "zod";

import { allowMicrophone } from "./audio-mic";
import { assertRoute, holdSound } from "./audio-session";

/** Host candidates gather in a few ms; the vendor answers with what it got. */
const ICE_GATHER_TIMEOUT_MS = 400;
/** How often the levels of both voices are read: ten times a second, as the engine listens. */
const PROBE_MS = 100;
/** A voice louder than this counts as speaking. */
const LOUD = 0.01;
/** Speech rarely passes a third of full loudness, so the meter shows it larger. */
const GAIN = 3;

const audioReport = z.object({
  type: z.string(),
  kind: z.literal("audio"),
  audioLevel: z.number(),
});
const reports = z.instanceof(Map).transform((map) =>
  [...map.values()].flatMap((each) => {
    const read = audioReport.safeParse(each);
    return read.success ? [read.data] : [];
  }),
);

function gathered(connection: RTCPeerConnection): Promise<void> {
  if (connection.iceGatheringState === "complete") return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ICE_GATHER_TIMEOUT_MS);
    connection.addEventListener("icegatheringstatechange", () => {
      if (connection.iceGatheringState !== "complete") return;
      clearTimeout(timer);
      resolve();
    });
  });
}

/** The phone's WebRTC side of a live voice; the system plays it and cancels its echo. */
export class VoicePeer extends PeerLine<RTCPeerConnection, MediaStream> implements LivePeer {
  private readonly sound = holdSound("call");
  private voice: MediaStreamTrack | null = null;
  private probe: ReturnType<typeof setInterval> | null = null;
  private levels = { person: 0, voice: 0 };
  private silent = false;

  async offer(): Promise<string | null> {
    await allowMicrophone();
    await this.sound.ready;
    if (this.stopped) return null;
    const connection = new RTCPeerConnection();
    this.follow(connection);
    connection.addEventListener("track", ({ track }) => {
      if (this.stopped || !track) return;
      this.voice = track;
      track.enabled = !this.silent;
      // The library sets the phone up for a call held to the ear.
      assertRoute();
    });

    const microphone = await mediaDevices.getUserMedia({ audio: true });
    if (!this.take(microphone)) return null;
    for (const track of microphone.getAudioTracks()) connection.addTrack(track, microphone);
    this.events.onMicOpen(() => this.levels.person);
    this.listen(connection);
    return this.negotiate(connection, gathered);
  }

  silence(silent: boolean): void {
    this.silent = silent || this.stopped;
    if (this.voice) this.voice.enabled = !this.silent;
  }

  level(): number {
    return this.silent ? 0 : this.levels.voice;
  }

  stopMedia(): void {
    if (this.stopped) return;
    this.stopped = true;
    if (this.probe) clearInterval(this.probe);
    this.probe = null;
    for (const track of this.microphone?.getTracks() ?? []) track.stop();
    this.silence(true);
    this.sound.release();
  }

  close(): void {
    this.stopMedia();
    this.connection?.close();
    this.connection = null;
  }

  /** The phone has no analyser on a call's voices, so both levels come from its own counters. */
  private listen(connection: RTCPeerConnection): void {
    this.probe = setInterval(() => {
      void connection.getStats().then(
        (stats: unknown) => {
          const read = reports.safeParse(stats);
          if (this.stopped || !read.success) return;
          const of = (type: string) =>
            read.data.find((each) => each.type === type)?.audioLevel ?? 0;
          const voice = of("inbound-rtp");
          this.levels = {
            person: Math.min(1, of("media-source") * GAIN),
            voice: Math.min(1, voice * GAIN),
          };
          if (this.voice) this.events.onVoice(!this.silent && voice > LOUD);
        },
        () => undefined,
      );
    }, PROBE_MS);
  }
}
