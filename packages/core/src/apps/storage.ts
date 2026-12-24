import type { PersonStorage } from "../person-storage.ts";
import type { AppStorage } from "./bridge.ts";

/**
 * What an app keeps on this device for one person, in the client's own store. `store` is asked for
 * at each use, because a browser may refuse even to name it.
 */
export function appStorage(
  store: () => Pick<PersonStorage, "getItem" | "setItem">,
  person: string,
  app: string,
): AppStorage {
  const key = `novogent.app.${person}.${app}`;
  return {
    read() {
      try {
        const kept: unknown = JSON.parse(store().getItem(key) ?? "{}");
        if (!kept || typeof kept !== "object" || Array.isArray(kept)) return {};
        return Object.fromEntries(
          Object.entries(kept).filter(
            (entry): entry is [string, string] => typeof entry[1] === "string",
          ),
        );
      } catch {
        return {};
      }
    },
    write(values) {
      try {
        store().setItem(key, JSON.stringify(values));
      } catch {
        // A full or refused storage keeps the values for this opening only.
      }
    },
  };
}
