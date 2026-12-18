import { toQR } from "toqr";

/**
 * A QR code as one path of its dark modules, in module units with no quiet zone, for an SVG (web)
 * or a drawing surface (native) to scale. Each row's runs of dark modules are one rectangle.
 */
export function qrCode(value: string): { size: number; path: string } {
  const modules = toQR(value);
  const size = Math.round(Math.sqrt(modules.length));
  let path = "";
  for (let y = 0; y < size; y += 1) {
    let x = 0;
    while (x < size) {
      if (!modules[y * size + x]) {
        x += 1;
        continue;
      }
      const start = x;
      while (x < size && modules[y * size + x]) x += 1;
      path += `M${start} ${y}h${x - start}v1h${start - x}z`;
    }
  }
  return { size, path };
}
