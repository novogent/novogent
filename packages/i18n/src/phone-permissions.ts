import { phonePermissions as en } from "./locales/en/phone-permissions.ts";
import { phonePermissions as tr } from "./locales/tr/phone-permissions.ts";

/**
 * The words the phone's system shows when it asks for a permission. They are built into the app, so
 * a new one, or a language added here, needs a new native build. Node reads this file as it is while
 * the app is built, so it imports the two leaf files alone.
 */
export const phonePermissions = { en, tr };
