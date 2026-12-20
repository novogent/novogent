import "i18next";

import type { en } from "./locales/en";
import type { avatar } from "./locales/en/avatar";

declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: "translation";
    resources: { translation: typeof en & { avatar: typeof avatar } };
    returnNull: false;
  }
}
