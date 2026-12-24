export const transfer = {
  title: "Move and hand over",
  intro: "Move this workspace to another Novogent installation or hand it over to someone else.",
  settings: {
    title: "Workspace settings",
    explain:
      "The operating policy, goals and projects, each Bot’s reporting line and what it keeps, and the budgets, in one file. Another Novogent brings it in as its owner’s changes, each in the change log with its undo. People, titles and history stay here.",
    export: "Export settings",
    exporting: "Exporting…",
    exportFailed: "Couldn’t export the settings. Try again.",
    import: "Import settings",
    importing: "Importing…",
    ownerOnly: "Only an owner takes the settings and Bots out of this workspace or brings them in.",
    notSettings: "That isn’t a Novogent settings file.",
    tooLong: "The operating policy in that file is too long for the Bots’ instructions.",
    unreachable:
      "The Bots can’t be read right now, so nothing was imported. Try again in a moment.",
    importFailed: "Couldn’t import the settings. Try again.",
    done: "Settings imported.",
    broughtIn: "Brought in: {{list}}.",
    nothing: "This workspace already has these settings.",
    match:
      "Nothing has changed yet. Choose a different Bot here for each Bot from the file. Bots with matching IDs keep their settings from the file.",
    choose: "Choose a Bot",
    notEnough:
      "There aren’t enough available Bots. Connect their computers or import the missing Bot files, then choose the settings file again.",
    cycle: "These reporting lines would create a loop. Check the Bot choices and the team chart.",
    summary: {
      policy: "the operating policy",
      goals_one: "{{count}} goal",
      goals_other: "{{count}} goals",
      projects_one: "{{count}} project",
      projects_other: "{{count}} projects",
      bots_one: "{{count}} Bot’s line and entry",
      bots_other: "{{count}} Bots’ lines and entries",
      budgets_one: "{{count}} budget",
      budgets_other: "{{count}} budgets",
    },
  },
  bots: {
    title: "Bots",
    explain:
      "Each Bot moves as its own file, with its instructions, memory, skills and routines. Keys and sign-ins stay here.",
    export: "Export",
    exportFailed: "Couldn’t export {{name}}. Try again.",
    import: "Bring in a Bot file",
  },
  owner: {
    title: "Owners",
    you: "You are an owner of this installation: you invite people, change the policy and budgets, and answer what Bots ask the owners.",
    member:
      "Owners invite people, change the policy and budgets, and answer what Bots ask the owners.",
    unknown: "The owners can’t be read right now.",
    nobody: "Invite someone first: only a person with an account can become an owner.",
    switch: "{{name}} is an owner",
    last: "The installation needs one owner.",
    made: "{{name}} is an owner now.",
    removed: "{{name}} is a member now.",
    failed: "Couldn’t change that. Try again.",
  },
  webhooks: {
    title: "Webhooks to renew",
    explain:
      "Somebody who is no longer an owner knows the secrets of these webhooks and can still start the routines. Open each one, make a new secret and paste it into the service that calls it.",
    unknown: "Can’t check which webhooks need a new secret right now.",
  },
};
