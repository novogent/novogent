import type { SignInWindow } from "@novogent/core";

/**
 * Opens an empty tab inside the tap, because browsers block a tab opened after an await, and moves
 * it to the sign-in once Hermes has one. The tab is cut off from this page (`opener = null`).
 */
export function openSignInWindow(title: string): SignInWindow {
  const tab = window.open("", "_blank");
  if (tab) {
    try {
      tab.opener = null;
      tab.document.title = title;
      tab.document.documentElement.style.colorScheme = "light dark";
      tab.document.body.textContent = title;
    } catch {
      // A tab the browser keeps apart still takes the sign-in's address.
    }
  }
  return {
    show(url) {
      if (tab && !tab.closed) {
        tab.location.replace(url);
        return true;
      }
      const opened = window.open(url, "_blank");
      if (opened) opened.opener = null;
      return opened !== null;
    },
    close() {
      if (tab && !tab.closed) tab.close();
    },
  };
}
