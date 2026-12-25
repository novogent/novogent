/** What was deleted and can still come back: the Deleted page and the notices after a delete. */
export const trash = {
  title: "Deleted",
  intro: "Bots and topics stay here for 30 days. After that they are deleted for good.",
  restoreNote:
    "A Bot comes back with its chats, memory, skills and the people who could use it. Its routines come back paused. Work another Bot took over stays there.",
  empty: "Nothing was deleted in the last 30 days.",
  loadError: "Couldn’t read what was deleted.",
  bots: "Bots",
  topics: "Topics",
  untitled: "A topic without a name",
  deletedOn: "Deleted on {{date}}",
  deletedBy: "Deleted by {{name}} on {{date}}",
  goesOn: "Goes for good on {{date}}",
  with: "With {{name}}",
  botFirst: "Restore {{name}} first. Then the topic can be restored here.",
  botFirstUnnamed: "Restore its Bot first. Then the topic can be restored here.",
  notYours: "Whoever started this topic can restore it.",
  failed: {
    unreachable:
      "Couldn’t be deleted for good: its computer didn’t answer. The server tries again.",
    busy: "Couldn’t be deleted for good: a Bot is working in it. The server tries again.",
    refused: "Couldn’t be deleted for good. The server tries again.",
  },
  restore: "Restore",
  restoreNamed: "Restore {{name}}",
  undo: "Undo",
  botRestored: "{{name}} is back. Its routines are paused.",
  topicRestored: "{{name}} is back.",
  restoreFailed: "Couldn’t restore {{name}}. It is still under Settings, Deleted.",
  purge: "Delete now",
  options: "Options for {{name}}",
  confirm: {
    title: "Delete {{name}} for good?",
    bot: "Its chats, memory, skills, settings and meeting notes are deleted now, for everyone. Nothing brings them back.",
    topic:
      "Its messages are deleted now, for everyone who reads it. Nothing brings them back. What the Bot learned from it stays in its memory.",
    cancel: "Keep it",
    confirm: "Delete for good",
  },
  purged: "{{name}} is deleted for good.",
  purgeLater: "{{name}} couldn’t be deleted for good yet. The server tries again.",
  purgeFailed: "Couldn’t delete {{name}} for good. Try again.",
} as const;
