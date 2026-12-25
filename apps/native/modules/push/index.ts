import { type NativeModule, requireOptionalNativeModule } from "expo";

/** The words Android shows without the app: general texts and the names of the channels. */
export type PushWords = Record<
  "general" | "sending" | "failed" | "requests" | "messages" | "calls" | "routines" | "company",
  string
>;

declare class PushModule extends NativeModule<{ onOpening: () => void }> {
  /** Whether the phone has Google Play services, which carry the notes. */
  available(): boolean;
  /** This workspace's push address for a server's key; rejects when Play services give none. */
  register(
    workspace: string,
    vapid: string,
  ): Promise<{ endpoint: string; p256dh: string; auth: string }>;
  /** From now on notes to `device` are shown; the server's id of this phone in the workspace. */
  keep(workspace: string, told: PushWords & { device: string }): void;
  /** Android asks a person to allow notifications only once the app has a channel. */
  nameChannels(words: PushWords): void;
  /** Ends the address, and takes the workspace's notes away. */
  forget(workspace: string): void;
  /** The press that opened the app or came since, once. */
  takeOpening(): Record<string, unknown> | null;
  /** Ends an answer a button started: the note leaves, or says that it was not sent. */
  settle(tag: string, sent: boolean): void;
}

declare class ApplePushModule extends NativeModule {
  /** The origin of the relay this build was made for; null when it was made for none. */
  relay(): string | null;
  /** This workspace's public keys, made at the first call; the private one never leaves the phone. */
  keys(workspace: string): { p256dh: string; auth: string };
  /** Which of Apple's two services knows this app's address. */
  environment(): "development" | "production";
  /** Ends the keys, after which nothing sent to them can be read. */
  forget(workspace: string): void;
}

/** What an iPhone signs up at the relay with. Null on Android, and in an app built before it. */
export const ApplePush = requireOptionalNativeModule<ApplePushModule>("NovogentApplePush");

/** Web Push on Android (ADR-018). Null on an iPhone, and in an app built before this module. */
export const Push = requireOptionalNativeModule<PushModule>("NovogentPush");
