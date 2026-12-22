import type { CheckDefinition } from "../types";

import { bannedImports } from "./banned-imports";
import { clientBundlePurity } from "./client-bundle-purity";
import { consoleInRuntime } from "./console-in-runtime";
import { corePlatformFree } from "./core-platform-free";
import { designScaleBypass } from "./design-scale-bypass";
import { designTokenBypass } from "./design-token-bypass";
import { generatedProtection } from "./generated-protection";
import { guideLength } from "./guide-length";
import { hardcodedUserText } from "./hardcoded-user-text";
import { hermesServerOnly } from "./hermes-server-only";
import { importConventions } from "./import-conventions";
import { localeParity } from "./locale-parity";
import { namingConventions } from "./naming-conventions";
import { nativePicker } from "./native-picker";
import { physicalDirection } from "./physical-direction";
import { readerClockBypass } from "./reader-clock-bypass";
import { testFileLocation } from "./test-file-location";
import { translationKeyResolution } from "./translation-key-resolution";
import { tsconfigTestCoverage } from "./tsconfig-test-coverage";
import { validatorRegistration } from "./validator-registration";

/**
 * Every registered check. AGENTS.md names a check by id ("the `<id>` validator") and
 * `pnpm agents:check` refuses an id that is not registered here.
 */
export const checks: CheckDefinition[] = [
  // Runtime boundaries.
  hermesServerOnly,
  corePlatformFree,
  clientBundlePurity,
  bannedImports,
  // Text and design.
  hardcodedUserText,
  translationKeyResolution,
  localeParity,
  designTokenBypass,
  designScaleBypass,
  physicalDirection,
  readerClockBypass,
  nativePicker,
  // What Bots are told.
  guideLength,
  // Repository conventions.
  importConventions,
  namingConventions,
  generatedProtection,
  consoleInRuntime,
  testFileLocation,
  tsconfigTestCoverage,
  validatorRegistration,
];
