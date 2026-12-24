import { type AddressInfo, connect, createServer, type Socket } from "node:net";

/**
 * Stands between an Android phone and a port of this Mac, which the phone reaches over its cable.
 * `cut` ends the open connections and refuses new ones: taking the cable's port away, or airplane
 * mode, leaves the open ones alive.
 */
export async function relayTo(port: number) {
  const open = new Set<Socket>();
  let whole = true;
  const server = createServer((phone) => {
    if (!whole) return void phone.destroy();
    const mac = connect(port, "localhost");
    for (const [socket, other] of [
      [phone, mac],
      [mac, phone],
    ] as const) {
      open.add(socket);
      socket.on("error", () => undefined);
      socket.on("close", () => {
        open.delete(socket);
        other.destroy();
      });
    }
    phone.pipe(mac).pipe(phone);
  });
  await new Promise<void>((listening) => server.listen(0, "127.0.0.1", listening));
  return {
    port: (server.address() as AddressInfo).port,
    cut() {
      whole = false;
      for (const socket of open) socket.destroy();
    },
    join() {
      whole = true;
    },
    close() {
      server.close();
      for (const socket of open) socket.destroy();
    },
  };
}
