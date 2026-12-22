/** A profile's config as Hermes answers it once the Bot keeps its people apart. */
export const KEPT_APART_CONFIG = {
  ok: true,
  memory: { memory_enabled: false, user_profile_enabled: false },
  auxiliary: { background_review: { enabled: false } },
  plugins: { entries: { novogent: { settings: { kept_apart: "on" } } } },
};
