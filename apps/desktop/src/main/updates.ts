/**
 * The app's own updates from the release channel (the GitHub releases `build.publish` names in
 * package.json, through electron-updater): it asks at start and every few hours, downloads a newer
 * version in the background, checked against the channel's checksum, and installs it only when the
 * person asks. The same status tells the pages when this computer's Novogent runs an older build
 * than the one the app carries, which the app's installer page then updates.
 */
import type { AppUpdater } from "electron-updater";

import type { UpdateStatus } from "../shared/channels.ts";

/** How often the running app asks the channel for a newer version. */
const CHECK_EVERY_MS = 4 * 60 * 60 * 1000;
/** The first check waits this long after start, so it never competes with the windows' first load. */
const FIRST_CHECK_MS = 15_000;

/** What electron-updater reports, reduced to what the status follows. */
export type UpdaterEvent =
  | { type: "checking" }
  | { type: "available"; version: string }
  | { type: "none" }
  | { type: "progress"; percent: number }
  | { type: "downloaded"; version: string }
  | { type: "error" };

/**
 * The status after `event`. A downloaded version stays ready through later checks, including one
 * that fails, until the person installs it.
 */
export function nextStatus(status: UpdateStatus, event: UpdaterEvent, now: number): UpdateStatus {
  const ready = status.phase === "ready";
  switch (event.type) {
    case "checking":
      return ready ? status : { ...status, phase: "checking" };
    case "available":
      return ready && status.next === event.version
        ? status
        : { ...status, phase: "downloading", next: event.version, percent: 0 };
    case "none":
      return { ...status, phase: "idle", next: null, percent: null, checkedAt: now };
    case "progress":
      return ready
        ? status
        : {
            ...status,
            phase: "downloading",
            percent: Math.max(0, Math.min(100, Math.round(event.percent))),
          };
    case "downloaded":
      return { ...status, phase: "ready", next: event.version, percent: null, checkedAt: now };
    case "error":
      return ready ? { ...status, checkedAt: now } : { ...status, phase: "failed", checkedAt: now };
  }
}

/** Whether the status offers the person an update: the app's own, or this computer's Novogent's. */
export const updateOffered = (status: UpdateStatus): boolean =>
  status.phase === "ready" || status.local !== null;

interface AppUpdatesOptions {
  /** The app's own version. */
  version: string;
  /** Whether a Novogent is installed on this computer. */
  installed(): boolean;
  /** This computer's Novogent when it runs an older build than the app carries. */
  local(): { from: string; to: string } | null;
  changed(status: UpdateStatus): void;
}

/** What a check the person asked for found, for the menu's answer. */
type CheckResult = "latest" | "found" | "failed" | "unsupported";

export class AppUpdates {
  private status: UpdateStatus;
  private timer: NodeJS.Timeout | null = null;

  /** `updater` is null where this copy cannot update itself: a development run or an unsupported package. */
  constructor(
    private readonly updater: AppUpdater | null,
    private readonly options: AppUpdatesOptions,
  ) {
    this.status = {
      version: options.version,
      supported: updater !== null,
      phase: "idle",
      next: null,
      percent: null,
      checkedAt: null,
      installed: options.installed(),
      local: options.local(),
    };
    if (!updater) return;
    // Downloads in the background, checked against the channel's checksum; installs only on the
    // person's click, so an app and its server never change versions while nobody watches.
    updater.autoDownload = true;
    updater.autoInstallOnAppQuit = false;
    updater.allowPrerelease = false;
    updater.on("checking-for-update", () => this.apply({ type: "checking" }));
    updater.on("update-available", (info) =>
      this.apply({ type: "available", version: info.version }),
    );
    updater.on("update-not-available", () => this.apply({ type: "none" }));
    updater.on("download-progress", (progress) =>
      this.apply({ type: "progress", percent: progress.percent }),
    );
    updater.on("update-downloaded", (info) =>
      this.apply({ type: "downloaded", version: info.version }),
    );
    updater.on("error", () => this.apply({ type: "error" }));
  }

  read(): UpdateStatus {
    return this.status;
  }

  /** Starts the checks: one shortly after start, then every few hours. */
  start(): void {
    if (!this.updater || this.timer) return;
    this.timer = setTimeout(() => {
      void this.check();
      this.timer = setInterval(() => void this.check(), CHECK_EVERY_MS);
    }, FIRST_CHECK_MS);
  }

  /** Asks the channel now; resolves what it found once the answer is in. */
  async check(): Promise<CheckResult> {
    if (!this.updater) return "unsupported";
    try {
      const result = await this.updater.checkForUpdates();
      if (!result) return "unsupported";
      return result.isUpdateAvailable ? "found" : "latest";
    } catch {
      // electron-updater reports the error as an event too, which the status follows.
      return "failed";
    }
  }

  /** Reads this computer's Novogent again, after an installer flow may have changed it. */
  refreshLocal(): void {
    this.set({ ...this.status, installed: this.options.installed(), local: this.options.local() });
  }

  /**
   * What the person's one click does: `app` when the app's own update is downloaded (the caller
   * quits and installs it), `local` when this computer's Novogent updates, after the app or alone.
   * `here` is false for the page of a company elsewhere, which has no say over this computer's.
   */
  action(here: boolean): { app: boolean; local: boolean } {
    const app = this.updater !== null && this.status.phase === "ready";
    const behind = app ? this.options.installed() : this.status.local !== null;
    return { app, local: here && behind };
  }

  /** Quits, installs the downloaded version and starts it again. */
  quitAndInstall(): void {
    this.updater?.quitAndInstall(true, true);
  }

  private apply(event: UpdaterEvent): void {
    this.set(nextStatus(this.status, event, Date.now()));
  }

  private set(status: UpdateStatus): void {
    this.status = status;
    this.options.changed(status);
  }
}
