import type { Section } from "@novogent/api/schemas/roster";
import { useCallback, useMemo } from "react";

import { LOOSE_PLACE, movePlace, orderSections } from "../roster.ts";
import type { AppearanceState } from "../settings/index.ts";
import type { RosterState } from "./use-roster.ts";

/** The person's order and folds of the roster's sections, kept in their appearance. */
export interface RosterLayout {
  /** The sections in the person's order. */
  sections: Section[];
  /** How many of them come before the Bots on no section. */
  looseAt: number;
  /** Folded sections, and `LOOSE_PLACE` for the Bots on no section. */
  folded: ReadonlySet<string>;
  setFolded: (id: string, folded: boolean) => void;
  /** Moves a section, or `LOOSE_PLACE`, to place `to` of the whole order. */
  move: (id: string, to: number) => void;
}

/** The person's order and folds of the roster's sections, kept in their appearance. */
export function useRosterLayout(roster: RosterState, appearance: AppearanceState): RosterLayout {
  const { sectionOrder, foldedSections } = appearance.appearance;
  const { update } = appearance;
  const ordered = useMemo(
    () => orderSections(roster.sections, sectionOrder),
    [roster.sections, sectionOrder],
  );
  const folded = useMemo(() => new Set(foldedSections), [foldedSections]);
  const setFolded = useCallback(
    (id: string, fold: boolean) => {
      // Folds of deleted sections go with the next change.
      const known = new Set([LOOSE_PLACE, ...roster.sections.map((section) => section.id)]);
      const rest = foldedSections.filter((each) => each !== id && known.has(each));
      update({ foldedSections: fold ? [...rest, id] : rest });
    },
    [foldedSections, roster.sections, update],
  );
  const move = useCallback(
    (id: string, to: number) => update({ sectionOrder: movePlace(ordered, id, to) }),
    [ordered, update],
  );
  return useMemo(
    () => ({ sections: ordered.sections, looseAt: ordered.looseAt, folded, setFolded, move }),
    [ordered, folded, setFolded, move],
  );
}
