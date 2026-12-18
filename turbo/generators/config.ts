import type { PlopTypes } from "@turbo/gen";

import { createPackageGenerator } from "./templates/package/generator";

const generators = [createPackageGenerator];

export default function generator(plop: PlopTypes.NodePlopAPI): void {
  for (const generate of generators) generate(plop);
}
