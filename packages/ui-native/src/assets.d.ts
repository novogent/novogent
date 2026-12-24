declare module "*.ttf" {
  const asset: number;
  export default asset;
}

/** Written by scripts/face-engine.mts: `packages/avatar`'s engine as one script for a web page. */
declare module "#face-engine" {
  export const FACE_ENGINE: string;
}
