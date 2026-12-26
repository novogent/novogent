import { useCopied } from "@novogent/core/queries";

/** Puts text on the clipboard; `copied` is true for a moment after it worked, a failure is said. */
export const useCopy = (failed?: string) => useCopied(copyText, failed);

/** The clipboard API where the page is a secure context, else a selected hidden field. */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const field = document.createElement("textarea");
    field.value = text;
    field.setAttribute("readonly", "");
    field.style.position = "fixed";
    field.style.opacity = "0";
    // An open sheet leaves everything outside it out of reach of a selection.
    ([...document.querySelectorAll("dialog:modal")].at(-1) ?? document.body).append(field);
    field.select();
    // A fallback for pages served over plain http, where the clipboard API is missing.
    const ok = document.execCommand("copy");
    field.remove();
    return ok;
  }
}
