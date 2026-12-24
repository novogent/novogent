/** What the shell's own pages share: plain DOM, since a page this small needs no framework. */

export function element<T extends HTMLElement>(id: string, type: new () => T): T {
  const found = document.getElementById(id);
  if (!(found instanceof type)) throw new Error(`This window has no #${id}`);
  return found;
}

export function make<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  look: string,
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const made = document.createElement(tag);
  made.className = look;
  made.append(...children);
  return made;
}

/** Runs `draw`, which makes the rows anew, and leaves the keyboard on the row it was on. */
export function keepingFocus(page: HTMLElement, draw: () => void): void {
  const held = document.activeElement;
  const key = held instanceof HTMLElement ? held.dataset.key : undefined;
  draw();
  if (key === undefined) return;
  for (const each of page.querySelectorAll<HTMLElement>("[data-key]"))
    if (each.dataset.key === key) each.focus();
}
