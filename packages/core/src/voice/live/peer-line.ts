// Third-party code under the MIT license, changed for Novogent: see THIRD_PARTY_NOTICES.md, "Live voice engines".
import type { LivePeerEvents } from "../platform.ts";

/** The parts of WebRTC the line uses; each app hands in its own library's objects. */
interface PeerTrack {
  enabled: boolean;
  stop(): void;
}

interface PeerMicrophone {
  getTracks(): PeerTrack[];
  getAudioTracks(): PeerTrack[];
}

interface PeerChannel {
  readonly readyState: string;
  send(data: string): void;
  addEventListener(type: "message", listener: (event: { data: unknown }) => void): void;
  addEventListener(type: "close", listener: () => void): void;
}

interface PeerConnection {
  readonly connectionState: string;
  readonly localDescription: { sdp: string } | null;
  addEventListener(type: "connectionstatechange", listener: () => void): void;
  createDataChannel(label: string): PeerChannel;
  createOffer(): Promise<{ sdp?: string }>;
  setLocalDescription(description: { sdp: string; type: "offer" }): Promise<void>;
  setRemoteDescription(description: { sdp: string; type: "answer" }): Promise<void>;
}

/**
 * The half of a live voice's WebRTC side that is the same in a browser and on a phone: the
 * microphone's switch, the offer and its answer, and the data channel. The app opens the connection
 * and the microphone and plays the voice.
 */
export abstract class PeerLine<
  Connection extends PeerConnection,
  Microphone extends PeerMicrophone,
> {
  protected readonly events: LivePeerEvents;
  protected connection: Connection | null = null;
  protected microphone: Microphone | null = null;
  protected muted = false;
  /** The media is let go for good: nothing that arrives late may open or sound. */
  protected stopped = false;
  private channel: PeerChannel | null = null;

  constructor(events: LivePeerEvents) {
    this.events = events;
  }

  get open(): boolean {
    return this.channel?.readyState === "open";
  }

  /** Keeps the connection and says when it is lost. */
  protected follow(connection: Connection): void {
    this.connection = connection;
    connection.addEventListener("connectionstatechange", () => {
      if (connection.connectionState === "failed" || connection.connectionState === "disconnected")
        this.events.onLost();
    });
  }

  /** Keeps the opened microphone; false when the voice stopped meanwhile, which lets go of it. */
  protected take(microphone: Microphone): boolean {
    if (this.stopped) {
      for (const track of microphone.getTracks()) track.stop();
      return false;
    }
    this.microphone = microphone;
    this.setMuted(this.muted);
    return true;
  }

  /** Opens the data channel and makes the offer, complete once `gathered` has its candidates. */
  protected async negotiate(
    connection: Connection,
    gathered: (connection: Connection) => Promise<void>,
  ): Promise<string | null> {
    // The data channel comes before the offer, so its line is negotiated.
    const channel = connection.createDataChannel("oai-events");
    this.channel = channel;
    channel.addEventListener("message", ({ data }) => this.events.onMessage(String(data)));
    channel.addEventListener("close", () => this.events.onLost());

    const { sdp = "" } = await connection.createOffer();
    await connection.setLocalDescription({ sdp, type: "offer" });
    await gathered(connection);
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
}
