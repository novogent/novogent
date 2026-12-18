/**
 * What every company desk shares: a clock a test can set, and the listeners told whenever the
 * desk's records change, which `live.watch` carries to open screens.
 */
export abstract class CompanyDesk {
  private readonly listeners = new Set<() => void>();

  protected constructor(private readonly clock?: () => number) {}

  protected now(): number {
    return this.clock?.() ?? Date.now();
  }

  /** Called whenever the desk's records change, so open screens read them again. */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  protected changed(): void {
    for (const listener of this.listeners) listener();
  }
}

/** A plugin tool call the server refuses, with words the Bot can act on. */
export class ToolRefusal extends Error {
  override name = "ToolRefusal";
}
