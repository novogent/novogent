/** The phone app's own words. */
export const phone = {
  start: {
    signedIn: "Signed in as {{name}}",
    workspaces: "Your workspaces",
    remove: "Remove from this phone",
    connected: "{{host}} is Novogent.",
    offline: "{{host}} did not answer. Check your connection, or whether the server is on.",
    serverTooOld: {
      title: "This workspace needs an update",
      body: "{{host}} runs an older Novogent than this app works with. Its owner can update it on the web, in Settings, Server.",
    },
    appTooOld: {
      title: "This app needs an update",
      reopen: "{{host}} runs a newer Novogent and has the update. Close the app and open it again.",
      install:
        "{{host}} runs a newer Novogent than this app works with. Install the newest app, then open it again.",
    },
  },
  signIn: {
    title: "Sign in to {{host}}",
    waiting: "Sign in there and approve this code. The app signs in by itself.",
    wrongPassword: "The email or the password is wrong.",
    tooMany: "Too many attempts. Wait a minute and try again.",
    denied: "The sign-in was declined in the browser.",
    expired: "The code expired before it was approved. Try again.",
    failed: "The sign-in didn’t work. Check the connection and try again.",
  },
  pair: {
    scan: "Scan a code",
    where:
      "On a computer where you are signed in, open Settings, Sign-in and security, and show a code.",
    body: "Continue only if you just scanned a code from your own Novogent.",
    noCamera:
      "The app may not use the camera. Allow it in your phone’s settings, or enter the address.",
    unreachable: "{{host}} did not answer. Check that your phone is online and can reach it.",
    used: "This code has expired or was already used. Show a new one and scan it.",
    failed: "The sign-in didn’t work. Try again.",
  },
  lock: {
    title: "App lock",
    body: "The app asks for your face, fingerprint or passcode when you come back to it, and the app switcher hides what is on it.",
    bodyAndroid:
      "The app asks for your face, fingerprint or screen lock when you come back to it. The app switcher hides what is on it, and screenshots of the app are off.",
    noPasscode: "Set a screen lock in your phone’s settings first.",
    locked: "Novogent is locked",
    unlock: "Unlock",
    ask: "Unlock Novogent",
  },
  notFound: {
    title: "This page does not exist",
    home: "Go to the start",
  },
} as const;
