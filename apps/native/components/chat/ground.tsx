import { createContext, useContext } from "react";

/** What words are drawn on: the page's light bubbles, or the ink of the person's own bubble. */
export type Ground = "paper" | "ink";

export const GroundContext = createContext<Ground>("paper");

/** The colours words, fills and lines take there. */
const COLOURS = {
  paper: {
    text: "text-ink",
    quiet: "text-ink-2",
    link: "text-accent underline",
    fill: "bg-fill-1",
    code: "bg-fill-2",
    line: "border-line-strong",
    icon: "ink-2",
  },
  ink: {
    text: "text-accent-ink",
    quiet: "text-accent-ink opacity-80",
    link: "text-accent-ink underline",
    fill: "bg-accent-ink/10",
    code: "bg-accent-ink/20",
    line: "border-accent-ink/40",
    icon: "accent-ink",
  },
} as const;

export const useGround = () => COLOURS[useContext(GroundContext)];
