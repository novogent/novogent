const PICTURE_TYPES = /^image\/(?:png|jpeg|webp)$/;
const PICTURE_MAX = 512 * 1024;

/**
 * The pictures Bots wear, read once each over their workspace's own session. The panel's page gets
 * the bytes as they are and alone decodes them; one that cannot be read leaves the drawing.
 */
export class TrayPictures {
  private readonly read = new Map<string, string | null>();
  private readonly fetch: (workspace: string, path: string) => Promise<Response> | null;
  private readonly arrived: () => void;

  constructor(
    fetch: (workspace: string, path: string) => Promise<Response> | null,
    arrived: () => void,
  ) {
    this.fetch = fetch;
    this.arrived = arrived;
  }

  /** The picture as a data URL if it is there already; else it starts on its way. */
  of(workspace: string, path: string | null | undefined): string | null {
    if (!path) return null;
    const key = `${workspace} ${path}`;
    const known = this.read.get(key);
    if (known !== undefined) return known;
    this.read.set(key, null);
    void this.load(workspace, path).then(
      (picture) => {
        if (picture === null) return;
        this.read.set(key, picture);
        this.arrived();
      },
      // Offline now is no answer for good.
      () => this.read.delete(key),
    );
    return null;
  }

  /** Lets go of them all, as when the app locks or signs out. */
  clear(): void {
    this.read.clear();
  }

  private async load(workspace: string, path: string): Promise<string | null> {
    const response = await this.fetch(workspace, path);
    const type = response?.headers.get("content-type")?.split(";")[0]?.trim() ?? "";
    if (!response?.ok || !PICTURE_TYPES.test(type)) return null;
    const bytes = Buffer.from(await response.arrayBuffer());
    return bytes.length > PICTURE_MAX ? null : `data:${type};base64,${bytes.toString("base64")}`;
  }
}
