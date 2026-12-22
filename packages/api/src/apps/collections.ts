import type { Database } from "@novogent/db";
import type { StoredCollectionAccess } from "@novogent/db/schema/apps";

import type { AppAudienceValues } from "../schemas/company";
import { decides, opens, readAudience, type AppViewer } from "./audience";
import { appDesk, AppNotFound, type AppCollection } from "./desk";

// Whose rows of a collection a person reads and writes (ADR-028). A collection is shared by everyone
// the app is open to, private to each person, or managed: each person has their own and whoever
// manages the app has them all. A row keeps the access it was written under and is found only under
// it, so a later version that names another access never shows anybody a row they could not read.

/** A read or write of a collection the app lacks, or one its rules refuse. */
export class RecordRefused extends Error {
  override name = "RecordRefused";
}

/** A collection as one viewer has it. */
export interface CollectionView {
  access: StoredCollectionAccess;
  schema: Record<string, unknown> | null;
  /** Whose new rows the viewer writes: their own id, or empty in a shared collection. */
  own: string;
  /** The viewer reads and changes everybody's rows. */
  all: boolean;
}

/** Whether the viewer has the rows a collection keeps for `personId`. */
export const holdsRow = (
  view: Pick<CollectionView, "access" | "own" | "all">,
  row: { access: StoredCollectionAccess; personId: string },
): boolean => row.access === view.access && (view.all || row.personId === view.own);

/** What `viewer` has of a collection with `access`, or null where nobody is known to have rows. */
export function viewOf(
  access: StoredCollectionAccess,
  audience: AppAudienceValues,
  viewer: AppViewer,
): Pick<CollectionView, "access" | "own" | "all"> | null {
  if (access === "shared") return { access, own: "", all: true };
  // Everyone in a shared conversation reads the answer, and these rows are not everyone's.
  if (viewer.shared || viewer.userId === null) return null;
  return { access, own: viewer.userId, all: access === "managed" && decides(audience, viewer) };
}

/** The collection of the app's current version as `viewer` has it. */
export async function collectionOf(
  db: Database,
  viewer: AppViewer,
  app: string,
  collection: string,
): Promise<CollectionView> {
  const version = await appDesk(db).current(app);
  if (!version) throw new AppNotFound(app);
  const declared = version.collections[collection];
  if (!declared)
    throw new RecordRefused(
      `${app} keeps no collection named ${collection}; its manifest names ${Object.keys(version.collections).join(", ") || "none"}.`,
    );
  const view = viewOf(declared.access ?? "shared", await readAudience(db, app), viewer);
  if (!view)
    throw new RecordRefused(
      `${collection} is kept for each person apart, so it is read only for one person, outside a shared conversation.`,
    );
  return { ...view, schema: declared.schema };
}

/** Whether a change to a row reaches the viewer's screen: the app is open to them and the row theirs. */
export async function hears(db: Database, viewer: AppViewer, row: AppCollection): Promise<boolean> {
  const audience = await readAudience(db, row.app);
  if (!opens(audience, viewer)) return false;
  const view = viewOf(row.access, audience, viewer);
  return view !== null && holdsRow(view, row);
}

/** Whose rows a list shows: `asked`'s, or all the viewer has (null). */
export function listed(view: CollectionView, asked: string | undefined): string | null {
  if (view.access === "shared") {
    if (asked !== undefined)
      throw new RecordRefused("A shared collection keeps its records for no one person.");
    return "";
  }
  if (asked !== undefined && asked !== view.own && !view.all)
    throw new RecordRefused("These belong to somebody else.");
  return asked ?? (view.all ? null : view.own);
}
