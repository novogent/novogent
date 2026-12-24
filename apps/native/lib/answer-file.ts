import { type File, FileMode } from "expo-file-system";
import { fetch } from "expo/fetch";

import type { Session } from "@/lib/session";

type FetchResponse = Awaited<ReturnType<typeof fetch>>;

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
const boundaryOf = (type: string | null) =>
  /^multipart\/form-data;.*boundary="?([^";]+)/i.exec(type ?? "")?.[1];

/**
 * The API answers a file as a form, and the phone's `fetch` reads only a form of an address's kind.
 * Gives such an answer a `formData()` that reads its parts, so the typed client can take the file.
 */
export function withForm(response: FetchResponse): FetchResponse {
  const boundary = boundaryOf(response.headers.get("content-type"));
  if (!boundary) return response;
  const formData = async () => {
    // The phone makes a blob of a whole answer only, and cuts others out of it without a copy.
    const copy = response.clone();
    const body = new Uint8Array(await response.arrayBuffer());
    const whole = await copy.blob();
    const form = new FormData();
    const line = bytes(`--${boundary}`);
    let at = indexOf(body, line);
    for (;;) {
      const next = at === -1 ? -1 : indexOf(body, line, at + line.length);
      if (next === -1) return form;
      const headEnd = indexOf(body, HEAD_END, at);
      const head = new TextDecoder().decode(body.subarray(at + line.length, headEnd));
      const name = /[; ]name="([^"]*)"/i.exec(head)?.[1];
      if (name === undefined || headEnd === -1) throw new TypeError("the answer's form is broken");
      const from = headEnd + HEAD_END.length;
      // A line break stands between a part and the next boundary.
      const to = next - 2;
      if (/filename\*?=/i.test(head))
        form.append(name, whole.slice(from, to, /content-type: *([^\r\n]+)/i.exec(head)?.[1]));
      else form.append(name, new TextDecoder().decode(body.subarray(from, to)));
      at = next;
    }
  };
  return Object.defineProperty(response, "formData", { value: formData });
}

/** The parts before the file hold a few lines; more than this is some other answer. */
const HEAD_MAX = 64 * 1024;

/**
 * Asks one procedure for a file and brings it to this phone, straight to storage: a large one never
 * stands in memory whole, as it would through the typed client. A body that ends before its closing
 * boundary is an error.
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
  const boundary = boundaryOf(response.headers.get("content-type"));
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
