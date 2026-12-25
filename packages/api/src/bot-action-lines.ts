import type { AnyProcedure } from "@orpc/server";

import type { appRouter } from "./routers";

type AppRouter = typeof appRouter;

/** A line for each procedure of a router, in the router's own shape; a new procedure needs its line. */
type Lines<Router> = Router extends AnyProcedure
  ? string
  : { [Key in keyof Router]: Lines<Router[Key]> };

const OWN_MEMORY =
  "Once several people have accounts, a Bot does this only with the own memory of the person who asks.";

/**
 * What each area of the API holds and what each action does, in English, for the Bot that finds one
 * with `find_novogent_action`. The search reads these words, so a line says what a person would ask
 * for, not how the action works.
 */
export const ACTION_LINES: {
  [Area in keyof AppRouter]: { about: string; actions: Lines<AppRouter[Area]> };
} = {
  botAccess: {
    about: "Which person may work with which Bot, and which Bots may write to each other.",
    actions: {
      state: "Read every person's rights on every Bot and the links between Bots.",
      set: "Set what a person may do with a Bot.",
      setLink: "Let one Bot write to another, or stop it.",
      setReach: "Set whether a Bot may use its computer, accounts and files in conversations.",
      setReader: "Set whether a person may read what others write to a Bot in messaging apps.",
    },
  },
  access: {
    about: "Whether this installation lets new accounts in and needs the owner code.",
    actions: {
      status: "Read whether new people can sign up and whether the owner code is needed.",
    },
  },
  workspaces: {
    about: "Local workspaces on the same server, each with its own accounts and Bots.",
    actions: {
      list: "Show the workspaces this installation hosts.",
      create: "Create a separate workspace for the owner.",
      open: "Open another workspace in the app.",
    },
  },
  backups: {
    about:
      "The installation's backups: turn on or off, schedule, how many to keep, folder, run now, list what can be restored, restore one (the owner's recovery key comes through request_secret).",
    actions: {
      status:
        "Read whether backups are on, their schedule, the last backup and where they are kept.",
      newKey: "Make the recovery key that opens the backups.",
      turnOn: "Turn scheduled backups on and back up right away.",
      turnOff: "Turn scheduled backups off.",
      setSchedule: "Set when backups run: the backup schedule, by time and day.",
      previewSchedule: "Read the next times a backup schedule would run.",
      setKeep: "Set how many backups are kept and the most room they take.",
      setFolder: "Set a folder each backup is also copied to.",
      setS3: "Set the S3 storage each backup is also uploaded to.",
      run: "Back up now.",
      restorable: "List the backups that can be restored.",
      restore: "Restore a backup over everything this installation holds.",
      followRestore: "Read how a running restore is going, or how the last one ended.",
      upload: {
        start: "Begin sending a backup file to the server, to restore from it.",
        chunk: "Send a part of a backup file.",
        finish: "Finish sending a backup file.",
        cancel: "Stop sending a backup file.",
      },
    },
  },
  actions: {
    about: "What each Bot did: its recent tool calls.",
    actions: {
      list: "List what a Bot did lately: its tool calls and how each one ended.",
      obstacles:
        "Read what stopped the Bots in the last days: every refused or failed call by its reason, and how often it came up.",
      betweenBots: "Read what Bots asked each other and what came back, on a card or lately.",
      worked: "Read who worked when in the last day or week, and on what.",
      repeats: "List the Bots that keep making the same call without getting further.",
      stopRepeat: "Stop the reply, the routine's run or the task a Bot keeps repeating itself in.",
      closeRepeat: "Take a repeating Bot off For you and let it go on.",
    },
  },
  abilities: {
    about:
      "A Bot's skills, tools and Hermes plugins: list, turn on or off, always use a skill, write, change or remove one, turn it on for other Bots, install from the hub, set up the service a tool needs (web search, browser, video) with its keys.",
    actions: {
      skills: "List a Bot's skills (know-how), each on or off.",
      skill: "Read one skill's text, the files beside it and its version.",
      skillFile: "Read one file of a skill: a script, a reference or a template.",
      setSkill: "Turn a skill on or off for a Bot, or have the Bot always use it.",
      createSkill: "Write a new skill for a Bot, with its scripts and references.",
      saveSkill: "Change a skill's description or text, or write and remove its files.",
      removeSkill: "Remove a skill from a Bot, or a company skill from every Bot.",
      skillReaders: "Read which other Bots use a Bot's skill.",
      shareSkill: "Share a Bot's skill: turn it on for other Bots too.",
      setSkillForNewBots: "Set whether Bots made later start with a company skill.",
      skillChanges: "List the latest changes to a Bot's skills.",
      undoSkillChange: "Undo a change to a skill.",
      tools: "List a Bot's tools, each on or off, and whether each is ready.",
      toolSetup:
        "Read the services a tool can use (web search, browser, video), what each needs and which keys are secret.",
      setUpTool:
        "Set a tool's service up for a Bot: pick the service, save its settings and keys (a web search key), turn it on. A Bot whose commands run apart from the server leaves an install to an owner.",
      setTool:
        "Turn one of a Bot's tools on for its chats and routines, or off everywhere it works. The answer says whether it works on that Bot's computer (ready), still installs (settingUp; ask again) or what is missing (why). A Bot whose commands run apart from the server leaves an install to an owner.",
      hubSearch: "Search the skills hub for skills to install.",
      hubScan: "Read the security scan of a hub skill before installing it.",
      hubInstall: "Install a skill from the hub into a Bot.",
      hubInstallState: "Read how a skill's installation is going.",
      plugins: "List the plugins installed into a Bot.",
      setPlugin: "Turn an installed plugin on or off for a Bot.",
      pluginSearch: "Search the plugin catalog.",
      pluginInstall:
        "Install a plugin from the catalog into a Bot. A Bot whose commands run apart from the server leaves an install to an owner.",
      pluginInstallState: "Read how a plugin's installation is going.",
      pluginUpdates:
        "List which of a Bot's plugins have a newer version and whether they update by themselves.",
      updatePlugins:
        "Update one of a Bot's plugins, or all of them. What an update adds is accepted by a person.",
      pluginUpdateState: "Read how a plugin update is going.",
      setPluginAutoUpdate: "Turn a Bot's automatic plugin updates on or off.",
      removePlugin: "Remove a plugin from a Bot with its settings. Ask the person first.",
      pluginKeys: "List the keys a Bot's plugin needs and whether each is saved.",
      savePluginKey: "Save a key a Bot's plugin needs.",
    },
  },
  bots: {
    about:
      "Bot chats: history, stop a reply, processes, slash commands, goal control, how a busy Bot takes new messages.",
    actions: {
      list: "List the company's Bots with their names, titles and state.",
      starters: "Read the suggested first messages a Bot's chat shows.",
      history: "Read the messages of a Bot's chat or topic.",
      asked:
        "List the messages the person wrote in a chat, with the headings of the replies, newest first or before a date.",
      finds:
        "List the files, links and web pages of a chat, each with the message it stands in, newest first.",
      events: "Follow a Bot's chat live.",
      send: "Send a message to a Bot in a person's name.",
      sendVoice: "Send a voice message to a Bot in a person's name.",
      unqueue: "Take back a message that waits in a Bot's queue.",
      upload: "Attach a file to a person's next message.",
      resend: "Edit a message a person sent and run the turn again.",
      respond: "Answer an approval or a question a Bot waits on, in a person's name.",
      answers: "List the answers a person gave to Bots.",
      unanswer: "Take back an answer a person gave to a Bot.",
      editQueued: "Edit a message that waits in a Bot's queue.",
      sendQueuedNow: "Send a waiting message into the reply that runs now.",
      background: "Ask a Bot to do something in the background, in a person's name.",
      dismissBackground: "Take a background request's card away.",
      aside: "Ask a Bot a quick side question while it works.",
      react: "React to a message with an emoji, in a person's name.",
      command: "Run a slash command in a Bot's chat, in a person's name.",
      stop: "Stop the reply a Bot is writing.",
      summarize: "Summarize a Bot's chat now to make room (compact the conversation).",
      export: "Export a Bot's chat as a file: Markdown, HTML or JSON.",
      stopHelper: "Stop one helper (subagent) a Bot sent off.",
      tellHelper: "Say something to a helper (subagent) that is still at work.",
      helperSteps: "Read what a helper (subagent) of a chat did, step by step.",
      processes: "List the commands a Bot left running in the background.",
      stopProcess: "Stop a command a Bot left running.",
      commands: "List the slash commands a Bot's chat offers.",
      control: "Pause, resume or clear the goal a Bot works toward, or stop its loop.",
      askFirst: "Read whether a Bot asks before risky steps in a chat.",
      setAskFirst: "Set whether a Bot asks before risky steps in a chat.",
      setBusyInput:
        "Set what a message sent while a Bot writes does: wait in the queue, steer the reply or replace it.",
    },
  },
  topics: {
    about: "A Bot's topics (side chats): list, create, rename, archive, pin, order, icons.",
    actions: {
      list: "List a Bot's topics (side chats).",
      create:
        "Start a new topic with a Bot: the person's own, one shared with chosen `people`, or with `everyone` one that whoever may share the Bot reads, people given it later included.",
      branch: "Continue a chat in a new topic from one of its messages.",
      rename: "Rename a topic.",
      archive: "Archive a topic, or bring an archived one back.",
      remove:
        "Only a person does this, on their own device: delete a topic, which can be restored for 30 days. Archive it instead.",
      pin: "Pin a topic to the top of the list, or unpin it.",
      icons:
        "List every icon a topic can have. It is long; a Lucide name works without reading it.",
      setIcon: "Give a topic an icon by its Lucide name, or take it away.",
      order: "Put the person's pinned topics with a Bot in their order.",
    },
  },
  trash: {
    about: "Deleted Bots and topics (trash), kept 30 days: list, restore, delete for good.",
    actions: {
      list: "List the Bots and topics deleted in the last 30 days and when each goes for good.",
      restore: "Bring back (undelete) a deleted Bot or topic. A Bot's routines come back paused.",
      purge: "Only a person does this, on their own device: delete one for good now.",
    },
  },
  capabilities: {
    about: "Which Novogent modules the company's Hermes plugin provides.",
    actions: { read: "Read which Novogent modules the Hermes plugin provides." },
  },
  checkpoints: {
    about:
      "File snapshots of a Bot's chat: list them, read how the files differ now, put files back.",
    actions: {
      list: "List the file snapshots of a Bot's chat.",
      restores: "List the times files were put back in a chat.",
      diff: "Read what changed in the files since a snapshot.",
      restore: "Put files back as a snapshot holds them: undo a Bot's file changes.",
    },
  },
  connections: {
    about:
      "Connections (MCP servers) a Bot uses, such as Gmail or Notion: add, sign in, turn on or off, remove.",
    actions: {
      overview:
        "List the connections a Bot has and the ones Novogent can connect, such as Notion or Linear. Gmail, Google Calendar and Slack are in connections.apps.",
      summary: "Read how many of a Bot's connections are on and which still need a sign-in.",
      health: "Check that a Bot's connection works and list its tools.",
      connect:
        "Connect a service to a Bot, such as Notion or Linear, or sign in to it again. A connection that signs in in a browser is connected by the person on the Bot's Connections page.",
      addByAddress:
        "Add a connection to a Bot by its address (an MCP server's URL). An owner does it on their own device.",
      signIn: "Read how a connection's sign-in is going.",
      cancelSignIn: "Stop a connection's sign-in.",
      finishSignIn: "Hand a connection's sign-in answer over from its return page.",
      setEnabled: "Turn one of a Bot's connections on or off.",
      tools: "List a connection's tools and which of them a Bot gets.",
      setTools: "Choose which of a connection's tools a Bot gets.",
      prices: "Read what one use of a connection's tools costs and what they cost this month.",
      setPrices:
        "Set what one use of a connection's tool costs, in dollars or the service's credits, so it counts in the Bot's budget.",
      remove: "Remove a connection from a Bot.",
      apps: "List the everyday apps Hermes connects through Nous Research, such as Gmail, Google Calendar and Slack, and the accounts every Bot on this computer can use.",
      appTools: "List what a Bot can read, change and delete in an everyday app.",
      connectApp:
        "Sign in to an everyday app, such as Gmail or Google Calendar. An owner does it on their own device; your manage_connections tool shows them a card for it.",
      appSignIn: "Read how an everyday app's sign-in is going.",
      cancelAppSignIn: "Stop an everyday app's sign-in.",
      renameApp: "Rename an everyday app's account, in lowercase letters, digits and dashes.",
      removeApp:
        "Remove an everyday app's account from every Bot on the computer. Only a new sign-in brings it back.",
      operation: "Read a connection the Bot asked for in its chat.",
      respond:
        "Answer a connection card in a Bot's chat. An owner does it on their own device, never a Bot.",
    },
  },
  invitations: {
    about: "Invitations for new people to join the installation.",
    actions: {
      list: "List the invitations.",
      create:
        "Invite a person to Novogent: make an invitation link for a new account. A person does it on their own device, never a Bot.",
      revoke: "Revoke an invitation that was not used yet.",
      check: "Read whether an invitation link still works.",
    },
  },
  people: {
    about: "The people with an account: what each may do in the company, and closing an account.",
    actions: {
      list: "List the people with an account, their role and what they may do in the company.",
      setPermissions:
        "Let a person make Bots, use the working folder, set budgets or invite people, or stop it. An owner does it on their own device, never a Bot.",
      setOpen:
        "Close a person's account or open it again. An owner does it on their own device, never a Bot.",
    },
  },
  memory: {
    about:
      "Memory: what each Bot remembers and how it learns, and the company memory service with the facts of the company, teams, people and Bots.",
    actions: {
      service: "Read whether the company's memory service is on and which Bot keeps it.",
      summary: "Read how much memory holds for the company, its teams, people and Bots.",
      host: "Read whether the memory service can run on this machine.",
      setUpHere: "Set the company memory service up on this machine and turn it on.",
      connect: "Connect a memory service (Honcho) that runs at an address.",
      addLinkedSpace: "Link another computer's memory, to read it here.",
      removeLinkedSpace: "Stop reading a linked memory.",
      disconnect: "Turn the company memory service off.",
      setRecall: "Set how much memory each turn recalls.",
      setTeamLearning: "Set which teams learn from their Bots' conversations.",
      model: "Read the models the memory service works with, its address and its key.",
      embeddingModels: "List the embedding models memory's search can use.",
      setModel: "Set the memory service's chat model or embedding model.",
      facts: "List the facts in the memory of the company, a team, a person or a Bot.",
      endedFacts: "List the facts of a memory whose last day has passed.",
      searchFacts: "Search the facts in a memory.",
      linkedFacts: "List the facts in a linked memory.",
      linkedSearch: "Search the facts in a linked memory.",
      saveFact: `Save a fact to the memory of the company, a team, a person or a Bot. ${OWN_MEMORY}`,
      editFact: `Correct a fact in a memory. ${OWN_MEMORY}`,
      forgetFact: `Forget a fact: remove it from a memory. ${OWN_MEMORY}`,
      changes: `List the latest changes to a memory. ${OWN_MEMORY}`,
      replyNotes: "Read which replies of a chat had remembered facts or changed a memory.",
      groupReplyNotes: "Read which replies of a group had remembered facts or changed a memory.",
      replyFacts: "Read the facts behind such a note, as they stand now.",
      undoChange: `Undo a change to a memory. ${OWN_MEMORY}`,
      shareAsk: "Read the sentence a card asks a person to share.",
      answerShare: "Share the sentence of a card, or keep it to oneself.",
      shared: "List the sentences people shared into a memory, with who said each.",
      newShares: "List the shared sentences no owner has seen yet or that wait for a choice.",
      chooseShare: "Choose between a shared fact and a new sentence that contradicts it.",
      seeShares: "Mark shared sentences as seen.",
      list: "List everything a Bot remembers in its own memory.",
      edit: "Change an entry of a Bot's own memory.",
      forget: "Forget one entry of a Bot's own memory.",
      forgetAll: "Forget everything a Bot remembers: clear its memory.",
      learning: "Read how a Bot learns on its own and which learned things wait for an answer.",
      setLearning: "Set whether a Bot learns on its own and whether a person approves it first.",
      answerWrite:
        "Save or skip something a Bot wants to remember. An owner does it on their own device, never a Bot.",
    },
  },
  passwords: {
    about: "The password vault Bots sign in with: entries, sources, keys, lock and unlock.",
    actions: {
      overview: "List a Bot's saved logins, cards, addresses and password managers.",
      summary: "Read how many saved logins and keys a Bot has.",
      add: "Save a password, login, card or address for a Bot to sign in or pay with.",
      remove: "Remove a saved login, card or address from a Bot.",
      setSource: "Let a Bot read logins from a password manager, such as 1Password or Bitwarden.",
      unlock: "Unlock a password manager.",
      lock: "Lock a password manager.",
      keys: "List the API keys and tokens a Bot holds, without their values.",
      addKey: "Save a new API key or token for a Bot or for every Bot's commands.",
      replaceKey: "Replace the value of a key a Bot holds.",
      removeKey: "Remove a key a Bot holds.",
    },
  },
  channelChats: {
    about:
      "What people outside write to a Bot in messaging apps; only a person's own devices reach it.",
    actions: {
      list: "List a Bot's conversations in messaging apps.",
      read: "Read one of a Bot's conversations in a messaging app.",
      search: "Search a Bot's conversations in messaging apps.",
    },
  },
  drafts: {
    about: "Messages a person wrote and has not sent; only their own devices reach them.",
    actions: {
      get: "Read an unsent message of the person.",
      save: "Keep an unsent message of the person.",
    },
  },
  seen: {
    about: "Which conversations a person has read; only their own devices reach it.",
    actions: {
      read: "Note that the person read a conversation.",
      unread: "Mark a conversation as unread for the person.",
    },
  },
  pins: {
    about: "Pinned chat messages.",
    actions: {
      list: "List the pinned messages of a chat.",
      add: "Pin a message in a chat.",
      remove: "Unpin a message.",
    },
  },
  roster: {
    about: "The list of Bots in the apps: search the chats, and sections that group the Bots.",
    actions: {
      refresh: "Read the list of Bots again.",
      setPrimary: "Choose the Bot that opens first on a person's own home, or none.",
      search:
        "Search every Bot's chats and topics for words, also only the person's own messages, one Bot's, or a period.",
      sections: {
        create: "Make a section (folder) in the list of Bots.",
        rename: "Rename a section of the list of Bots.",
        remove: "Remove a section of the list of Bots; its Bots stay.",
        restore: "Bring a removed section back.",
        file: "Move Bots into a section of the list, or out of one.",
      },
    },
  },
  routines: {
    about:
      "Routines (scheduled jobs) of each Bot and webhooks that start them: create, change, run now, turn on or off.",
    actions: {
      list: "List one Bot's routines (scheduled jobs).",
      all: "List every Bot's routines with their next runs.",
      runs: "List a routine's runs and what each one found.",
      sentBefore: "Say how many messages a routine's last run may have sent before it failed.",
      recentRuns: "List the latest runs of all routines, or of one Bot's.",
      choices: "List the ready-made routines and where a routine's results can go.",
      create:
        "Create a routine: work a Bot does on a schedule, such as every day, every morning or each week.",
      update: "Change a routine: its instructions, schedule, time, model or where results go.",
      setCheck:
        "Set the check of a routine: a file of the working folder that runs before the Bot.",
      setReportsTo:
        "Set which Bot checks every result of a routine; null leaves only failures to the Bot above.",
      settleReport:
        "Give your verdict on a routine's run you were asked to check: accept, correct, rerun, hand over or escalate.",
      opened: "Record that a person opened a run's result; only their own app does.",
      worth: "Read whether a routine is marked as needed, and its time by hand.",
      setWorth:
        "Mark a routine as needed however quiet it is, or set the minutes its job takes a person by hand.",
      setOn: "Turn a routine on, or pause it.",
      skipWaiting:
        "Leave out the run of a routine that waits for a usage limit, an account or a sign-in, or take that back.",
      runNow: "Run a routine now.",
      startTrial:
        "Try a routine once: it reads as usual, and every message and change is held and listed.",
      trial:
        "Read how a routine's trial went: what it would have sent and changed, and its result.",
      endTrial: "Stop a routine's trial, or put its result away.",
      stop: "Stop a routine's run in progress; its schedule stays.",
      remove: "Delete a routine.",
      hook: "Read a routine's webhook: its address, events, conditions and most runs an hour.",
      calls:
        "Read what came in for a routine that a call or an event starts, and why it started nothing.",
      starts:
        "Read which ready starts a Bot has (new mail, calendar, table row) and its connections.",
      readyAccounts:
        "Read which Bots have a mail account and a calendar for the ready mail and meeting jobs.",
      previewStart:
        "Count what the last seven days would have started for a routine that waits for mail or an app.",
      saveHook:
        "Give a routine a webhook another service calls to start it, or change its events, conditions and most runs an hour.",
      setHookOn: "Turn a routine's webhook on or off.",
      tryHook: "Try a routine's webhook with a sample call, which runs the routine.",
    },
  },
  accounts: {
    about:
      "Model accounts and keys: default and helper models, sign-ins, keys, fallbacks, servers, pictures.",
    actions: {
      overview: "List the connected AI model services and the default model.",
      ways: "List the model services that can be connected and how.",
      setDefault:
        "Set the default model: the main Bot's, which new Bots start with. When it answers confirm, tell the person every warning and set confirmed only on their yes.",
      helpers: "Read which model each helper job runs on (titles, summaries, reading pictures).",
      setHelper:
        "Set the model of a helper job of every Bot, such as titles, summaries or reading pictures. When it answers confirm, tell the person every warning and set confirmed only on their yes.",
      service: "Read one model service with its keys and accounts.",
      billed:
        "List the Bots whose own model is billed per call, which stop once only plans may be used.",
      setPlanOverage: "Set what Bots on a Claude plan do once the plan is used up.",
      addKey: "Add an API key to a model service, such as OpenAI, Anthropic or OpenRouter.",
      removeCredential: "Remove a key or an account from a model service.",
      setKeyOrder: "Set how a service's keys and accounts take turns.",
      setBackups: "Set the backup (fallback) models Bots use when their own model cannot answer.",
      disconnect: "Disconnect a model service.",
      signInStart: "Start signing in to a model service with an account or a plan.",
      signInPoll: "Read how a model service's sign-in is going.",
      signInSubmit: "Finish a model service's sign-in with the code its page showed.",
      signInCancel: "Stop a model service's sign-in.",
      probeServer: "Check which models a server at an address offers.",
      saveServer:
        "Add a model server of your own by its address, such as Ollama, vLLM or LM Studio. An owner does it on their own device.",
      setPictures: "Turn making pictures (image generation) on or off for every Bot.",
    },
  },
  localModels: {
    about: "Models running on this machine: install the engine, download, use.",
    actions: {
      overview: "List the models that can run on this computer and the downloaded ones.",
      installEngine: "Install or update the engine that runs models on this computer.",
      download: "Download a local model to this computer.",
      pause: "Pause a model's download.",
      resume: "Resume a model's download.",
      cancel: "Stop a model's download.",
      remove:
        "Delete a downloaded local model. Bots set to it then answer with their backup model or not at all; ask the person first.",
      unload: "Take a local model out of memory until a Bot needs it.",
      setEngine: "Turn the engine that runs models on this computer on or off.",
      use: "Use a downloaded local model as the main Bot's model.",
    },
  },
  settings: {
    about:
      "The server, Hermes updates, the person's own appearance and picture, release notes, diagnostics.",
    actions: {
      machines: "List the company's Hermes installations on the owner's device.",
      pairMachine: "Issue a one-use code to pair a Hermes installation.",
      manageMachine: "Test, rename, pause, reconnect or revoke a Hermes installation.",
      server: "Read how the server and its Hermes are doing.",
      hermesReach: "Read whether the server reaches its Hermes.",
      repairHermes: "Repair the server's connection to Hermes.",
      hermesUpdate:
        "Read whether a newer Hermes version exists, whether this Novogent was tested with it and whether an update runs.",
      updateHermes: "Update Hermes to its newest version.",
      stopWorkForHermesUpdate: "Stop the Bots' work so a waiting Hermes update goes ahead.",
      cancelHermesUpdate: "Cancel a Hermes update that waits.",
      keepAwake: "Read whether the server keeps its computer awake.",
      setKeepAwake: "Set when the server keeps its computer awake (sleep).",
      serverLog: "Read the server's log or a Bot's Hermes log.",
      configIssues: "List what is wrong in the Bots' settings files.",
      fixProblem:
        "Repair one of those problems, which only an owner does on Settings, Server. You use hermesSettings.set.",
      leaveCodex: "Have Hermes answer for a Bot that runs in Codex.",
      securityAudit: "Read the last security audit of Hermes's packages.",
      runSecurityAudit: "Run a security audit of Hermes's packages.",
      about: "Read which version of Novogent and Hermes runs.",
      whatsNew: "Read which release notes the person has not read.",
      appearance: "Read how Novogent looks for the person: theme, text size, language, time zone.",
      clock:
        "Read the company's time zone, which weeks and new routines use, and the server's, which budget months and backups use.",
      menu: "Read the person's sidebar menu layout, revision and page IDs. Apps and views use app:<name> and view:<name> from apps.list and views.list.",
      setMenu:
        "Edit the sidebar menu only when asked. Read settings.menu first. Send its revision and ordered groups (first title null, then named groups). Omitted pages move to More. Pin app:<name> or view:<name>. A null layout restores defaults.",
      undoMenu: "Undo the person's last sidebar menu change with the revision from settings.menu.",
      setAppearance:
        "Change how Novogent looks for the person: dark mode or light theme, text size, language, time zone (`timeZone`, null for their device's), list.",
      setPicture: "Change the person's own profile picture.",
      markWhatsNew: "Mark the release notes as read.",
      diagnostics: "Write a text file about this installation for support.",
    },
  },
  updates: {
    about:
      "Updates of Novogent itself: what waits and when it installs, put a security update off, install the waiting one.",
    actions: {
      state:
        "Read which version of Novogent runs, whether a newer one waits, when it installs and how the last update ended.",
      check: "Ask for a newer version of Novogent now.",
      postpone:
        "Put the waiting security update off by a day. An urgent one waits a day at most, any other a week.",
      install: "Install the waiting version of Novogent now. The server restarts.",
      setAutomatic: "Set whether security updates install themselves.",
    },
  },
  cards: {
    about: "Cards Bots raise on the Hub: rate, postpone, done, restore.",
    actions: {
      list: "List the cards Bots raised for people on the Hub.",
      rate: "Rate a Hub card helpful or not, with a reason why not (known, not_mine or small) and a sentence.",
      postpone: "Postpone a Hub card until later, for the person alone.",
      done: "Mark a Hub card done.",
      restore: "Bring a done or postponed Hub card back.",
    },
  },
  putOff: {
    about: "What a person put off for themselves; only their own devices reach it.",
    actions: {
      list: "List what the person put off.",
      set: "Put off something that waits for the person, or take it off their list.",
      remove: "Bring back something the person put off or took off their list.",
    },
  },
  reminders: {
    about: "Messages a person asked to be reminded of; only their own devices reach them.",
    actions: {
      list: "List the person's open reminders.",
      set: "Remind the person of a message at a time.",
      move: "Move a reminder to another time.",
      done: "Close a reminder, or open it again.",
    },
  },
  colleagues: {
    about:
      "Asking several colleagues for something by a date: each has their own Bot do it and sends back what they choose.",
    actions: {
      people: "List the colleagues a person can ask, with their ids.",
      ask: "Ask several colleagues for something by a date, with what each one's own Bot would do for it.",
      sent: "List the person's requests to colleagues and who accepted, answered or declined. The answers' words stand on the Ask colleagues page, never here.",
      withdraw: "Withdraw a request to colleagues, or bring it back.",
      received: "List what colleagues asked of the person. People only.",
      accept: "Accept a colleague's request with a Bot of one's own. People only.",
      share: "Send a colleague the answer to their request. People only.",
      decline: "Decline a colleague's request. People only.",
      takeBack: "Take back an answer to a colleague's request. People only.",
    },
  },
  later: {
    about: "Messages a person wrote to be sent later; only their own devices reach them.",
    actions: {
      list: "List the person's messages that wait for their time or could not go.",
      attach: "Keep a file for a message to be sent later.",
      set: "Send a message to a chat at a time, or once its stopped Bot works again.",
      change: "Change the words or the time of a waiting message.",
      sendNow: "Send a waiting message now.",
      remove: "Take a waiting message back.",
      restore: "Bring back a waiting message the person just took back.",
    },
  },
  saved: {
    about: "Messages a person keeps to use again; only their own devices reach them.",
    actions: {
      list: "List the person's saved messages and those owners offer to everyone.",
      save: "Keep a message to use again.",
      change: "Rename or change a saved message, or offer it to everyone.",
      order: "Put the person's saved messages in an order.",
      remove: "Delete a saved message.",
    },
  },
  carryOn: {
    about:
      "A reply in a Bot's chat that a usage limit or a restart stopped halfway: whether and when the Bot goes on with it. People only.",
    actions: {
      goOn: "Have a Bot go on with a reply that stopped halfway.",
      end: "Keep a Bot from going on by itself with a reply that stopped halfway.",
    },
  },
  workPlans: {
    about: "Work handed over in several parts at once (assign_work with parts), kept as one plan.",
    actions: {
      get: "Read a plan: who does which part, where each one stands and what came of it.",
      ofCard: "Read the plan a card (task) is a part of.",
      ofStep:
        "Read the plan a Bot handed over under a title: the newest, or the one nearest to `at`.",
      stop: "Hold every open part of a plan. Finished parts stay.",
      resume: "Go on with the stopped and failed parts of a plan. Finished parts stay.",
      sendBack:
        "From your part of a plan, send an earlier part back with what is wrong; it is done again, then yours.",
    },
  },
  workKinds: {
    about:
      "Kinds of work that always take the same steps, such as draft, edit, client check, publish: each step has a Bot and an instruction.",
    actions: {
      list: "List the kinds of work with their steps.",
      save: "Set up a kind of work with its steps, or change one.",
      remove: "Take a kind of work away. What was started stays.",
      start: "Start a piece of work of a kind; each step's Bot takes it in turn.",
    },
  },
  cardChoices: {
    about:
      "Choices under your comment on a card that a person carries out with one press: done, start, cancel, give, later, pause or resume a routine.",
    actions: {
      list: "List the choices on a card, where each stands and which one was pressed.",
      offer: "Comment on a card with one to three choices under the comment.",
      press: "Press a choice; only a person's own device.",
      undo: "Take a pressed choice back; only a person's own device.",
    },
  },
  following: {
    about:
      "What a Bot looks after between chats: its open tasks, the routines that watch something and what it waits for, each matter once.",
    actions: {
      list: "List what a Bot follows, with the newest word on each matter and how often a routine looked and woke it.",
      history: "Read what happened in one matter a Bot follows, the newest first.",
    },
  },
  waits: {
    about:
      'One-time "tell me when" in a chat with you: you wait for one thing until a deadline, without a model, and go on there once.',
    actions: {
      set: "Come back to this chat at a set time, or once a web page's words, a card (task) or a person's answer is there.",
      list: "List what you wait for in a chat, and how the newest waits there ended.",
      all: "List every wait in the chats a person takes part in, for the Routines page. People only.",
      bringBack: "Have a Bot come back to a chat now. People only.",
      change: "Give a wait another deadline.",
      cancel: "End a wait, or take that back.",
    },
  },
  looks: {
    about:
      "A person's own look: you go through your connected accounts for them a few times a day and raise what needs them.",
    actions: {
      list: "Read the person's look, what it and the morning brief left out, and how they took its cards.",
      start: "Start a look; only the person's own device does.",
      stop: "End a look; only the person's own device does.",
      leaveOut:
        "Keep what you saw in a look or the morning brief and did not raise, each with its reason.",
      raise: "Raise a left out line after all; only a person's own device does.",
    },
  },
  style: {
    about:
      "How a person writes and answers mail, which you follow when you draft or answer for them. They look after it on the page /settings/writing.",
    actions: {
      get: "Read how the person writes, answers they gave before and their rules. Give the question as about, and the closest earlier answers come first.",
      page: "Read the person's own page; only their own device does.",
      save: "Write the person's own words on the page; only their own device does.",
      mailboxes: "List the mailboxes the person could learn from; only their own device does.",
      labels: "List the labels of the person's mailbox; only their own device does.",
      learn:
        "Read 30 answered conversations of the person's mailbox to learn from; only their own device does.",
      learnMore: "Read the next 30; only the person's own device does.",
      keep: "Keep or change one thing that was learned; only the person's own device does.",
      keepAll: "Keep the lines and answers that wait; only the person's own device does.",
      drop: "Delete one thing that was learned; only the person's own device does.",
      decline: "Keep that the person said not now to learning from their mail.",
      forget: "Delete everything learned from their mail; only the person's own device does.",
      addLine: "Add one line you learned from how the person rewrote your draft.",
    },
  },
  meetings: {
    about:
      "Notes of a Google Meet call, which a person has you take on your page /bots/<your id>/meetings. Only their own device starts one, and only they read the notes.",
    actions: {
      page: "Read the page; only a person's own device does.",
      card: "Read the call shown in the person's chat; only their own device does.",
      setUp: "Bring what a call needs; only an owner's own device does.",
      upcoming: "List the calls in the person's calendar; only their own device does.",
      start: "Send you to a call; only a person's own device does.",
      leave: "Take you out of a call; only the person's own device does.",
      get: "Read a call's notes and words; only the person's own device does.",
      seen: "Close the card of an ended call; only the person's own device does.",
      write: "Write the notes after they failed; only the person's own device does.",
      addTasks: "Make cards of a call's tasks; only the person's own device does.",
      forgetWords: "Delete a call's words; only the person's own device does.",
      delete: "Delete a call with its notes; only the person's own device does.",
    },
  },
  routineOffers: {
    about:
      "Routines you suggest: a card with a name, a time and your reason, which a person sets up with one press.",
    actions: {
      list: "List the suggested routines that wait for an answer, and the names people refused.",
      offer:
        "Suggest a routine for work that came back at a regular time, as a card in the chat and in For you.",
      setUp: "Set up a suggested routine; only a person's own device does.",
      decline: "Refuse a suggested routine; only a person's own device does.",
    },
  },
  repairs: {
    about:
      "What a person has to put right before Bots work on: an AI account without credit, a refused key, an ended sign-in.",
    actions: {
      list: "List what a person has to repair and the routines that wait for it.",
      checkAgain:
        "Ask an account or a connection again whether it works; what waited for it then goes on.",
      dismiss: "Take away the offer to run what failed over something that works again.",
    },
  },
  lookout: {
    about:
      "Side notes a person sees beside a Bot's chat after its longer work: the note showing, its explanation, the person's answer. People only.",
    actions: {
      current: "Read the side note that shows beside a chat.",
      open: "Open a side note's explanation.",
      explain: "Rewrite a side note's explanation.",
      answer: "Answer a side note.",
    },
  },
  templates: {
    about:
      "Ready-made templates: workspaces for personal tasks and teams, Bots (roles) and views to start from. Also a Bot shared as a template by link.",
    actions: {
      catalog:
        "List the workspace templates and Bot templates (roles): what each one is for and whom it fits.",
      role: "Read a ready-made Bot: its instructions, know-how, routines, views, accounts and when it fits.",
      company: "Read a workspace template: its team, goals, rules, routines and what they cost.",
      text: "Read the long texts of a template's part: a Bot's instructions, a skill's files, the guide to it.",
      addBot:
        "Make a Bot from a ready-made template with its know-how, routines, views and first task.",
      views: "List the ready views: pages to draw ad results, sales, stock, cash flow and more.",
      drawnView: "Read a ready view as a screen draws it.",
      addView: "Add a ready view, so every Bot can draw with it.",
      sources: "Read what of a Bot can go into a template.",
      shares: "List a Bot's template links.",
      review:
        "Find the private details in what a Bot would share: keys, addresses, numbers, folders and known names. Read it before `share`.",
      share:
        "Share a Bot as a template: make its link. Show the person every find of `review` and send what they chose for each.",
      stop: "Close a template link.",
      read: "Read the template behind a link.",
      install: "Make a Bot from a template link.",
    },
  },
  plans: {
    about:
      "The workspace plan in company/plan: a template adapted to the requested work, checked, then brought in with one yes (Bots, goals, rules, routines, skills, views).",
    actions: {
      start:
        "Start the workspace plan: write a workspace template, or an empty plan, into company/plan to adapt.",
      check:
        "Check the workspace plan after editing it: what is wrong, what changed from the template, what it costs.",
      read: "Read the workspace plan as its page shows it, and how far it is brought in.",
      text: "Read the long texts of one part of the plan.",
      placement:
        "Check each starting role's chosen installation, existing Bot and unmet requirements before applying the plan.",
      setBot: "Put a Bot of the plan on the starting team, or leave it for later.",
      apply:
        "Set up the workspace from its plan once the owner said yes: make its Bots, goals, rules, routines and first tasks.",
    },
  },
  transfer: {
    about: "The company's settings as a file, and who owns the installation.",
    actions: {
      exportSettings: "Export the company's settings as a file.",
      importSettings: "Bring a file of company settings in.",
      setOwner: "Make a person an owner (admin) of the installation, or a member again.",
      webhooksLeft: "Read which routines somebody who is no owner any more can still start.",
    },
  },
  fileVersions: {
    about:
      "Earlier versions of a file you handed over in a chat: read, open, go back to one, how much space they take.",
    actions: {
      read: "List the kept versions of a file handed over in a chat, by the id files.handedOver gives.",
      open: "Download one earlier version of a file.",
      use: "Put an earlier version back in the file's place, as its newest version.",
      forget:
        "Only a person does this, on their own device: delete a file's kept versions for good.",
      space: "Read how much space all kept versions take and may take.",
      setSpace: "Set how much space all kept versions may take, in bytes.",
    },
  },
  files: {
    about:
      "The company's working folder: list, read and write text, move, remove, restore, search.",
    actions: {
      list: "List what a folder of the working folder holds.",
      makeFolder: "Make a folder in the working folder.",
      move: "Move or rename a file or a folder.",
      remove: "Delete a file or a folder.",
      restore: "Bring a deleted file or folder back.",
      search: "Search files by name, or text files by what they say.",
      find: "Find files of a kind, the newest or the largest first.",
      locate: "Read where a file is on the server's disk.",
      measure: "Count what a download of files and folders as one zip would hold.",
      unpack: "Unpack a zip into a new folder beside it.",
      version: "Read when a file last changed and how large it is.",
      readText: "Read a text file.",
      page: "Read a web page file as the Files page draws it.",
      writeText: "Save a text file's new content.",
      history: "List the git commits that changed a file.",
      handedOver: "List the files Bots handed over in their chats.",
      upload: {
        start: "Begin sending a file to the working folder.",
        progress: "Read how a file's upload is going.",
        chunk: "Send a part of a file.",
        finish: "Finish sending a file.",
        cancel: "Stop sending a file.",
      },
      slides: "Read how the slides of a presentation file look when drawn.",
      chatVersion: "Read when a file from a chat last changed.",
      chatSlides: "Read how the slides of a presentation from a chat look when drawn.",
      sentSlides: "Draw the slides of a presentation a person holds.",
      image: "Read a picture from a chat.",
      preview: "Read the page file a reply shows.",
      deliverable: "Download a file a Bot's reply handed over.",
      attachment: "Download a file a person sent in a chat.",
      audio: "Read a voice message from a chat.",
    },
  },
  documents: {
    about:
      "Word, PDF and PowerPoint files: checking your own finished document before you hand it over, and saving a text as Word or PDF.",
    actions: {
      state: "Read whether this server can write Word files and draw slides and PDF files.",
      setUp:
        "Set up what writes Word and PDF files and draws slides: a download of several hundred megabytes.",
      save: "Save a report or a Markdown text as a Word or PDF file on a person's device.",
      look: "Look at your finished slides, Word or PDF file page by page before you hand it over: empty pages, leftover placeholder words, missing pictures, then pictures of the pages.",
      looking: "Read whether a Bot looks at its finished documents before it hands them over.",
      setLooking:
        "Turn on or off that a Bot looks at its finished documents before it hands them over.",
    },
  },
  pages: {
    about: "How the pages Bots draw in replies come out on a person's screen. People only.",
    actions: {
      drawn: "Report how a reply's page came out on a screen.",
      proof: "Take a page to draw for a Bot that checks its reply.",
      proved: "Report how a checked page came out.",
    },
  },
  botAdmin: {
    about:
      "One Bot's identity and setup: create, name, title, colour, avatar, instructions, how it answers, duplicate, delete, export.",
    actions: {
      get: "Read one Bot: its name, title, instructions, how it answers and its starters.",
      create: "Make a new Bot with its name, title, instructions and how it answers.",
      createByChat: "Make a new Bot that sets itself up by asking a person in its chat.",
      reviewCopy: "Read what a copy of a Bot brings to another computer, before it is copied.",
      reviewFile: "Read what a Bot file brings, before it is brought in.",
      duplicate: "Copy a Bot under a new name.",
      update: "Change a Bot's name, title (role), colour, avatar or picture: rename a Bot.",
      setInstructions: "Change a Bot's instructions: who it is and how it works.",
      setAnswerStyle: "Set how a Bot answers: its tone, length and rules (answer style).",
      setStarters: "Set a Bot's starters: the suggested first messages its chat shows as buttons.",
      delete:
        "Delete a Bot with its chat, memory and skills; trash.restore brings it back for 30 days. Name a successor and its routines, open cards and team go there.",
      departures: "List deleted Bots whose routines no Bot has taken over.",
      moveWork: "Move the routines, open cards and team of a deleted Bot to another Bot.",
      export: "Export a Bot as a file.",
      import: "Bring a Bot in from a file.",
      week: "Read what a Bot did this week and what it cost.",
    },
  },
  models: {
    about: "Which model each Bot uses and how hard it thinks.",
    actions: {
      options: "List the models a Bot can use, and read the one it uses.",
      set: "Change the model a Bot uses. When it answers confirm, tell the person every warning and set confirmed only on their yes.",
      source: "Read whether a Bot has a model of its own or follows its team or the workspace.",
      follow: "Have a Bot follow its team's model, or the workspace's, again.",
      team: "Read a team's model, by the member who leads the team.",
      setTeam:
        "Give a team a model, or null for the one above it; its Bots without a model of their own take it. When it answers confirm, tell the person every warning first.",
      setThinking: "Set how hard a Bot thinks (reasoning effort).",
      helpers: "Read which model a Bot's helpers work with.",
      setHelpers:
        "Give a Bot's helpers their own model, or the Bot's own again. Hermes gives no warning here, so tell the person the price first.",
      setHelpersCarryOn:
        "Let a Bot's helpers go on by themselves after a usage limit or a restart cut them off, or not. Turning it on needs a budget over the Bot.",
      pin: "Pin a model to the top of the model lists, or unpin it.",
    },
  },
  setup: {
    about:
      "Whether the installation's first setup is done, and how ready the whole installation is.",
    actions: {
      state: "Read whether the installation still needs its first model or Bot.",
      readiness:
        "Read the setup's status: how ready the whole installation is and what is missing: models, tools, memory, remote access, backups, phone, workspace, updates, messaging, voice, computer, each with the action that fixes it.",
      begin: "Start workspace setup with the main Bot for the owner's chosen purpose.",
      onboarding:
        "Read which steps of the owner's setup with the main Bot are done, skipped or open.",
      startOnboarding: "Start the owner's setup with the main Bot, or start it again.",
      markStep:
        "Mark a step of the owner's setup done or skipped, or open it again: firstWork, preferences, team, memory, safety.",
      closeOnboarding: "End the owner's setup, so that you bring none of its steps up again.",
      finishIntroduction:
        "End the introduction of the person you talk with, who came with an invitation.",
    },
  },
  mail: {
    about:
      "A Bot's own mail address, to which people of the company forward mail that becomes work. Only their own devices reach their addresses and the list of mail from others.",
    actions: {
      address:
        "Read the mail address of a Bot, whether its mailbox can be read, and from which addresses of the person a mail starts work.",
      setUp:
        "Give a Bot a mail address with a mailbox the owner has. The person types its password with request_secret. `address` is what people write to when it is not the mailbox itself.",
      turnOff: "Take a Bot's mail address away; the mailbox keeps its mail.",
      others: "List the mail to a Bot that started nothing.",
      deleteOther: "Delete a mail from that list.",
      addSender: "Send the writer of a listed mail a link that makes the address a person's.",
      mine: "List the addresses the person writes to Bots from.",
      addMine: "Send a link that confirms an address of the person's.",
      removeMine: "Remove an address of the person's.",
      confirm: "Confirm an address with the link that was sent to it.",
      notices: "List mail in the person's name that started nothing or got no answer.",
      seeNotice: "Put one of these away.",
    },
  },
  messaging: {
    about:
      "Messaging apps (Telegram, WhatsApp, Slack, Discord and every other platform Hermes offers): connect, settings, people allowed to message Bots, the gateway.",
    actions: {
      overview: "Read which messaging apps a Bot is connected to and whether messaging runs.",
      setups: "Read how linking a messaging app is going.",
      telegramStart: "Connect Telegram to a Bot with a code the person scans.",
      telegramCancel: "Stop connecting Telegram.",
      telegramLink: "Connect a Telegram bot the person already has, with its token.",
      whatsAppStart: "Link WhatsApp to a Bot with a code the person scans.",
      whatsAppCancel: "Stop linking WhatsApp.",
      check: "Check that a messaging app works for a Bot.",
      turnOff: "Disconnect a messaging app from a Bot.",
      savePlatform:
        "Connect or change another messaging app for a Bot, such as Slack, Discord, Signal or email, with its settings, or when a Bot answers in a messaging app's channels (rules). A new address needs the saved credential given again or removed.",
      startGateway: "Start a Bot's messaging.",
      restartGateway: "Restart a Bot's messaging.",
      requests: "List the people waiting for leave to message a Bot.",
      people: "List who may message a Bot and who asks to.",
      allow: "Allow a person to message a Bot. An owner does it on their own device, never a Bot.",
      dismiss: "Put a person's request to message a Bot aside.",
      revoke: "Stop a person from messaging a Bot.",
    },
  },
  computer: {
    about:
      "A Bot's own computer and screen: status, start, stop, whether its browser opens there, set up.",
    actions: {
      status: "Read whether a Bot's computer is set up and on, and who has it.",
      still: "Read a picture of a Bot's screen (screenshot).",
      start: "Start a Bot's computer.",
      stop: "Stop a Bot's computer.",
      settings: "Read whether a Bot's browser opens on its computer.",
      setBrowserOnScreen: "Set whether a Bot's browser opens on its computer's screen.",
      signIns: "List the websites a Bot's browser is signed in to.",
      signOut:
        "Sign a Bot's browser out of a website, when a person asks for it. It cannot be undone.",
      commandPlaces:
        "List where a Bot's commands can run: this machine, a container, another server.",
      setCommandPlace: "Set where a Bot's commands run: this machine, a container, another server.",
      setUp: "Set up the computer Bots work on.",
      answerSetup: "Answer the setup's question for the server's password.",
      takeOver: "Take a Bot's computer over.",
      giveBack: "Give a Bot its computer back.",
    },
  },
  notifications: {
    about: "The person's notifications: devices, per-Bot and per-routine levels, quiet hours.",
    actions: {
      overview: "Read the person's notification settings and devices.",
      register: "Turn notifications on for the device the person uses.",
      presence: "Say where the person is looking.",
      remove: "Remove one of the person's devices from notifications.",
      test: "Send a test notification to one of the person's devices.",
      setDevice: "Turn notifications on or off for one of the person's devices.",
      setProgress: "Say whether the phone the person uses shows progress on its lock screen.",
      update: "Set the person's quiet hours, or hide what notifications say.",
      setBot: "Set how much the person hears from one Bot: mute it or turn it up.",
      setBotDefault: "Set how much the person hears from every other Bot.",
      setRoutine: "Mute a routine's results for the person.",
      callPerson:
        "Call the person: ring their phone or computer inside the app to talk by voice, because they asked you to call or because something important cannot wait.",
      settleCall: "Answer or decline a call that rings.",
    },
  },
  voice: {
    about: "Voices Bots speak with and how speech is heard.",
    actions: {
      status: "Read how Bots hear and speak, and which voices there are.",
      choose: "Choose the voice every Bot speaks and hears with.",
      setUp: "Install what Hermes's own voice needs.",
      warm: "Keep a Bot's speech ready through a call.",
      words: "Read the names and terms the person taught speech-to-text.",
      setWords: "Teach speech-to-text the person's names and terms, or correct what it mishears.",
      transcribe: "Turn a recording into text.",
      live: {
        status: "Read how live voice calls with a Bot work.",
        choose: "Choose how live voice calls talk.",
        grant: "Open a live voice call.",
        release: "End a live voice call.",
      },
    },
  },
  groups: {
    about: "Group chats of several Bots: create, set up, rename, remove, approve, continue.",
    actions: {
      eligibility: "Check which Bots are offline or lack a gateway link before creating a group.",
      get: "Read who is in a group chat.",
      create: "Create a group chat of several Bots.",
      history: "Read a group chat's messages.",
      events: "Follow a group chat live.",
      attach: "Add a file to a group chat message.",
      file: "Read a file of a group chat message.",
      send: "Send a message to a group chat.",
      stop: "Stop a group chat's round.",
      continue: "Let a paused group chat go on.",
      approve: "Answer an approval a Bot asks for in a group chat.",
      retry: "Try a Bot's failed turn in a group chat again.",
      rename: "Rename a group chat.",
      setBots:
        "Change which Bots are in a group chat: give every Bot it should have, 2 to 6. Only while the group is quiet; a Bot that joins reads the last 24 messages.",
      setup: "Set who answers in a group chat, its lead and its purpose.",
      notes:
        "Read a group chat's notes, the page every member reads at each turn, with its version.",
      saveNotes:
        "Write a group chat's notes: the whole text, on the version groups.notes gave. In a group you sit in it needs nobody to ask.",
      hold: "Hold one Bot of a group chat back while the others go on: stop ends its turn, skip leaves out its next one, quiet keeps it silent until somebody names it.",
      release: "Let a Bot of a group chat take its turns again, or give a skipped one back.",
      tell: "Say something into the turn one Bot of a group chat runs now.",
      undoNotes: "Put a group chat's notes back to what they were before their last change.",
      remove: "Delete a group chat.",
    },
  },
  shared: {
    about: "Who reads a conversation several people take part in, a group chat or a shared topic.",
    actions: {
      people: "List the people who may be brought into a new conversation with these Bots.",
      addable: "List the people the host may still add to a shared conversation.",
      add: "Add people to a shared conversation its host started; they read all of it.",
      remove: "Take a person out of a shared conversation, or leave it.",
    },
  },
  hermesSettings: {
    about:
      "Any setting of a Bot's Hermes config no other action covers (compression, delegation, browser, web, checkpoints, display, time zone and the rest): list with Hermes's types and values, set one, undone from the change log.",
    actions: {
      list: "List or search the Hermes settings of a Bot with their types, values and defaults.",
      set: "Set one Hermes setting of a Bot, such as its time zone (timezone), compression or browser.",
    },
  },
  company: {
    about:
      "The company: look and logo, operating policy, change log and undo, decisions and escalations, Bot tools.",
    actions: {
      appearance: "Read the company's name, colour and logo.",
      setAppearance: "Change the company's colour.",
      setLogo: "Change the company's logo.",
      setName: "Change the company's name.",
      setTimeZone:
        "Change the company's time zone, which its weeks, reviews and new routines are on.",
      policy:
        "Read the operating policy: what Bots decide alone, the spending limit, the closed list, held messages.",
      setPolicy:
        "Read company.policy first. Send the full policy with its unchanged updatedAt to lower the spending limit, add a closed-list topic, hold messages or change advice. Only a person raises the limit, rewords what Bots decide alone or loosens the rest, on the operating policy page. On conflict, read again and reconcile the changes.",
      autonomy:
        "Read how far the company (botId and team null), a team (its lead) or a Bot decides alone: guided, standard or independent.",
      setAutonomy:
        "Set how far the company, a team or a Bot decides alone, or null to go by what stands above it. You may only make it narrower; an owner widens it on the operating policy page, the Bot's page or the organization chart.",
      initiative:
        "Read what a Bot brings up by itself: when it speaks up (asked, matters or always; null follows the company), the text whoever manages it wrote, and what it learned from the ratings of its cards.",
      setInitiative:
        "Change what a Bot brings up by itself, only the parts you give: advice (asked, matters, always or null), wishes (what to raise, what to leave out, how often, in what tone; the whole text) and learned (a Bot's own summary of the ratings of its cards). Read it first. A person who wants something for themselves alone gets a rule of their own (rules.save).",
      workPlace:
        "Read where Bots may work: only on their own computer (`one`, with no cloud browser or remote sandbox), only on the workspace's computers (`workspace`) or without a rule (`people`).",
      workPlaceEffect:
        "Only an owner reads this, on the operating policy page: what keeping Bots on their own computer would stop.",
      setWorkPlace:
        "Only an owner does this, on the operating policy page: keep Bots on their own computer or on the workspace's, or end that rule.",
      audit: "Read the change log: who changed what and when.",
      undo: "Undo a change from the change log.",
      decisions:
        "Page through the decisions, newest first, or search them, with how many are waiting and settled.",
      waiting: "List every decision and request that waits for a person.",
      decision: "Read one decision or request.",
      answer: "Answer a request a Bot brought to people.",
      sendTrust: "Read how many held messages people sent as written, changed or cancelled.",
      answerSendTrust: "Answer the suggestion to let a Bot send alone, or to hold it again.",
      explainDraft: "Say what your held message rests on and what you are not sure of.",
      answerReview: "Give verdicts on the options of a review.",
      reverse: "Reverse a decision.",
      botTools: "Read whether a Bot has the company's tools and policy.",
      joinBot: "Give a Bot the company's tools and policy.",
    },
  },
  budget: {
    about: "Budgets: the company's and each Bot's monthly limit, usage, resume a stopped Bot.",
    actions: {
      state: "Read this month's spending per Bot and model, the budgets and who is stopped.",
      usage: "Read the cost, tokens and usage over the last 7, 30 or 90 days.",
      workUsage: "Read which routines, cards, chats and groups cost the most in a period.",
      workCost:
        "Read why a routine, card, project, group or chat cost so much: runs, models, helpers.",
      set: "Set or remove a monthly budget (spending limit) of the company, a team or a Bot.",
      limits:
        "Read the limits on work, which also hold on a subscription: starts without a person in 24 hours, and tokens a day or week.",
      setLimit:
        "Limit starts without a person (of: starts) or the tokens a Bot, a team or the company uses in a day or week (of: use).",
      allowMore: "Let work that waits for a reached limit go on: half as much again for now.",
      worthALook:
        "List work that costs and nobody uses: routines that find nothing, keep failing or go unread, and Bots nobody writes to.",
      leaveWorth: "Leave such a finding alone for 30 days, or bring it back.",
      plans: "Read what the owner pays each month for each plan; no budget counts it.",
      setPlanPrice: "Set what a plan costs each month, or take the price away.",
      pauseAll: "Pause the whole company: stop every Bot's work.",
      resumeAll: "End the company-wide pause.",
      resume: "Let a Bot its budget stopped work again.",
      pauseTeam: "Pause every Bot of one team, by its lead, or let the team work again.",
      askOwner: "Ask the owners to let a stopped Bot work again; only a person's own device.",
      pleas: "List who asks the owners to let a stopped Bot work again.",
      missed: "List the routines whose time passed while their Bot was stopped.",
      leaveMissed: "Take a missed routine off that list, or all of a Bot's.",
    },
  },
  goals: {
    about: "Company goals and projects: create, change, archive.",
    actions: {
      state: "List the company's goals with their targets, progress, projects and work.",
      save: "Create a goal, or change its title, target, unit, last day or which way is better (kind).",
      mark: "Give a goal a state by hand (on track, at risk, behind) with a note, or take it off.",
      archive: "Archive (remove) a goal.",
      saveProject: "Create a project under a goal, or rename one.",
      archiveProject: "Archive (remove) a project.",
    },
  },
  data: {
    about:
      "The data (datasets, lists, records) the company relies on: where each lives, its source, the Bot that keeps it and how old it may get.",
    actions: {
      list: "List the company's data with its place, source, keeper, age and whether it is out of date.",
      save: "Put a list, table, folder or an app's records on the company's list of data, or change its keeper, source, how old it may get or whether its keeper is woken when it changes.",
      remove: "Take data off the list; the file or records stay.",
      checked: "Say that you compared data with its source and it is right as it stands.",
    },
  },
  organization: {
    about: "The organization chart: who reports to whom, people's titles and what each Bot keeps.",
    actions: {
      chart: "Read the organization chart: who reports to whom and what each Bot keeps.",
      set: "Set whom a person or a Bot reports to, a person's title, or what a Bot keeps.",
      handOver: "Hand a team to another lead.",
    },
  },
  hub: {
    about: "The Hub: cards blocked on a person and the work in progress.",
    actions: {
      board: "Read what waits for a person and what Bots work on now.",
      answerCard: "Answer a card that waits for a person, in their name.",
    },
  },
  board: {
    about: "The Kanban board: create, move, assign and edit cards (tasks).",
    actions: {
      list: "List the board's cards (tasks) by column.",
      card: "Read one card (task) with its result, comments and history.",
      create: "Create a card (task) on the board.",
      move: "Move a card to another column, put it off until a date, finish it or archive it.",
      assign: "Assign or reassign a card (task) to another Bot, or to nobody.",
      edit: "Change a card's title, what it asks for, how to handle it, what done means, who checks it or its priority.",
      changeTask:
        "Change what a running card (task) asks for: its run stops and starts again on the new words.",
      firstTime: "Say how often a Bot's work was accepted the first time this month.",
      restarts: "Name the later cards that start over when a finished card is sent back.",
      sendBack:
        "Send a finished card back to the Bot that did it, with what is wrong; later cards start over.",
      undoSendBack: "Put a card sent back, and the finished ones after it, back to done.",
      archive: "Search the archived cards (tasks), newest first.",
      changeMany: "Move, give to a Bot or archive several cards (tasks) at once.",
      undoMany: "Take back a change of several cards, except on those that changed since.",
      reportCheck:
        "Report, line by line with proof, whether a card you were given to check is done, and learn what to do next.",
      comment: "Comment on a card in a person's name.",
      link: "Make a card (task) wait until another one is done.",
      unlink: "Let a card (task) go on without one it waits for.",
      attach: "Attach a file to a card (task).",
      file: "Read a file attached to a card (task).",
      detach: "Take a file off a card (task) and delete it.",
    },
  },
  reports: {
    about: "Reports Bots publish and the weekly scorecard.",
    actions: {
      state: "List the published reports and the weekly scorecards.",
      report: "Read one report.",
      scorecard: "Read a week's scorecard of the goals.",
    },
  },
  live: {
    about: "The live stream an open app follows.",
    actions: { watch: "Follow everything live in an open app." },
  },
  devices: {
    about: "The desktop app's own link for work on its person's computer; only that app uses it.",
    actions: {
      link: "Open the desktop app's link to this workspace.",
      answer: "Answer what the workspace asked on that link.",
      allowed: "Record that the person allowed or turned off a Bot on their computer.",
      alone: "Read whether a Bot is one person's alone, which work on their computer needs.",
    },
  },
  remoteAccess: {
    about: "How people reach this installation from outside (tunnel or private network).",
    actions: {
      status: "Read how people reach Novogent from outside: its address and tunnel.",
      change:
        "Change how people reach Novogent from outside: a tunnel, a private network, a domain. An owner does it on their own device, never a Bot.",
    },
  },
  secrets: {
    about: "The cards a person types a secret on when a Bot asks with request_secret.",
    actions: {
      request: "Read what a secret card asks for.",
      submit: "Send the secret a person typed on a card.",
    },
  },
  scans: {
    about:
      "The cards a person scans a code on with their phone (linking WhatsApp or Telegram) when a Bot asks with request_scan.",
    actions: {
      request: "Read what a scan card asks for.",
      start: "Show a scan card's code.",
    },
  },
  offers: {
    about: "The cards a person applies settings on when a Bot offers them with offer_settings.",
    actions: {
      request: "Read which settings a card offers.",
      answer: "Apply or decline the settings of a card.",
    },
  },
  bringOver: {
    about:
      "What a person brings from another assistant: sort its answer into lines on their Bring over page, where they choose what is kept.",
    actions: {
      state: "Read what waits on the person's Bring over page, and what their newest import added.",
      sort: "Put lines sorted out of another assistant's answer on the person's Bring over page. Nothing is kept until they tick it there.",
      known: "Read which of the lines are remembered already.",
      keep: "Keep the lines the person ticked.",
      undo: "Take back everything the person's newest import added.",
      leave: "Drop the sorted lines without keeping any.",
    },
  },
  lessons: {
    about:
      "Teach something: what a person handed over to learn from, such as a manual, a page, a recording or the work just done, and the skills, facts and proposed rules taken from it.",
    actions: {
      start: "Hand a Bot something to learn from.",
      open: "Read what the person handed you to learn from: its sources, what matters in it, and the skills you made from the same source before.",
      keep: "Keep what you learned from a lesson, each thing with its source: skills and facts at once, rules as proposals the person ticks.",
      finish:
        "End a lesson: show the person the card with what you kept, what you left out and at most three questions.",
      get: "Read what came of one lesson.",
      difference: "Read what a lesson changed in a skill.",
      undo: "Take back one thing a lesson kept.",
      acceptRules: "Accept rules a lesson proposed.",
      taught: "Read which lesson a skill or a rule comes from, and whether its file changed since.",
    },
  },
  neverRules: {
    about:
      "What Bots never do: a kind of action, or a person they never write to, refused before the call runs whatever anybody says in a chat. You may add one when an owner says so. Only a person takes one away, on the operating policy page.",
    actions: {
      list: "List what Bots never do.",
      add: "Forbid an action or a recipient, for every Bot or for some, when an owner asks for it.",
      remove: "Take a rule away, which only a person does.",
      try: "Check whether a call like this one would be refused, and by which rule. Nothing is called.",
    },
  },
  rules: {
    about:
      "Working rules: how people want Bots to work (house style, steps, checks, formats, policies), for everyone, a team, one Bot or one person. List them, read a guide's text, save, propose or remove one.",
    actions: {
      list: "List the working rules that hold: the company's, the person's teams', yours and their own.",
      get: "Read one working rule or guide with its whole text.",
      save: "Save a working rule or guide, or change one: how the person, their team or everyone wants work done, or how one Bot works.",
      propose:
        "Propose a working rule, a change of one or its removal from a routine or a card, for a person to accept. A lesson for your own work holds at once when the person you work for manages you.",
      remove: "Remove a working rule.",
    },
  },
  views: {
    about:
      "Views for replies: HTML pages registered once that every Bot draws a reply's data with (a ```view <name> fence): list with their data's JSON Schema, read a version's page, save, remove.",
    actions: {
      list: "List the registered views and the data each one takes.",
      history: "List a view's versions.",
      version: "Read one version of a view with its page.",
      drawn: "Read a view as a screen draws it.",
      save: "Register a view, or change one: a page that draws a reply's data.",
      remove: "Remove a view.",
    },
  },
  apps: {
    about:
      "The company's own web apps, built in the working folder and opened from the rail: list them, publish a build as a new version, read what went wrong in one, remove one, read or change the records and files an app keeps, and call an app's server part.",
    actions: {
      list: "List the company's apps with their versions, icons and record collections.",
      get: "Read one app: who published it, its actions, outside addresses, files, server part and problems.",
      history: "List an app's versions.",
      audience: "Read who an app is open to.",
      asking: "What an app may spend a day on its page's model calls, and what it spent today.",
      setAskLimits: "Change what an app may spend a day on model calls, on an owner's own device.",
      setAudience: "Open an app to other people or close it, on the person's own device.",
      publish:
        "Publish an app, or a new version of one, from its folder built on the app template, or from a live page people already use.",
      restore: "Put an earlier version of an app back as its newest one.",
      remove: "Remove an app from the rail.",
      backend: "Call an app's server part, as the person you work for, to test it.",
      problems: "Read the errors people's screens met in an app's current version.",
      open: "Open an app on a person's screen.",
      call: "Run an action for an app's page on a person's screen.",
      prompt: "Send a prompt from an open app to its own Bot.",
      ask: "Answer a question an open app's page asks its Bot's model.",
      report: "Report errors an app's page met on a person's screen.",
      records: {
        list: "List the records an app keeps in one collection, such as its customers or orders.",
        get: "Read one record of an app.",
        put: "Add a record to an app's collection, or change one.",
        remove: "Remove a record from an app's collection.",
      },
      files: {
        put: "Keep a file a person put into an open app.",
        open: "Show a file kept in an app on a person's screen.",
        list: "List the files people put into an app's collection, such as receipts or contracts.",
        remove: "Remove a file from an app.",
        copy: "Copy a file kept in an app, such as a receipt's photo, into the working folder, to read or work on it.",
      },
    },
  },
  healthCheck: {
    about: "Whether the server answers.",
    actions: "Read whether the server answers.",
  },
};

/** The guide's reference a Bot reads before it runs an action that needs more than its input. */
export const READ_FIRST: Readonly<Record<string, string>> = {
  "documents.look": "references/novogent.md",
  "abilities.createSkill": "references/skills.md",
  "abilities.saveSkill": "references/skills.md",
  "abilities.shareSkill": "references/skills.md",
  "lessons.open": "references/skills.md",
  "lessons.keep": "references/skills.md",
  "lessons.finish": "references/skills.md",
  "abilities.hubInstall": "references/skills.md",
  "abilities.pluginSearch": "references/connect.md",
  "abilities.pluginInstall": "references/connect.md",
  "connections.overview": "references/connect.md",
  "connections.apps": "references/connect.md",
  "connections.connect": "references/connect.md",
  "connections.addByAddress": "references/connect.md",
  "botAdmin.create": "references/bot.md",
  "botAdmin.createByChat": "references/extend.md",
  "botAdmin.setInstructions": "references/extend.md",
  "botAdmin.setAnswerStyle": "references/bot.md",
  "botAdmin.setStarters": "references/bot.md",
  "routines.create": "references/bot.md",
  "company.setPolicy": "references/extend.md",
  "hermesSettings.set": "references/extend.md",
  "setup.readiness": "references/company.md",
  "plans.start": "references/plan.md",
  "plans.placement": "references/plan.md",
  "plans.apply": "references/plan.md",
  "templates.addBot": "references/bot.md",
  "data.save": "references/request.md",
  "rules.save": "references/rules.md",
  "rules.propose": "references/rules.md",
  "rules.remove": "references/rules.md",
  "views.save": "references/views.md",
  "apps.publish": "references/apps.md",
  "settings.setMenu": "references/settings.md",
  "models.set": "references/settings.md",
  "accounts.addKey": "references/settings.md",
  "accounts.setBackups": "references/settings.md",
  "budget.set": "references/settings.md",
  "budget.setLimit": "references/settings.md",
  "messaging.telegramStart": "references/settings.md",
  "messaging.whatsAppStart": "references/settings.md",
  "backups.turnOn": "references/settings.md",
  "backups.restore": "references/settings.md",
  "settings.updateHermes": "references/settings.md",
  "computer.setCommandPlace": "references/settings.md",
  "memory.saveFact": "references/memory.md",
  "memory.setUpHere": "references/memory.md",
  "memory.connect": "references/memory.md",
  "passwords.add": "references/trouble.md",
  "goals.save": "references/novogent.md",
};
