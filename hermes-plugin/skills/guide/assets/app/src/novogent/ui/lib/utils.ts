// Novogent's own, copied from packages/ui/src/lib/utils.ts by `pnpm app-kit`.
import { SCALE_STEPS } from "./scale";
import { createCn } from "cn/config";

/**
 * Class-name merging that knows Novogent's own scale steps. Without them `text-footnote` reads as a
 * text colour, so `cn("text-ink-2", "text-footnote")` would drop the colour, and `rounded-face`,
 * `shadow-float` or `tracking-code` would not replace the step they override.
 */
export const cn = createCn({
  extend: {
    classGroups: {
      "font-size": [{ text: [...SCALE_STEPS.text] }],
      rounded: [{ rounded: [...SCALE_STEPS.radius] }],
      shadow: [{ shadow: [...SCALE_STEPS.shadow] }],
      tracking: [{ tracking: [...SCALE_STEPS.tracking] }],
    },
  },
});
