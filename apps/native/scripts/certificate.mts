import { existsSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const app = join(dirname(fileURLToPath(import.meta.url)), "..");
const published = join(app, "certificate.pem");
/** A test's own certificate, for a build that takes code the test signed. */
const named = process.env.NOVOGENT_PHONE_CERTIFICATE;

/** The certificate whose key signs the app's code, seen from the app's folder; none before there is one. */
export const certificate = named
  ? relative(app, named)
  : existsSync(published)
    ? "./certificate.pem"
    : undefined;
