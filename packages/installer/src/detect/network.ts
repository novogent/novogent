import { networkInterfaces } from "node:os";

import { z } from "zod";

import { run, which } from "../run";

/** A private IPv4 address of this machine on a local network, with its interface. */
export interface LanAddress {
  address: string;
  interface: string;
}

const PRIVATE = [/^10\./, /^192\.168\./, /^172\.(1[6-9]|2\d|3[01])\./];
// Container and VM bridges are private ranges no other device on the network reaches.
const VIRTUAL = /^(docker|br-|veth|virbr|vmnet|vboxnet|cni|flannel|podman|tailscale|utun|lo)/;

export function lanAddresses(): LanAddress[] {
  const found: LanAddress[] = [];
  for (const [name, entries] of Object.entries(networkInterfaces())) {
    if (VIRTUAL.test(name)) continue;
    for (const entry of entries ?? [])
      if (
        entry.family === "IPv4" &&
        !entry.internal &&
        PRIVATE.some((range) => range.test(entry.address))
      )
        found.push({ address: entry.address, interface: name });
  }
  return found;
}

const tailscaleStatusSchema = z.object({
  BackendState: z.string(),
  Self: z.object({ DNSName: z.string(), TailscaleIPs: z.array(z.string()).nullish() }).loose(),
  CurrentTailnet: z.object({ MagicDNSSuffix: z.string().nullish() }).loose().nullish(),
});

export interface TailscaleReport {
  installed: boolean;
  running: boolean;
  /** The machine's name on the tailnet, without the trailing dot: `office.tail1234.ts.net`. */
  dnsName: string | null;
}

export async function detectTailscale(): Promise<TailscaleReport> {
  const bin = which("tailscale");
  if (!bin) return { installed: false, running: false, dnsName: null };
  const result = await run(bin, ["status", "--json"], { timeoutMs: 10_000 });
  if (!result.ok) return { installed: true, running: false, dnsName: null };
  try {
    const status = tailscaleStatusSchema.parse(JSON.parse(result.stdout));
    return {
      installed: true,
      running: status.BackendState === "Running",
      dnsName: status.Self.DNSName.replace(/\.$/, "") || null,
    };
  } catch {
    return { installed: true, running: false, dnsName: null };
  }
}
