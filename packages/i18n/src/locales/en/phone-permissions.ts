/**
 * What a phone's system shows when the app first asks for each permission. They are built into the
 * app, so they have a file of their own: a changed word here needs a new native build (ADR-033).
 */
export const phonePermissions = {
  camera: "Novogent uses the camera to scan a sign-in code and to take pictures you send to a Bot.",
  microphone: "Novogent uses the microphone when you record a voice note or talk with a Bot.",
  photos: "Novogent reads the photos you choose to send to a Bot.",
  savePhotos: "Novogent saves the pictures you choose to keep to your photos.",
  faceId: "Novogent uses Face ID to unlock the app.",
  localNetwork: "Novogent connects to your workspace when it runs on your own network.",
  /** Not a permission: what a notification says that the phone could not read. */
  news: "You have news. Open Novogent to see it.",
} as const;
