import { type File, FileMode } from "expo-file-system";
import { fetch } from "expo/fetch";

import type { Session } from "@/lib/session";

const bytes = (text: string) => new TextEncoder().encode(text);

function indexOf(within: Uint8Array, wanted: Uint8Array, from = 0): number {
  const [first = 0] = wanted;
  for (let at = within.indexOf(first, from); at !== -1; at = within.indexOf(first, at + 1))
    if (wanted.every((each, index) => within[at + index] === each)) return at;
  return -1;
}

function joined(a: Uint8Array, b: Uint8Array): Uint8Array {
  if (a.length === 0) return b;
  const both = new Uint8Array(a.length + b.length);
  both.set(a);
  both.set(b, a.length);
  return both;
}

const NAMED = bytes("filename=");
const HEAD_END = bytes("\r\n\r\n");
/** The parts before the file hold a few lines; more than this is some other answer. */
const HEAD_MAX = 64 * 1024;

/**
 * Asks one procedure for a file and brings it to this phone, straight to storage. The API answers a
 * file inside an object as a multipart body, which the phone's `fetch` cannot read as a form, so the
 * typed client cannot take it and this call takes the one file out of the body as it arrives. A body
 * that ends before its closing boundary is an error.
 */
export async function saveAnswerFile(
  session: Session,
  call: { path: `/${string}`; input?: unknown },
  file: File,
): Promise<void> {
  const response = await fetch(session.url(`/rpc${call.path}`), {
    method: "POST",
    headers: { ...session.headers(), "content-type": "application/json" },
    body: JSON.stringify(call.input === undefined ? {} : { json: call.input }),
    credentials: "omit",
  });
  const boundary = /boundary="?([^";]+)/i.exec(response.headers.get("content-type") ?? "")?.[1];
  if (!response.ok || !boundary || !response.body)
    throw new Error(`the file's answer was ${response.status}`);
  const end = bytes(`\r\n--${boundary}`);
  const reader = response.body.getReader();
  file.create({ overwrite: true });
  const handle = file.open(FileMode.Truncate);
  try {
    let held: Uint8Array = new Uint8Array();
    let inFile = false;
    for (;;) {
      const { done, value } = await reader.read();
      if (value) held = joined(held, value);
      if (!inFile) {
        const named = indexOf(held, NAMED);
        const head = named === -1 ? -1 : indexOf(held, HEAD_END, named);
        if (head !== -1) {
          held = held.slice(head + HEAD_END.length);
          inFile = true;
        } else if (done || held.length > HEAD_MAX) throw new Error("the answer holds no file");
      }
      if (!inFile) continue;
      const stop = indexOf(held, end);
      if (stop !== -1) {
        await handle.writeBytes(held.slice(0, stop));
        return;
      }
      if (done) throw new Error("the answer ended early");
      // The boundary may be split between two pieces, so its length is held back.
      const sure = held.length - end.length;
      if (sure > 0) {
        await handle.writeBytes(held.slice(0, sure));
        held = held.slice(sure);
      }
    }
  } finally {
    handle.close();
    void reader.cancel().catch(() => {});
  }
}
