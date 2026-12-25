/**
 * The notes a Bot takes in a Google Meet call. `guest` and `notice` are read by everybody in the
 * call: the name the Bot shows there and what it writes in the chat before it listens.
 */
export const meetings = {
  guest: "Notes for {{company}}",
  notice:
    "Hello, I am an AI assistant of {{company}} and I take notes in this call for the person who asked me. I read Google’s captions and do not record sound or video. To have no notes taken, remove me from the call.",
  title: "Meeting notes",
  untitled: "Google Meet call",
  intro:
    "Send {{name}} to a Google Meet call you start or were invited to. Afterwards you have a summary, the decisions and the tasks here.",
  loadError: "Couldn’t load your meetings.",
  setUp: {
    title: "Get {{name}} ready for calls",
    body: "{{name}} needs Google Meet’s add-on for Hermes Agent and a browser of its own. The download takes a few minutes and costs nothing.",
    action: "Set it up",
    working: "Getting ready for calls. This takes a few minutes, and you can leave this page.",
    failed:
      "The setup didn’t finish. Check that the server has a connection and free space, then try again.",
    failedStart: "Couldn’t start the setup.",
    owner: "An owner has to set this up first. It takes one press on this page.",
  },
  unfit: {
    title: "{{name}} can’t join calls here",
    body: "Its computer, or the version of the Google Meet add-on on it, doesn’t work with this. An update of Novogent may bring it back.",
  },
  away: "{{name}}’s computer doesn’t answer right now, so it can’t join a call.",
  noRight:
    "You can read your notes here. To send {{name}} to a call, you need the right to give it work.",
  start: {
    title: "Take notes in a call",
    link: "Google Meet link",
    linkHint: "One call at a time, such as meet.google.com/abc-defg-hij",
    language: "Language spoken in the call",
    action: "Take notes",
    failed: "Couldn’t send {{name}} to the call. Try again.",
    refused: {
      link: "This isn’t the link of a Google Meet call. Copy it from the invitation or from the call itself.",
      busy: "A Bot is already in a call for somebody here. Only one call at a time has notes taken.",
      held: "{{name}} is paused, or its budget for the month is used up.",
      notReady: "{{name}} isn’t ready for calls yet. Look at this page again in a moment.",
    },
  },
  upcoming: {
    title: "From your calendar",
    footer: "Calls in the next 24 hours. Choose one, then press Take notes.",
    none: "No Google Meet call in the next 24 hours.",
    failed: "Couldn’t read your calendar.",
    connect: "Connect your Google Calendar",
    connectNote: "Then you choose a call here instead of pasting its link.",
  },
  facts: {
    title: "Before you start",
    notice:
      "{{name}} first writes in the call’s chat that it takes notes. If it can’t, it leaves and takes none.",
    enters:
      "It joins under a name that says it takes notes, and somebody in the call has to let it in. After {{minutes}} minutes at the door it leaves.",
    server: "Google Meet may turn away a server in a data center. You see it here if that happens.",
    source:
      "The notes come from Google’s own captions, so a name or a number can be wrong. No sound or video is recorded.",
    kept: "The words of the call are kept for {{days}} days, for you alone, and are then deleted. The AI service of {{name}} reads them once to write the notes.",
  },
  list: {
    title: "Your calls",
    footer:
      "Only you see them. The notes stay until you delete them or the Bot is deleted for good.",
    empty: "No call yet.",
  },
  stage: {
    starting: "Joining the call",
    waiting: "Waiting to be let in",
    joined: "Telling the people in the call",
    noting: "Taking notes",
    notingFor_one: "Taking notes for {{count}} minute",
    notingFor_other: "Taking notes for {{count}} minutes",
    writing: "Writing the notes",
    done: "The notes are ready",
    failed: "The notes weren’t written",
    empty: "Nobody spoke, so there are no notes",
    ended: "Ended",
  },
  hint: {
    waiting: "Let it in from the call. Its name there says that it takes notes.",
    captions: "Google’s captions didn’t turn on, so nothing is written down yet.",
    language: "Google’s captions stay in another language than the one you chose.",
  },
  reason: {
    nobody: "Nobody let {{name}} in within {{minutes}} minutes, so it left.",
    refused:
      "Google Meet or the host turned {{name}} away. This can happen when its computer is a server in a data center.",
    notice: "{{name}} couldn’t write in the call’s chat, so it left and took no notes.",
    over: "Everybody left the call.",
    left: "{{name}} left before the call ended.",
    removed: "Somebody removed {{name}} from the call.",
    long: "{{name}} left after {{hours}} hours, the longest it stays in a call.",
    unfit:
      "The Google Meet add-on changed, and {{name}} can no longer announce itself. It didn’t join.",
    failed: "The connection to the call was lost.",
  },
  trouble: {
    held: "{{name}} is paused, or its budget for the month is used up. The words are kept, so you can try again.",
    signedOut:
      "The AI service of {{name}} has no sign-in for this. The words are kept, so you can try again.",
    model: "The AI service of {{name}} gave no usable answer. Try again.",
    interrupted: "The computer of {{name}} didn’t answer. Try again.",
  },
  leave: "Leave now",
  leaveFailed: "{{name}} didn’t get the message. Remove it from the call yourself if it stays.",
  open: "Open the notes",
  close: "Close",
  again: "Write the notes",
  againFailed: "Couldn’t start writing. Try again.",
  loadOne: "Couldn’t load this call.",
  gone: "This call isn’t here any more.",
  summary: "Summary",
  decisions: "Decisions",
  tasks: {
    title: "Tasks",
    footer:
      "A card on the board is seen by everybody who works there. It says who took the task on.",
    nobody: "Nobody was named",
    outside: "{{who}}, not in this workspace",
    add: "Add a card",
    added: "On the board",
    all_one: "Add {{count}} card",
    all_other: "Add {{count}} cards",
    failed: "Couldn’t add the card. Try again.",
  },
  card: {
    who: "Taken on by {{name}}",
    when: "When: {{when}}",
    from: "From the notes of a call: {{title}}",
  },
  words: {
    title: "What was said",
    footer: "Kept until {{date}} for you alone. A backup made before then still holds them.",
    forget: "Delete the words",
    ask: "Delete what was said?",
    body: "The notes stay. They can’t be written again after this.",
    failed: "Couldn’t delete the words.",
  },
  delete: {
    action: "Delete this call",
    ask: "Delete this call?",
    body: "Its notes and words go for good. Cards you added stay.",
    failed: "Couldn’t delete the call.",
    done: "Call deleted",
  },
};
