import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import {
  AndroidConfig,
  type ConfigPlugin,
  withAndroidManifest,
  withDangerousMod,
  withEntitlementsPlist,
  withInfoPlist,
  withXcodeProject,
} from "expo/config-plugins";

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

/** The iOS extension that decrypts a push and shows it while the app is closed. */
const EXTENSION = "NovogentNotes";
/** Lets the extension read the keys the app keeps (`NoteKeys.swift`). */
const GROUP = "$(AppIdentifierPrefix)com.novogent.bot.notes";
const GROUP_KEY = "NovogentKeychainGroup";
/**
 * The relay's origin (ADR-018). It is built into the app and not into its code, because the code a
 * company's server hands out is bundled without knowing whose build it runs in.
 */
const relay = process.env.NOVOGENT_RELAY;
const SOURCES = { "NoteService.swift": "extension", "NoteKeys.swift": "ios" };

const plist = (inside: string) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
${inside}
</dict>
</plist>
`;

const INFO = plist(`  <key>CFBundleDisplayName</key>
  <string>Novogent</string>
  <key>CFBundleExecutable</key>
  <string>$(EXECUTABLE_NAME)</string>
  <key>CFBundleIdentifier</key>
  <string>$(PRODUCT_BUNDLE_IDENTIFIER)</string>
  <key>CFBundleName</key>
  <string>$(PRODUCT_NAME)</string>
  <key>CFBundlePackageType</key>
  <string>$(PRODUCT_BUNDLE_PACKAGE_TYPE)</string>
  <key>CFBundleShortVersionString</key>
  <string>$(MARKETING_VERSION)</string>
  <key>CFBundleVersion</key>
  <string>$(CURRENT_PROJECT_VERSION)</string>
  <key>${GROUP_KEY}</key>
  <string>${GROUP}</string>
  <key>NSExtension</key>
  <dict>
    <key>NSExtensionPointIdentifier</key>
    <string>com.apple.usernotifications.service</string>
    <key>NSExtensionPrincipalClass</key>
    <string>$(PRODUCT_MODULE_NAME).NoteService</string>
  </dict>`);

const ENTITLEMENTS = plist(`  <key>keychain-access-groups</key>
  <array>
    <string>${GROUP}</string>
  </array>`);

const withExtensionFiles: ConfigPlugin = (config) =>
  withDangerousMod(config, [
    "ios",
    (result) => {
      const { projectRoot, platformProjectRoot } = result.modRequest;
      const folder = join(platformProjectRoot, EXTENSION);
      mkdirSync(folder, { recursive: true });
      for (const [file, from] of Object.entries(SOURCES))
        copyFileSync(join(projectRoot, "modules/push", from, file), join(folder, file));
      writeFileSync(join(folder, "Info.plist"), INFO);
      writeFileSync(join(folder, `${EXTENSION}.entitlements`), ENTITLEMENTS);
      return result;
    },
  ]);

const withExtensionTarget: ConfigPlugin = (config) =>
  withXcodeProject(config, (result) => {
    const project = result.modResults;
    if (project.pbxTargetByName(EXTENSION)) return result;
    // The library links the app to its extension only where these sections already exist.
    const { objects } = project.hash.project;
    objects.PBXTargetDependency ??= {};
    objects.PBXContainerItemProxy ??= {};
    const id = `${config.ios?.bundleIdentifier}.notes`;
    const target = project.addTarget(EXTENSION, "app_extension", EXTENSION, id);
    const files = Object.keys(SOURCES);
    const group = project.addPbxGroup([], EXTENSION, EXTENSION);
    project.addToPbxGroup(group.uuid, project.getFirstProject().firstProject.mainGroup);
    project.addBuildPhase([], "PBXSourcesBuildPhase", "Sources", target.uuid);
    for (const file of files) project.addSourceFile(file, { target: target.uuid }, group.uuid);
    const configurations = project.pbxXCBuildConfigurationSection();
    for (const each of Object.values<{ buildSettings?: Record<string, unknown> }>(configurations)) {
      if (each.buildSettings?.PRODUCT_NAME !== `"${EXTENSION}"`) continue;
      Object.assign(each.buildSettings, {
        CODE_SIGN_ENTITLEMENTS: `${EXTENSION}/${EXTENSION}.entitlements`,
        CODE_SIGN_STYLE: "Automatic",
        CURRENT_PROJECT_VERSION: "1",
        GENERATE_INFOPLIST_FILE: "NO",
        INFOPLIST_FILE: `${EXTENSION}/Info.plist`,
        IPHONEOS_DEPLOYMENT_TARGET: "16.4",
        MARKETING_VERSION: config.version ?? "1.0.0",
        SWIFT_VERSION: "5.0",
        TARGETED_DEVICE_FAMILY: '"1,2"',
      });
    }
    return result;
  });

const withExtension: ConfigPlugin = (config) =>
  withExtensionTarget(
    withExtensionFiles(
      withInfoPlist(
        withEntitlementsPlist(config, (result) => {
          // The first group takes what names none, such as the session, so the app's own stays first.
          const own = `$(AppIdentifierPrefix)${config.ios?.bundleIdentifier}`;
          result.modResults["keychain-access-groups"] = [own, GROUP];
          return result;
        }),
        (result) => {
          result.modResults[GROUP_KEY] = GROUP;
          if (relay) result.modResults.NovogentRelay = new URL(relay).origin;
          return result;
        },
      ),
    ),
  );

const withPush: ConfigPlugin = (config) => withExtension(withoutFirebase(config));

export default withPush;
