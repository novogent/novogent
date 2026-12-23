/** The phone app's own words. */
export const phone = {
  start: {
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
  notFound: {
    title: "This page does not exist",
    home: "Go to the start",
  },
} as const;
