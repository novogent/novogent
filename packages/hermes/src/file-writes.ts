// Multiple hubs can open one company root. The key must name the destination on this machine.
const writes = new Map<string, Promise<unknown>>();

export async function writeInOrder<T>(path: string, commit: () => Promise<T>): Promise<T> {
  const prior = writes.get(path) ?? Promise.resolve();
  const next = prior.catch(() => undefined).then(commit);
  writes.set(path, next);
  try {
    return await next;
  } finally {
    if (writes.get(path) === next) writes.delete(path);
  }
}
