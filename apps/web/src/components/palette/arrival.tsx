import { settingAt } from "@novogent/core";
import { useLocation } from "@tanstack/react-router";
import { useEffect } from "react";

import "./palette.css";

/** How long the row stays lit. */
const LIT_MS = 2_000;
/** How long the page must stay still before another element stands in for a setting it lacks. */
const QUIET_MS = 1_200;
/** After this the page has drawn what it will draw on its own. */
const GIVE_UP_MS = 15_000;

const FOCUSABLE = "a[href], button, input, select, textarea, [tabindex='0']";

/**
 * Lands on the setting an address points at (`/settings/profile#settings-time-zone`): once the page
 * has drawn it, scrolls to its row, lights the row and moves the keyboard's focus to its control.
 */
export function SettingArrival() {
  const path = useLocation({ select: (location) => location.pathname.replace(/\/+$/, "") });
  const fragment = useLocation({ select: (location) => location.hash });
  // The same setting chosen twice is the same address, visited again.
  const visit = useLocation({ select: (location) => location.state.__TSR_key });
  useEffect(() => {
    const setting = fragment ? settingAt(path, fragment) : null;
    return setting ? showSetting(setting.marks) : undefined;
  }, [path, fragment, visit]);
  return null;
}

/** What is lit for a mark: its list row, else the card a heading or a button names, else itself. */
function rowOf(mark: HTMLElement): HTMLElement {
  const row =
    mark.closest<HTMLElement>("li") ??
    (mark.matches("h2, button") ? mark.closest<HTMLElement>("section") : null);
  return row ?? mark;
}

function focusIn(row: HTMLElement): void {
  const controls = [row, ...row.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (each) => each.matches(FOCUSABLE) && !each.matches(":disabled"),
  );
  // In a choice of several the chosen one takes the keys.
  const control =
    controls.find((each) => each.matches(":checked, [aria-checked='true']")) ?? controls[0];
  if (!control) row.tabIndex = -1;
  (control ?? row).focus({ preventScroll: true });
}

function showSetting([own, ...standIns]: readonly [string, ...string[]]): () => void {
  let lit: HTMLElement | null = null;
  let quiet: ReturnType<typeof setTimeout> | undefined;
  let end: ReturnType<typeof setTimeout> | undefined;

  const show = (id: string): boolean => {
    const mark = document.getElementById(id);
    // Nothing takes focus while its page keeps it hidden (`Settled`) or under an open dialog, and
    // the closing dialog gives the focus back first.
    if (!mark?.checkVisibility({ visibilityProperty: true })) return false;
    if (document.querySelector("dialog[open]")) return false;
    lit = rowOf(mark);
    lit.scrollIntoView({ block: "center" });
    lit.setAttribute("data-arrived", "");
    focusIn(lit);
    clearTimeout(quiet);
    clearTimeout(end);
    end = setTimeout(stop, LIT_MS);
    return true;
  };
  const look = () => {
    // Parts of the page that arrive above the row push it away.
    if (lit?.isConnected) lit.scrollIntoView({ block: "center" });
    else if (!show(own)) {
      clearTimeout(quiet);
      quiet = setTimeout(() => standIns.some(show), QUIET_MS);
    }
  };
  // Someone who carries on by themselves is not pulled back.
  const taken = () => {
    if (lit) observer.disconnect();
    else stop();
  };
  const observer = new MutationObserver(look);
  function stop() {
    observer.disconnect();
    clearTimeout(quiet);
    clearTimeout(end);
    lit?.removeAttribute("data-arrived");
    for (const event of ["pointerdown", "keydown", "wheel"])
      window.removeEventListener(event, taken, true);
  }

  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["open"],
  });
  for (const event of ["pointerdown", "keydown", "wheel"])
    window.addEventListener(event, taken, true);
  end = setTimeout(stop, GIVE_UP_MS);
  look();
  return stop;
}
