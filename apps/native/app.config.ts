import { phonePermissions } from "@novogent/i18n/phone-permissions";
import type { ExpoConfig } from "expo/config";

import native from "./native-version.json";
import { certificate } from "./scripts/certificate.mts";

// Everything here goes into the signed program: changing it needs a new native build (ADR-033).

/** The highlight's lime (`--ng-highlight`), the ground of the app's icon. */
const LIME = "#d8f24d";

const words = phonePermissions.en;

const usage = (said: Record<keyof typeof words, string>) => ({
  NSCameraUsageDescription: said.camera,
  NSMicrophoneUsageDescription: said.microphone,
  NSPhotoLibraryUsageDescription: said.photos,
  NSPhotoLibraryAddUsageDescription: said.savePhotos,
  NSFaceIDUsageDescription: said.faceId,
  NSLocalNetworkUsageDescription: said.localNetwork,
});

/** A push the phone cannot read names its text by the English one (`GENERAL` in apps/relay). */
const spoken = (said: Record<keyof typeof words, string>) => ({
  ...usage(said),
  "Localizable.strings": { [words.news]: said.news },
});

/** Names a server on the person's own network has, where plain http is allowed (`isLocalHost` in packages/core). */
const LOCAL_NAMES = ["lan", "home.arpa", "internal", "ts.net", "localhost"];

const config: ExpoConfig = {
  name: "Novogent",
  slug: "novogent",
  version: "1.0.0",
  // Code from a server reaches only apps with the same native part (`scripts/native-version.mts`).
  runtimeVersion: String(native.version),
  // The address comes from `modules/update-address`. Without a certificate to check against, the
  // app takes no code from anyone.
  updates: certificate
    ? {
        enabled: true,
        codeSigningCertificate: certificate,
        codeSigningMetadata: { keyid: "novogent", alg: "rsa-v1_5-sha256" },
      }
    : { enabled: false },
  orientation: "default",
  icon: "./assets/images/icon.png",
  scheme: "novogent",
  userInterfaceStyle: "automatic",
  platforms: ["ios", "android"],
  locales: {
    en: { ios: spoken(phonePermissions.en) },
    tr: { ios: spoken(phonePermissions.tr) },
  },
  ios: {
    supportsTablet: true,
    bundleIdentifier: "com.novogent.bot",
    icon: {
      light: "./assets/images/icon.png",
      dark: "./assets/images/ios-dark.png",
    },
    infoPlist: {
      ...usage(phonePermissions.en),
      CFBundleAllowMixedLocalizations: true,
      // Encryption is the system's own (https), which needs no export declaration.
      ITSAppUsesNonExemptEncryption: false,
      NSAppTransportSecurity: {
        NSAllowsArbitraryLoads: false,
        NSAllowsLocalNetworking: true,
        NSExceptionDomains: Object.fromEntries(
          LOCAL_NAMES.map((name) => [
            name,
            { NSIncludesSubdomains: true, NSExceptionAllowsInsecureHTTPLoads: true },
          ]),
        ),
      },
    },
  },
  android: {
    package: "com.novogent.bot",
    adaptiveIcon: {
      backgroundColor: LIME,
      foregroundImage: "./assets/images/android-icon-foreground.png",
      monochromeImage: "./assets/images/android-icon-monochrome.png",
    },
    // What the phone keeps opens the company's server, so it stays out of the system's cloud backup.
    allowBackup: false,
  },
  plugins: [
    "expo-router",
    "expo-localization",
    "expo-secure-store",
    "expo-video",
    "expo-web-browser",
    ["expo-camera", { cameraPermission: words.camera, microphonePermission: words.microphone }],
    [
      "expo-image-picker",
      {
        cameraPermission: words.camera,
        microphonePermission: words.microphone,
        photosPermission: words.photos,
      },
    ],
    [
      "expo-media-library",
      {
        photosPermission: words.photos,
        savePhotosPermission: words.savePhotos,
        granularPermissions: ["photo", "video"],
      },
    ],
    ["expo-local-authentication", { faceIDPermission: words.faceId }],
    "expo-notifications",
    "./scripts/push-plugin.ts",
    [
      "react-native-audio-api",
      {
        iosBackgroundMode: true,
        iosMicrophonePermission: words.microphone,
        androidForegroundService: true,
        androidPermissions: [
          "android.permission.RECORD_AUDIO",
          "android.permission.MODIFY_AUDIO_SETTINGS",
          "android.permission.FOREGROUND_SERVICE",
          "android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK",
          "android.permission.FOREGROUND_SERVICE_MICROPHONE",
        ],
        androidFSTypes: ["mediaPlayback", "microphone"],
      },
    ],
    // Android's own rule knows no private addresses, so `parseServerAddress` refuses plain http
    // outside the person's network before any request leaves.
    ["expo-build-properties", { android: { usesCleartextTraffic: true } }],
    [
      "expo-splash-screen",
      {
        image: "./assets/images/splash-icon.png",
        imageWidth: 200,
        resizeMode: "contain",
        backgroundColor: "#efeef1",
        dark: { backgroundColor: "#0c0c0e" },
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
};

export default config;
