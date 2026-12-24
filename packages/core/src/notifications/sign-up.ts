import type { AppRouterClient } from "@novogent/api/routers/index";
import type { NoteLanguage } from "@novogent/api/schemas/notifications";

/** Where a device's push service takes its notes, and the keys only the device can read them with. */
export interface PushAddress {
  endpoint: string;
  p256dh: string;
  auth: string;
}

/** The server did not answer. */
export class PushUnreachable extends Error {}
/** The device's push service gave no address, or the person changed their mind meanwhile. */
export class NoPush extends Error {}

/** A server call; any failure reads as the server being out of reach. */
async function server<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch {
    throw new PushUnreachable();
  }
}

/**
 * Signs a device up with its push service and with the server, and returns the id the server gave
 * it; `enable` also turns it on there. Without `enable` a device the server no longer lists for
 * this person comes back null, because it must be turned on explicitly.
 */
export async function signUpDevice(
  client: AppRouterClient,
  options: {
    /** The id of the last sign-up, which a fresh sign-in of the same person keeps. */
    device?: string;
    enable: boolean;
    language: NoteLanguage;
    label: string;
    subscribe: (publicKey: string) => Promise<PushAddress>;
    /** Whether nobody turned notifications off or signed up again since this began. */
    wanted: () => boolean;
    /** Whether they were turned off meanwhile, so that the server forgets the device again. */
    turnedOff: () => boolean;
  },
): Promise<string | null> {
  const { device: known, enable, language, label, subscribe, wanted, turnedOff } = options;
  const { publicKey, devices } = await server(() =>
    client.notifications.overview(known ? { device: known } : {}),
  );
  if (!wanted()) throw new NoPush();
  if (!enable && !devices.some((each) => each.id === known)) return null;
  const { endpoint, p256dh, auth } = await subscribe(publicKey);
  if (!wanted()) throw new NoPush();
  const { device } = await server(() =>
    client.notifications.register({
      subscription: { endpoint, keys: { p256dh, auth } },
      language,
      label,
    }),
  );
  if (enable) await server(() => client.notifications.setDevice({ device, enabled: true }));
  if (!wanted()) {
    if (turnedOff()) await client.notifications.remove({ device }).catch(() => undefined);
    throw new NoPush();
  }
  return device;
}

/** Whether the server still sends this sign-in's notes to the device. */
export async function listsDevice(client: AppRouterClient, device: string): Promise<boolean> {
  const current = await client.notifications.overview({ device });
  return current.device.known && current.device.enabled;
}
