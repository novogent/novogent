import { z } from "zod";

/** A model service by the provider slug Hermes names it by, opaque to clients. */
export const serviceIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/, "A service id is a Hermes provider slug");
