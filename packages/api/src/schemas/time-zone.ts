import { z } from "zod";

/** An IANA time zone, such as `Europe/Istanbul`; Hermes refuses one it does not know. */
export const timezoneSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z][\w+-]*(?:\/[\w+-]+)*$/, "An IANA time zone");
