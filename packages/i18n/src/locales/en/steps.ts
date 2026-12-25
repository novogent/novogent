/** A Bot's steps in a chat: present tense while running, past tense once done, and a failure. */
export const steps = {
  command: { running: "Running a command", done: "Ran a command", failed: "Command didn’t finish" },
  read: { running: "Reading", done: "Read", failed: "Couldn’t read" },
  write: { running: "Writing", done: "Wrote", failed: "Couldn’t write" },
  edit: { running: "Editing", done: "Edited", failed: "Couldn’t edit" },
  searchFiles: {
    running: "Searching files",
    done: "Searched files",
    failed: "File search didn’t finish",
  },
  webSearch: {
    running: "Searching the web",
    done: "Searched the web",
    failed: "Web search didn’t finish",
  },
  webRead: { running: "Reading a page", done: "Read a page", failed: "Couldn’t read the page" },
  browser: {
    running: "Using the browser",
    done: "Used the browser",
    failed: "The browser didn’t finish",
  },
  look: {
    running: "Looking at a picture",
    done: "Looked at a picture",
    failed: "Couldn’t look at the picture",
  },
  image: {
    running: "Making a picture",
    done: "Made a picture",
    failed: "Couldn’t make the picture",
  },
  helpers: {
    running: "Sending helpers off",
    done: "Sent helpers off",
    failed: "Couldn’t send helpers",
  },
  plan: { running: "Planning", done: "Updated the plan", failed: "Couldn’t update the plan" },
  ask: { running: "Asking you", done: "Asked you", failed: "Couldn’t ask you" },
  memory: { running: "Remembering", done: "Remembered", failed: "Couldn’t remember it" },
  knowHow: {
    running: "Looking up how to do it",
    done: "Looked up how to do it",
    failed: "Couldn’t look it up",
  },
  skill: {
    running: "Writing down how to do it",
    done: "Wrote down how to do it",
    failed: "Couldn’t write it down",
  },
  code: { running: "Running code", done: "Ran code", failed: "Code didn’t finish" },
  chats: {
    running: "Searching earlier chats",
    done: "Searched earlier chats",
    failed: "Chat search didn’t finish",
  },
  routine: {
    running: "Setting up a routine",
    done: "Set up a routine",
    failed: "Couldn’t set up the routine",
  },
  board: {
    running: "Updating the board",
    done: "Updated the board",
    failed: "Couldn’t update the board",
  },
  audio: { running: "Recording audio", done: "Recorded audio", failed: "Couldn’t record audio" },
  message: { running: "Sending a message", done: "Sent a message", failed: "Message not sent" },
  findTool: { running: "Looking for a tool", done: "Found a tool", failed: "No tool found" },
  computer: {
    running: "Using the computer",
    done: "Used the computer",
    failed: "The computer didn’t respond",
  },
  connect: {
    running: "Checking a connection",
    done: "Checked a connection",
    failed: "Couldn’t check the connection",
  },
  takeover: {
    running: "Asking you to take over",
    done: "Asked you to take over",
    failed: "Couldn’t ask you to take over",
  },
  review: {
    running: "Asking for your review",
    done: "Asked for your review",
    failed: "Couldn’t ask for your review",
  },
  secret: {
    running: "Asking for a key or password",
    done: "Asked for a key or password",
    failed: "Couldn’t ask for the key or password",
  },
  scan: {
    running: "Asking for a code to be scanned",
    done: "Asked for a code to be scanned",
    failed: "Couldn’t ask for the code to be scanned",
  },
  settings: {
    running: "Suggesting settings",
    done: "Suggested settings",
    failed: "Couldn’t suggest the settings",
  },
  share: {
    running: "Asking whether others may know",
    done: "Asked whether others may know",
    failed: "Couldn’t ask whether others may know",
  },
  checkReply: {
    running: "Checking how the reply looks",
    done: "Checked how the reply looks",
    failed: "Couldn’t check how the reply looks",
  },
  workspace: {
    running: "Working in the workspace",
    done: "Worked in the workspace",
    failed: "Couldn’t do it in the workspace",
  },
  newBot: {
    running: "Setting up a Bot",
    done: "Set up a Bot",
    failed: "Couldn’t set up the Bot",
  },
  decision: {
    running: "Recording a decision",
    done: "Recorded a decision",
    failed: "Couldn’t record the decision",
  },
  bring: {
    running: "Bringing it to you",
    done: "Brought it to you",
    failed: "Couldn’t bring it to you",
  },
  precedent: {
    running: "Looking at earlier decisions",
    done: "Looked at earlier decisions",
    failed: "Couldn’t look at earlier decisions",
  },
  goal: {
    running: "Updating a goal",
    done: "Updated a goal",
    failed: "Couldn’t update the goal",
  },
  report: {
    running: "Publishing a report",
    done: "Published a report",
    failed: "Couldn’t publish the report",
  },
  react: {
    running: "Reacting to a message",
    done: "Reacted to a message",
    failed: "Couldn’t react to the message",
  },
  video: {
    running: "Making a video",
    done: "Made a video",
    failed: "Couldn’t make the video",
  },
  other: { running: "Working", done: "Worked on it", failed: "Didn’t finish" },
} as const;
