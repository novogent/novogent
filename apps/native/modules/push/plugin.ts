import { AndroidConfig, type ConfigPlugin, withAndroidManifest } from "expo/config-plugins";

/**
 * What expo-notifications brings along to receive through a Firebase project. It hears the same
 * pushes as this module and cannot read them, so it would show an empty note beside each one.
 */
const FIREBASE = {
  service: [
    "expo.modules.notifications.service.ExpoFirebaseMessagingService",
    "com.google.firebase.messaging.FirebaseMessagingService",
  ],
  receiver: ["com.google.firebase.iid.FirebaseInstanceIdReceiver"],
} as const;

const withoutFirebase: ConfigPlugin = (config) =>
  withAndroidManifest(config, (result) => {
    const manifest = AndroidConfig.Manifest.ensureToolsAvailable(result.modResults);
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(manifest);
    for (const kind of ["service", "receiver"] as const) {
      const names: readonly string[] = FIREBASE[kind];
      const others = (app[kind] ?? []).filter(({ $ }) => !names.includes($["android:name"]));
      const removed = names.map((name) => ({
        $: { "android:name": name, "tools:node": "remove" },
      }));
      app[kind] = [...others, ...removed] as typeof others;
    }
    result.modResults = manifest;
    return result;
  });

export default withoutFirebase;
