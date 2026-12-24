import { BlockList, isIP } from "node:net";

import { z } from "zod";

export interface TrustedProxies {
  has(address: string): boolean;
}

const plain = (address: string) => address.replace(/^::ffff:(?=\d+\.)/i, "");

/**
 * The proxies whose `X-Forwarded-For` the server believes: programs on this computer, such as a
 * tunnel's connector, and the comma-separated addresses and CIDR ranges of `TRUSTED_PROXIES`.
 */
export function trustedProxies(configured = ""): TrustedProxies {
  const list = new BlockList();
  const entries = ["127.0.0.0/8", "::1", ...configured.split(",")];
  for (const entry of entries.map((each) => each.trim()).filter(Boolean)) {
    const [address = "", bits, ...rest] = entry.split("/");
    const family = isIP(address);
    const prefix = Number(bits);
    if (
      !family ||
      rest.length > 0 ||
      (bits !== undefined && (!/^\d{1,3}$/.test(bits) || prefix > (family === 4 ? 32 : 128)))
    )
      throw new Error(`TRUSTED_PROXIES: "${entry}" is not an address or range such as 10.0.0.0/8`);
    const type = family === 4 ? "ipv4" : "ipv6";
    if (bits === undefined) list.addAddress(address, type);
    else list.addSubnet(address, prefix, type);
  }
  return {
    has(address) {
      const family = isIP(address);
      return family !== 0 && list.check(address, family === 4 ? "ipv4" : "ipv6");
    },
  };
}

/** What the node server hands every request, as far as the address it came in at. */
const incomingSchema = z.object({
  incoming: z.object({ socket: z.object({ localAddress: z.string(), localPort: z.number() }) }),
});

/** The `address:port` of this computer a request came in at, as a web address writes it. */
export function reachedAddress(env: unknown): string {
  const known = incomingSchema.safeParse(env);
  if (!known.success) return "";
  const { localAddress, localPort } = known.data.incoming.socket;
  const address = plain(localAddress);
  return `${isIP(address) === 6 ? `[${address}]` : address}:${localPort}`;
}

/**
 * The address a request came from. Anyone can write `X-Forwarded-For`, and a proxy adds the
 * address it saw at the end, so the list is read from the end and only as far as trusted proxies
 * wrote it. `remote` is the other end of the connection.
 */
export function clientAddress(
  headers: Headers,
  remote: string | undefined,
  proxies: TrustedProxies,
): string {
  let address = plain(remote ?? "");
  const hops = (headers.get("x-forwarded-for") ?? "").split(",").map((hop) => plain(hop.trim()));
  while (proxies.has(address)) {
    const hop = hops.pop();
    if (!hop || !isIP(hop)) break;
    address = hop;
  }
  return address;
}
