import { type NativeModule, requireOptionalNativeModule } from "expo";

/** The words Android shows without the app: the channel's name and what a pressed Stop says. */
export type ProgressWords = Record<"channel" | "stopping" | "failed", string>;

declare class ProgressModule extends NativeModule {
  /** From now on progress sent to `device`, the server's id of this phone in the workspace, is shown. */
  keep(workspace: string, told: ProgressWords & { device: string }): void;
  /** Whether the person lets this phone show it, by the app's switch in Android's settings and its own. */
  allowed(): boolean;
  /** Ends a stop a button started: the line leaves, or says that the Bot was not stopped. */
  settle(tag: string, stopped: boolean): void;
}

/**
 * The progress of long replies on Android's lock screen. Null on an iPhone, and in an app built
 * before this module.
 */
export const Progress = requireOptionalNativeModule<ProgressModule>("NovogentProgress");
