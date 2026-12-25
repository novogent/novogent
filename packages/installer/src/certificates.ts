import tls from "node:tls";

/** The parts of `node:tls` that hold the certificates a Node process trusts. */
export type CertificateStore = Pick<typeof tls, "getCACertificates" | "setDefaultCACertificates">;

/**
 * Adds the certificates the operating system trusts to those this process trusts, so that a network
 * whose security product signs websites itself can be used. Call it before the first connection.
 * It only ever adds: checking stays on, and when the system's list cannot be read it stays as strict
 * as before. `NODE_USE_SYSTEM_CA`, Node's own switch, passes the same trust on to Node children; one
 * set by hand wins, and `0` leaves this process alone too.
 */
export function trustSystemCertificates(
  env: NodeJS.ProcessEnv = process.env,
  store: CertificateStore = tls,
  log: (line: string) => void = console.warn,
): void {
  if (env.NODE_USE_SYSTEM_CA === "0") return;
  try {
    const trusted = store.getCACertificates("default");
    const known = new Set(trusted);
    const added = store
      .getCACertificates("system")
      .filter((certificate) => !known.has(certificate));
    if (added.length > 0) store.setDefaultCACertificates([...trusted, ...added]);
    env.NODE_USE_SYSTEM_CA ??= "1";
  } catch (error) {
    log(
      `The certificates this computer trusts could not be read, so only Node's own are trusted: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}
