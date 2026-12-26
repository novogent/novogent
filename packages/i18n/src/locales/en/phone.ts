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
    other:
      "This code is for another account at {{host}}. To change accounts on this phone, sign out there first.",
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
  files: {
    from: "Where from?",
    library: "Photos and videos",
    camera: "Take a photo",
    documents: "Files",
    paste: "Paste a picture",
    noPicture: "There is no picture on the clipboard.",
    noCamera: "The app may not use the camera. Allow it in your phone’s settings.",
    notRead: "That file couldn’t be read. Try again.",
    sending: "{{percent}} %",
    share: "Save or share",
    shareNamed: "Save or share {{name}}",
    openElsewhere: "Open in another app",
    noApp: "No app on this phone opens {{name}}.",
    refused: "You may not open this file.",
    options: "Filter and sort",
    seek: "Position in {{name}}",
    zoom: "Pinch or tap twice to look closer.",
  },
  push: {
    blocked:
      "Your phone blocks Novogent’s notifications. Allow them in your phone’s settings, then turn this on.",
    noPush: "This phone couldn’t sign up for notifications with Google Play. Try again later.",
    general: "You have news. Open Novogent to see it.",
    sending: "Sending your answer",
    failed: "Your answer wasn’t taken. Open Novogent to answer.",
    gone: "What this notification was about is no longer here.",
    channel: {
      requests: "Requests and decisions",
      messages: "Messages",
      calls: "Missed calls",
      routines: "Routines",
      company: "Work and budget",
    },
  },
  /** The quiet line on an Android phone while a Bot works for more than a minute. */
  progress: {
    channel: "Bots at work",
    stopping: "Stopping",
    failed: "Couldn’t stop. Open Novogent",
  },
  board: {
    choose: "Choose",
  },
  chat: {
    select: "Select text",
    selectHint: "Hold a word and drag to the last one you want.",
    emojiHint: "Type any emoji from your keyboard.",
  },
  groups: {
    link: {
      title: "This phone doesn’t know that workspace",
      body: "The link belongs to {{host}}. Add that workspace and sign in to it, then open the link again.",
    },
  },
  cards: {
    frameAsks: "Let this page go on?",
    frameOpens: "Open this address?",
    frameSends: "Send this to the Bot?",
    frameYes: "Continue",
  },
  company: {
    moveUnder: "Move under someone else",
    moved: "{{name}} reports to {{to}} now.",
    movedToTop: "{{name}} reports to nobody now.",
  },
  abilities: {
    toApp: "Going back to the app to finish signing in to {{service}}.",
    openApp: "Open the app",
    shareCode: "Save or share the code",
    codeName: "code",
    shareFailed: "The code could not be shared. Try again.",
  },
  settings: {
    textSize: "Follows the text size in your phone’s settings.",
    otherPerson: "Somebody else signed in there. Sign in as yourself.",
    passkeyInBrowser: "Opens this workspace in your phone’s browser.",
    pairAnother: "Sign another phone in without typing an address or a password.",
    sendLink: "Send the link",
    openPhoneSettings: "Open the phone’s settings",
    notifyAlways:
      "Novogent lets you know when a Bot finishes, needs you or has news from a routine, even when it’s closed.",
    notifyWhileOpen:
      "Novogent lets you know when a Bot finishes, needs you or has news from a routine, while the app is open. Once it’s closed, nothing arrives here.",
    notifyUnsupported:
      "This phone has no Google Play services, which carry notifications, so none arrive here.",
    menuHint: "Move a page or a group with its options button. Hidden pages stay in More.",
    menuEmpty: "No pages yet. Move one here with its options button.",
    menuAllShown: "All pages are in the menu.",
    moveTo: "Move to {{name}}",
    colour: {
      title: "Pick a colour",
      use: "Use this colour",
      hue: "Hue",
      saturation: "Saturation",
      brightness: "Brightness",
    },
  },
  voice: {
    micDenied:
      "The app may not use the microphone. Allow it in your phone’s settings. You can still type.",
    paused: "Something else on your phone took the sound. The call is on hold.",
    resume: "Go on with the call",
    speed: "Playback speed {{speed}}",
    tooLong: "This recording is too long to play here. Open it from Files.",
    gestures:
      "Tap to click, hold for a right click and drag to select. Two fingers scroll, and a pinch zooms.",
    whole: "Show the whole screen",
  },
  apps: {
    saves: "Save this file?",
    noMicrophone:
      "The app may not use the microphone. Allow it in your phone’s settings, then try again.",
  },
  server: {
    workspaceThere:
      "This workspace opens only on the server’s own computer. Set up remote access in its settings there to open it here.",
    copyCode: "Copy the code",
    codeCopied: "Copied",
    sendThere: "Send it to another device",
    leavingPhone:
      "This phone will lose the workspace at {{address}}. Afterwards, open it here at {{next}}.",
    leavingPhoneThere:
      "This phone will lose the workspace. Afterwards it opens only on the server’s own computer, at http://localhost:{{port}}.",
    elsewhere: "Novogent is moving to a new address. Open it there in a moment.",
    onlyThere: "Novogent now opens only on the server’s own computer. Use this address there.",
    notThereYet: "Nothing answers at the new address from this phone yet. Try again in a moment.",
  },
  notFound: {
    title: "This page does not exist",
    home: "Go to the start",
  },
} as const;
