import { defineVitalsTests } from "../../src/perf/vitals-tests.ts";

// Run through `pnpm perf web`; the ceilings live in src/perf/budgets.ts.
defineVitalsTests("web");
