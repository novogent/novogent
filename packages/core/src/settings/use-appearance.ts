import type { AppRouterClient } from "@novogent/api/routers/index";
import {
  appearanceSchema,
  DEFAULT_APPEARANCE,
  type Appearance,
  type AppearancePatch,
} from "@novogent/api/schemas/appearance";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

/** Where a device keeps the last appearance it saw; the web passes localStorage. */
export interface AppearanceStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const CACHE_KEY = "novogent:appearance";

/** A kept appearance, or the defaults when nothing or something broken is kept. */
export function readAppearance(raw: string | null): Appearance {
  if (!raw) return DEFAULT_APPEARANCE;
  try {
    const parsed = appearanceSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : DEFAULT_APPEARANCE;
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

/** The appearance this device last saw, or the defaults. */
export function storedAppearance(storage: AppearanceStorage | undefined): Appearance {
  try {
    return readAppearance(storage?.getItem(CACHE_KEY) ?? null);
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

/**
 * Sends appearance changes one save at a time, those made meanwhile together in the next, so the
 * account ends at the last choice: concurrent saves can land in any order and leave an older one.
 * `answered` gets each sent patch with the saved appearance, or null when the save failed.
 */
export function appearanceSaver(
  save: (patch: AppearancePatch) => Promise<Appearance>,
  answered: (patch: AppearancePatch, saved: Appearance | null) => void,
): (patch: AppearancePatch) => void {
  let sending = false;
  let waiting: AppearancePatch | null = null;
  const send = (patch: AppearancePatch) => {
    sending = true;
    const done = (saved: Appearance | null) => {
      sending = false;
      answered(patch, saved);
      const next = waiting;
      waiting = null;
      if (next) send(next);
    };
    save(patch).then(done, () => done(null));
  };
  return (patch) => {
    if (sending) waiting = { ...waiting, ...patch };
    else send(patch);
  };
}

export interface AppearanceState {
  appearance: Appearance;
  /** The account's appearance was read in this visit, so a missing choice is truly missing. */
  loaded: boolean;
  /** Changes what the patch names, here at once and in the account. */
  update: (patch: AppearancePatch) => void;
}

/**
 * How Novogent looks to the signed-in person, kept in their account and on this device. It is read
 * again whenever the app comes back to the front, since another device may have changed it. A
 * change shows at once; a read that answers before the change was saved keeps the change, and a
 * change the server refuses gives way to what the account holds.
 */
export function useAppearance({
  client,
  storage,
  visible = true,
}: {
  client: AppRouterClient;
  storage?: AppearanceStorage;
  /** False while the app is in the background. */
  visible?: boolean;
}): AppearanceState {
  const [appearance, setAppearance] = useState<Appearance>(() => storedAppearance(storage));
  const [loaded, setLoaded] = useState(false);
  /** Changes made here whose save has not answered yet; they win over what a read brings. */
  const unsaved = useRef<AppearancePatch>({});

  const keep = useCallback((found: Appearance) => {
    setAppearance({ ...found, ...unsaved.current });
  }, []);

  const read = useCallback(() => {
    client.settings.appearance().then(
      (found) => {
        keep(found);
        setLoaded(true);
      },
      () => undefined,
    );
  }, [client, keep]);

  useEffect(() => {
    if (visible) read();
  }, [visible, read]);

  useEffect(() => {
    try {
      storage?.setItem(CACHE_KEY, JSON.stringify(appearance));
    } catch {
      // Storage refused (private mode, quota): the next visit starts from the account.
    }
  }, [appearance, storage]);

  const save = useMemo(
    () =>
      appearanceSaver(
        (patch) => client.settings.setAppearance(patch),
        (patch, saved) => {
          const left: AppearancePatch = { ...unsaved.current };
          for (const key of Object.keys(patch) as (keyof AppearancePatch)[]) {
            if (left[key] === patch[key]) delete left[key];
          }
          unsaved.current = left;
          if (saved) keep(saved);
          else read();
        },
      ),
    [client, keep, read],
  );

  const update = useCallback(
    (patch: AppearancePatch) => {
      unsaved.current = { ...unsaved.current, ...patch };
      setAppearance((current) => ({ ...current, ...patch }));
      save(patch);
    },
    [save],
  );

  return { appearance, loaded, update };
}
