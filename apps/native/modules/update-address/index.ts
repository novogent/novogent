import { requireNativeModule } from "expo";

/**
 * Where `expo-updates` looks for newer code. It reads its address once, before any JavaScript runs,
 * so a new one counts from the next start (ADR-033).
 */
export const UpdateAddress = requireNativeModule<{
  get(): string | null;
  /** The next start waits a few seconds for the new server's code, until `settle` is called. */
  set(address: string): void;
  /** Says that a start has waited for the server at the address, so later ones need not. */
  settle(): void;
}>("UpdateAddress");
