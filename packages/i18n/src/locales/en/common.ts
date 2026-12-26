export const common = {
  retry: "Try again",
  loadFailed: "Part of this page didn’t load.",
  refreshFailed: "Couldn’t refresh. What you see may be out of date.",
  ownerOnly: "Only an owner can open this. Ask one if you need it.",
  loading: "Loading…",
  refreshing: "Loading the page again…",
  back: "Back",
  close: "Close",
  fullScreen: "Full screen",
  search: "Search",
  noMatch: "Nothing matches “{{query}}”",
  serverDays: "Days here follow the server’s clock ({{zone}}).",
  colour: {
    system: "Open the colour picker",
    label: "Custom colour, as hex or rgb",
    placeholder: "Custom, like #0ea5e9",
    invalid: "Write a colour like #0ea5e9 or rgb(14, 165, 233).",
  },
  time: {
    hour: "Hour",
    minute: "Minute",
    half: "AM or PM",
  },
  date: {
    previousMonth: "Previous month",
    nextMonth: "Next month",
  },
} as const;
