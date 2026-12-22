import type { NoteLanguage } from "@novogent/api/schemas/notifications";
import { deviceLabel } from "@novogent/core";
import { pickLanguage } from "@novogent/i18n";
import { useSyncExternalStore } from "react";

import { client } from "@/utils/orpc";

import { forgetOpenings } from "./opening";

// Notifications on this browser. The server notices what the Bots do and sends each note as a push
// (packages/api/src/push), so they arrive with every tab closed; here the browser signs up with its
// push service, tells the server, and keeps that up to date. The app asks once in its own words
// (offer.tsx) before the browser asks, and Settings turns them on and off.

/**
 * How this browser can get notifications:
 *   push         a secure page in a browser with push
 *   home-screen  Safari on an iPhone or iPad: only once Novogent is on the Home Screen
 *   insecure     a plain http address other than this machine; browsers allow push only on https
 *   desktop      the desktop app, which shows its own notes while it runs
 *   none         a browser without push
 */
export type Support = "push" | "home-screen" | "insecure" | "desktop" | "none";

const appleTouch = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

const standalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  Reflect.get(navigator, "standalone") === true;

function detect(): Support {
  if (typeof window === "undefined") return "none";
  if ("novogentDesktop" in window) return "desktop";
  if ("serviceWorker" in navigator && "PushManager" in window && "Notification" in window) {
    return window.isSecureContext ? "push" : "insecure";
  }
  if (!window.isSecureContext) return "insecure";
  return appleTouch() && !standalone() ? "home-screen" : "none";
}

export const support: Support = detect();

/** Which iPhone-like device the Home Screen advice names. */
export const appleDevice: "phone" | "pad" = /iPad|Macintosh/.test(
  typeof navigator === "undefined" ? "" : navigator.userAgent,
)
  ? "pad"
  : "phone";

/** An Android phone, which holds notifications while it sleeps unless the browser may use battery freely. */
export const android = typeof navigator !== "undefined" && /Android/.test(navigator.userAgent);

/** Why turning them on failed when the permission was not the reason. */
export type Problem = "no-push" | "unreachable";

type Permission = NotificationPermission | "unsupported";

export interface DeviceState {
  /** What the person chose on this browser; undefined before they chose. */
  choice?: "on" | "off";
  permission: Permission;
  /** The device id the server gave this browser. */
  device?: string;
  problem?: Problem;
}

const CHOICE_KEY = "novogent:notifications:v2";
const DEVICE_KEY = "novogent:notifications:v2:device";

function read(key: string): string | undefined {
  try {
    return window.localStorage.getItem(key) ?? undefined;
  } catch {
    return undefined;
  }
}

function write(key: string, value: string | undefined): void {
  try {
    if (value === undefined) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Storage refused (private mode): the choice lasts for this visit.
  }
}

const permissionNow = (): Permission =>
  support === "push" ? Notification.permission : "unsupported";

const saved = read(CHOICE_KEY);
let state: DeviceState = {
  choice: saved === "on" || saved === "off" ? saved : undefined,
  permission: permissionNow(),
  device: read(DEVICE_KEY),
};
const listeners = new Set<() => void>();
let generation = 0;

function update(change: Partial<DeviceState>): void {
  state = { ...state, ...change };
  if ("choice" in change) write(CHOICE_KEY, state.choice);
  if ("device" in change) write(DEVICE_KEY, state.device);
  for (const listener of listeners) listener();
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key !== DEVICE_KEY && event.key !== CHOICE_KEY && event.key !== null) return;
    generation++;
    const choice = read(CHOICE_KEY);
    state = {
      choice: choice === "on" || choice === "off" ? choice : undefined,
      permission: permissionNow(),
      device: read(DEVICE_KEY),
    };
    for (const listener of listeners) listener();
  });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** This browser's notification state, following changes from any screen. */
export function useDeviceNotifications(): DeviceState {
  return useSyncExternalStore(subscribe, () => state);
}

/** The state outside React, for the presence report. */
export const deviceState = (): DeviceState => state;
export const onDeviceChange = subscribe;

/** Notifications go out to this browser: allowed by the system, and turned on here. */
export const isOn = (current: DeviceState = state) =>
  current.permission === "granted" && current.choice === "on";

/** A tap belongs to the current sign-in only while the server still knows this device. */
export async function currentDevice(device: string): Promise<boolean> {
  if (!isOn() || device !== state.device) return false;
  const current = await client.notifications.overview({ device });
  return isOn() && device === state.device && current.device.known && current.device.enabled;
}

/** Whether to offer them: never chosen, and the browser would still ask. */
export const shouldOffer = (current: DeviceState = state) =>
  support === "push" && current.choice === undefined && current.permission === "default";

class Unreachable extends Error {}
class NoPush extends Error {}

/** A server call; any failure reads as the server being out of reach. */
async function server<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch {
    throw new Unreachable();
  }
}

const READY_MS = 10_000;

/** The app's service worker, or NoPush when none registers in time (a dev page without one). */
async function worker(): Promise<ServiceWorkerRegistration> {
  const timeout = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new NoPush()), READY_MS),
  );
  return Promise.race([navigator.serviceWorker.ready, timeout]);
}

const keyBytes = (key: string) =>
  Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (char) => char.charCodeAt(0));

/** A subscription made for another key (the server's data was reset) can never be used. */
function madeFor(subscription: PushSubscription, key: string): boolean {
  const made = subscription.options.applicationServerKey;
  if (!made) return false;
  const a = new Uint8Array(made);
  const b = keyBytes(key);
  return a.length === b.length && a.every((byte, index) => byte === b[index]);
}

/** Signs this browser up with its push service and with the server; `enable` also turns it on there. */
async function signUp(
  language: NoteLanguage,
  enable: boolean,
  label: string,
  attempt: number,
): Promise<void> {
  const registration = await worker();
  const { publicKey, devices } = await server(() =>
    client.notifications.overview(state.device ? { device: state.device } : {}),
  );
  if (attempt !== generation) throw new NoPush();
  // A fresh sign-in to confirm identity can move this person's existing device. A removed
  // device or one from a different account must be turned on explicitly.
  if (!enable && !devices.some((device) => device.id === state.device)) {
    update({ choice: "off", device: undefined });
    await forgetOpenings();
    return;
  }
  let subscription: PushSubscription | null;
  try {
    subscription = await registration.pushManager.getSubscription();
    if (subscription && !madeFor(subscription, publicKey)) {
      await subscription.unsubscribe().catch(() => false);
      subscription = null;
    }
    subscription ??= await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: keyBytes(publicKey),
    });
  } catch {
    throw new NoPush();
  }
  const json = subscription.toJSON();
  const endpoint = json.endpoint;
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;
  if (!endpoint || !p256dh || !auth) throw new NoPush();
  if (attempt !== generation) throw new NoPush();
  const { device } = await server(() =>
    client.notifications.register({
      subscription: { endpoint, keys: { p256dh, auth } },
      language,
      label: deviceLabel(navigator.userAgent) ?? label,
    }),
  );
  if (enable) await server(() => client.notifications.setDevice({ device, enabled: true }));
  if (attempt !== generation) {
    if (state.choice === "off")
      await client.notifications.remove({ device }).catch(() => undefined);
    throw new NoPush();
  }
  update({ device });
}

/**
 * Turns notifications on here: asks the browser (first, while the tap still counts, as Safari
 * requires), signs up and tells the server. Resolves whether they are on.
 */
export async function turnOn(language: NoteLanguage, label: string): Promise<boolean> {
  if (support !== "push") return false;
  const attempt = ++generation;
  update({ problem: undefined });
  let permission = Notification.permission;
  if (permission === "default") {
    permission = await Notification.requestPermission().catch(() => Notification.permission);
  }
  update({ permission });
  if (permission !== "granted") {
    // Blocked or dismissed: remembered as off, so the app does not offer again.
    update({ choice: "off" });
    return false;
  }
  try {
    await signUp(language, true, label, attempt);
  } catch (error) {
    if (attempt === generation)
      update({ problem: error instanceof Unreachable ? "unreachable" : "no-push" });
    return false;
  }
  update({ choice: "on" });
  return true;
}

/** Turns them off here: the server forgets this browser and the push service lets go of it. */
export async function turnOff(): Promise<void> {
  generation++;
  const { device } = state;
  update({ choice: "off", device: undefined, problem: undefined });
  await forgetOpenings();
  if (device) await client.notifications.remove({ device }).catch(() => undefined);
  if (support !== "push") return;
  const registration = await worker().catch(() => null);
  const notes = await registration?.getNotifications?.().catch(() => []);
  for (const note of notes ?? []) note.close();
  const subscription = await registration?.pushManager.getSubscription().catch(() => null);
  await subscription?.unsubscribe().catch(() => false);
}

/**
 * On load and when the language changes: keeps the server's record of this browser current (its
 * data may have been reset, the push service may have renewed the subscription, the person may
 * have switched language), and follows a permission changed in the browser's settings.
 */
export async function syncDevice(language: NoteLanguage, label: string): Promise<void> {
  if (support !== "push") return;
  update({ permission: permissionNow() });
  if (!isOn()) return;
  try {
    await signUp(language, false, label, generation);
  } catch {
    // The server or the push service is away: the next load tries again.
  }
}

/** The language notes are written in for this browser: the app's own. */
export const noteLanguageOf = (language: string): NoteLanguage => pickLanguage([language]);
