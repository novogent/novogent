import { createContext, useContext, useState, type DragEvent } from "react";

/**
 * The drag's own data type. A drag of files from the computer never carries it, and the page's
 * upload overlay reads only those, so moving an entry never offers to upload it.
 */
const ENTRIES = "application/x-novogent-entries";

// What the drag that started on this page carries. A dragover cannot read a drag's data, only its
// types, so a folder checks against this whether it may take the drop.
let carried: readonly string[] | null = null;

export const carriesFiles = (event: DragEvent) => event.dataTransfer.types.includes("Files");
const carriesEntries = (event: DragEvent) =>
  event.dataTransfer.types.includes(ENTRIES) && carried !== null;

/** Picks up entries: the selection when the dragged entry is in it, else that entry alone. */
export function pickUp(event: DragEvent, paths: readonly string[]) {
  carried = paths;
  event.dataTransfer.setData(ENTRIES, paths.join("\n"));
  event.dataTransfer.effectAllowed = "move";
}

export function putDown() {
  carried = null;
}

/** Whether `folder` can take the entries carried: never itself, one inside it, or where they are. */
function takes(folder: string, paths: readonly string[]): boolean {
  const parentOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf("/")));
  return paths.some(
    (path) => folder !== path && !folder.startsWith(`${path}/`) && parentOf(path) !== folder,
  );
}

/** What a drop on a folder does: files from the computer upload into it, entries move into it. */
export interface FolderDropActions {
  upload: (files: File[], folder: string) => void;
  move: (paths: readonly string[], folder: string) => void;
  /** The folder a drag of files is over, for the page's overlay to name; null once it leaves. */
  hover: (folder: string | null) => void;
}

export const FolderDrop = createContext<FolderDropActions | null>(null);

/**
 * Makes an element a drop target for `folder` (null for none): it lights while a drag it takes is
 * over it, and the drop uploads or moves there instead of where the page is.
 */
export function useFolderDrop(folder: string | null) {
  const actions = useContext(FolderDrop);
  const [over, setOver] = useState(false);
  if (folder === null || !actions) return { over: false, handlers: {} };
  const accepts = (event: DragEvent) =>
    carriesFiles(event) || (carriesEntries(event) && takes(folder, carried ?? []));
  const leave = () => {
    setOver(false);
    actions.hover(null);
  };
  return {
    over,
    handlers: {
      onDragOver: (event: DragEvent) => {
        if (!accepts(event)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = carriesFiles(event) ? "copy" : "move";
        if (over) return;
        setOver(true);
        actions.hover(carriesFiles(event) ? folder : null);
      },
      onDragLeave: (event: DragEvent) => {
        if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
        leave();
      },
      onDrop: (event: DragEvent) => {
        if (!accepts(event)) return;
        event.preventDefault();
        event.stopPropagation();
        leave();
        if (carriesFiles(event)) actions.upload([...event.dataTransfer.files], folder);
        else if (carried) actions.move(carried, folder);
        putDown();
      },
    },
  };
}
