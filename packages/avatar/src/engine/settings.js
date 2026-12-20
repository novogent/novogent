// Adapted code; its license notice is in THIRD_PARTY_NOTICES.md under "Bot avatar engine".
import { clamp } from "./shared.js";
import { AvatarElement } from "./extension-host.js";

const groups = new Map();

/**
 * Registers the adjustable numbers of one module as { key: [own value, min, max] } and returns
 * the reader of a face's values: its own ones from configure(), the rest from here.
 */
export function defineSettings(group, fields) {
  groups.set(group, fields);
  const own = Object.freeze(
    Object.fromEntries(Object.entries(fields).map(([key, [value]]) => [key, value])),
  );
  return (face) => face._settings?.[group] ?? own;
}

/** Adjusts this face only: { antenna: { radius: 18 }, love: { beats: 5 } }. null puts a group back. */
AvatarElement.prototype.configure = function (options = {}) {
  const next = { ...this._settings };
  for (const [group, values] of Object.entries(options)) {
    const fields = groups.get(group);
    if (!fields)
      throw new TypeError(
        `Unknown avatar settings: ${group}. Use one of ${[...groups.keys()].join(", ")}.`,
      );
    if (values === null) {
      delete next[group];
      continue;
    }
    next[group] = Object.fromEntries(
      Object.entries(fields).map(([key, [own, min, max]]) => {
        const value = Number(values[key] ?? own);
        return [key, Number.isFinite(value) ? clamp(value, min, max) : own];
      }),
    );
  }
  this._settings = next;
  this._resumeFrames?.();
  return this;
};
