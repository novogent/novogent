/** What a signed-in device is, read from the browser's user-agent string for the device list. */
export interface DeviceKind {
  /** The Novogent desktop or phone app, or a browser. */
  readonly app: "desktop" | "phone" | "browser";
  readonly browser: "Edge" | "Opera" | "Firefox" | "Chrome" | "Safari" | null;
  readonly system: "iOS" | "iPadOS" | "Android" | "Windows" | "macOS" | "ChromeOS" | "Linux" | null;
}

// Order matters: Edge and Opera also say Chrome, Chrome also says Safari, and Android says Linux.
const BROWSERS = [
  ["Edge", /\bEdg(e|A|iOS)?\//],
  ["Opera", /\bOPR\//],
  ["Firefox", /\b(Firefox|FxiOS)\//],
  ["Chrome", /\b(Chrome|CriOS)\//],
  ["Safari", /\bVersion\/[\d.]+.*\bSafari\//],
] as const;

const SYSTEMS = [
  ["iPadOS", /\biPad\b/],
  ["iOS", /\b(iPhone|iPod)\b/],
  ["Android", /\bAndroid\b/],
  ["Windows", /\bWindows\b/],
  ["ChromeOS", /\bCrOS\b/],
  ["macOS", /\bMacintosh\b/],
  ["Linux", /\bLinux\b/],
] as const;

/**
 * The coarse kind of device a session came from. A user-agent string is whatever the client
 * sent, so this names a device for the person to recognise and never decides anything.
 */
export function deviceKind(userAgent: string | null | undefined): DeviceKind {
  const agent = userAgent ?? "";
  const desktop = /\bElectron\//.test(agent);
  // The phone app names itself first; the desktop app names itself after its browser engine.
  const phone = agent.startsWith("Novogent/");
  return {
    app: desktop ? "desktop" : phone ? "phone" : "browser",
    browser:
      desktop || phone ? null : (BROWSERS.find(([, pattern]) => pattern.test(agent))?.[0] ?? null),
    system: SYSTEMS.find(([, pattern]) => pattern.test(agent))?.[0] ?? null,
  };
}
