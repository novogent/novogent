import { Decrypter, Encrypter, generateHybridIdentity, identityToRecipient } from "age-encryption";

// Backups are age files: anyone with the recovery key opens one with Novogent or with the `age`
// tool (1.3 or newer), and the machine keeps only the public half, so its own copies stay closed
// to whoever takes the disk. The key is post-quantum hybrid, as a backup may be kept for years.

const RECOVERY_KEY = /^AGE-SECRET-KEY-PQ-1[02-9AC-HJ-NP-Z]+$/;

/** Whether `text` has the shape of a recovery key, before trying it on a backup. */
export const isRecoveryKey = (text: string): boolean => RECOVERY_KEY.test(text.trim());

/**
 * The recovery key in `text`: the key alone, or a key file as Settings saves it, whose other lines
 * are `#` comments so the `age` tool reads it as an identity file too.
 */
export const recoveryKeyIn = (text: string): string =>
  text.split(/\r?\n/).find(isRecoveryKey)?.trim() ?? text.trim();

/** Whether `key` is a whole recovery key, its checksum included: a mistyped one is not. */
export const keyIsWhole = (key: string): Promise<boolean> =>
  identityToRecipient(key.trim()).then(
    () => true,
    () => false,
  );

export const recoveryRecipient = (key: string) => identityToRecipient(recoveryKeyIn(key));

/** A new recovery key, which the owner keeps away from this computer, and its public half. */
export async function makeRecoveryKey(): Promise<{ key: string; recipient: string }> {
  const key = await generateHybridIdentity();
  return { key, recipient: await identityToRecipient(key) };
}

// age takes and gives the global web stream; these build and read it with nothing but the global
// type, which is the browser's where the desktop app compiles this and Node's elsewhere.

function webStreamOf(source: AsyncIterable<Uint8Array>): ReadableStream<Uint8Array> {
  const chunks = source[Symbol.asyncIterator]();
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const next = await chunks.next();
      if (next.done) controller.close();
      else controller.enqueue(next.value);
    },
    async cancel(reason) {
      await chunks.return?.(reason);
    },
  });
}

async function* chunksOf(stream: ReadableStream<Uint8Array>): AsyncGenerator<Uint8Array> {
  const reader = stream.getReader();
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) return;
      yield next.value;
    }
  } finally {
    reader.releaseLock();
  }
}

/** Encrypts `plain` to the recovery key whose public half `recipient` is. */
export async function encryptTo(
  recipient: string,
  plain: AsyncIterable<Uint8Array> | ReadableStream<Uint8Array>,
): Promise<AsyncIterable<Uint8Array>> {
  const encrypter = new Encrypter();
  encrypter.addRecipient(recipient);
  const stream = "getReader" in plain ? plain : webStreamOf(plain);
  return chunksOf(await encrypter.encrypt(stream));
}

/** Opens chunks encrypted to `key`; a wrong key throws before the first chunk comes out. */
export async function decryptWith(
  key: string,
  sealed: AsyncIterable<Uint8Array>,
): Promise<AsyncIterable<Uint8Array>> {
  const decrypter = new Decrypter();
  decrypter.addIdentity(key.trim());
  return chunksOf(await decrypter.decrypt(webStreamOf(sealed)));
}
