import type { Capture } from "./state.ts";

/** The devices a `media` request names; an empty list is some other capture, which is refused. */
export function capturesOf(mediaTypes: readonly string[] | undefined): Capture[] {
  const devices: Capture[] = [];
  if (mediaTypes?.includes("audio")) devices.push("microphone");
  if (mediaTypes?.includes("video")) devices.push("camera");
  return devices;
}

export interface CaptureHost {
  /** The company is a Novogent on this computer, which needs no question. */
  onThisComputer(id: string): boolean;
  /** Its window is open in front of the person, neither hidden nor minimized. */
  inView(id: string): boolean;
  /** What the person allowed this company before. */
  allowed(id: string): readonly Capture[];
  /** Whether a press of the person's led here; one press pays for one question. */
  pressed(id: string): boolean;
  ask(id: string, devices: readonly Capture[]): Promise<boolean>;
  allow(id: string, devices: readonly Capture[]): void;
}

/**
 * Whether a company's page may start recording. Each company ships its own page, so the person
 * answers once for each, and a yes is kept. A no is not: the next press of the control asks again.
 */
export class CaptureGrants {
  private readonly asking = new Map<string, Promise<void>>();
  private readonly host: CaptureHost;

  constructor(host: CaptureHost) {
    this.host = host;
  }

  /** What stands without a question: this computer's own company, or a yes given before. */
  granted(id: string, devices: readonly Capture[]): boolean {
    if (devices.length === 0) return false;
    if (this.host.onThisComputer(id)) return true;
    const allowed = this.host.allowed(id);
    return devices.every((device) => allowed.includes(device));
  }

  async request(id: string, devices: readonly Capture[]): Promise<boolean> {
    if (devices.length === 0 || !this.host.inView(id)) return false;
    // A call opens the microphone twice at once; the second waits for the first's answer.
    const open = this.asking.get(id);
    if (open) await open;
    if (this.granted(id, devices)) return true;
    if (this.asking.has(id) || !this.host.pressed(id)) return false;
    const answer = this.host.ask(id, devices);
    this.asking.set(
      id,
      answer.then(
        (yes) => {
          this.asking.delete(id);
          if (yes) this.host.allow(id, devices);
        },
        () => void this.asking.delete(id),
      ),
    );
    await this.asking.get(id);
    return this.granted(id, devices);
  }
}
