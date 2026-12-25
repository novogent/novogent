/**
 * The words of the `novogent` command: the installer (`onboard`), its machine and Hermes checks,
 * and the commands that run an installation. A terminal shows them, so they carry no markup.
 */
export const installer = {
  common: {
    yes: "yes",
    no: "no",
    cancelled:
      "Stopped. The steps already finished stay as they are; run the command again to go on.",
    needsAnswer:
      'No answer for "{{question}}". Run the command in a terminal, or give the answer as an option (novogent help).',
  },
  companion: {
    title: "Connect Hermes to an existing workspace",
    origin:
      "Enter the workspace’s HTTPS address. On the server itself you can use http://127.0.0.1 with the server port.",
    name: "Name the Hermes installation on this computer. Use the same name to reconnect it.",
    invalidName:
      "Use 1–32 lowercase letters a to z, digits or hyphens. Start with a letter or digit.",
    invalidOrigin: "Enter the workspace address alone. A remote connection requires HTTPS.",
    secret: "Enter the one-time pairing code from Settings > Server in your workspace.",
    code: "Enter the complete pairing code.",
    restore: "Restore a lost Hermes installation from a workspace backup on this computer?",
    renewCode:
      "In Settings > Server, renew the code for the lost installation and enter it here. The code identifies the workspace.",
    backupFile: "Enter the full path to the owner’s .age backup on this computer.",
    invalidFile: "Enter the full path to an existing .age file.",
    installation: "Copy the lost installation’s ID from Settings > Server and enter it here.",
    invalidInstallation: "Enter the full installation ID, including the hyphens.",
    restoring: "Restoring the selected Hermes installation",
    restoreFailed:
      "Couldn’t restore this installation. Check the backup, workspace and installation ID. Use a new name to change the target.",
    incomplete:
      "This folder already contains data. To restore the backup, start again with an unused name.",
    retry:
      "This installation is waiting for pairing. Open the installer, use the same name and workspace address, and renew the code for this installation in Settings > Server.",
    foreign: "This name belongs to another workspace. Choose a new name.",
    busy: "This Hermes installation is already being paired or maintained. Wait for it to finish.",
    protected:
      "This folder contains separate Hermes installations. Remove Novogent without deleting its data.",
    options:
      "You can maintain this connection without updating Hermes or deleting its data. Omit --hermes and --purge.",
    missing:
      "No paired installation was found under that name. Check the name or pair Hermes again.",
    incompatible:
      "This installation needs Hermes {{min}} or later and its gateway client. Check the installed version on this computer.",
    working:
      "Couldn’t confirm that the Bots are idle. Check Hermes and wait for any active work to finish.",
    older:
      "This package is older than the installed version. Use rollback with the same installation name.",
    affected: "This change affects {{bots}} on {{name}}.",
    maintained: "{{name}} reconnected to the workspace on Novogent {{version}}.",
    removed:
      "Connection service and installed versions removed. The Hermes home, pairing and workspace are intact.",
    maintenanceFailed:
      "Maintenance failed. Check this installation’s files and workspace connection before trying again.",
    recovered: "The previous version was restored. Run the command again to retry the change.",
    recoveryFailed:
      "Recovery could not finish. Check Hermes and the workspace connection, then run repair with the same name.",
    unavailable: "This computer cannot run a background service.",
    pairing: "Checking the workspace and Hermes installation",
    failed:
      "Couldn’t verify the connection. Check the address and get a new code from the workspace owner.",
    done: "Hermes is paired. Check the status of the access checks in Settings > Server.",
  },
  help: {
    companion: "Connect a separate Hermes installation to an existing workspace",
    usage: "Usage: novogent <command> [options]",
    onboard: "Install Novogent on this machine, or run the installation again",
    doctor: "Check this machine, its Hermes and the installation without changing anything",
    repair: "Find Hermes again and fix what keeps Novogent from reaching it",
    status: "Show the installation and whether it answers",
    control: "Start, stop or restart the server (and its tunnel)",
    logs: "Show the server's output; -f keeps following it, --tunnel shows the tunnel's",
    update:
      "Install this version and restart; updates Hermes first when this version needs it, or with --hermes",
    updateCheck:
      "Try the update on a copy of the data and say what it would do; the running version stays as it is",
    rollback: "Go back to the version installed before this one",
    connect: "Change how people reach Novogent",
    quick: "Open a temporary public address with no Cloudflare account, until Ctrl+C",
    serve: "Run the server in this terminal (the service runs this)",
    uninstall: "Remove the services and installed versions; --purge deletes the data too",
    backup: "Back the whole installation up now, as a scheduled backup does",
    restore: "Put a backup in place of this installation's data, asking for its recovery key",
    options: "Options:",
    home: "The installation's folder (~/.novogent by default)",
    lang: "The language of these messages",
    yes: "Ask nothing and take each question's default",
    access: "How people reach Novogent, without asking",
    memory: "Prepare memory's Honcho in Docker, or not, without asking",
  },
  system: {
    title: "This machine",
    checking: "Checking this machine",
    checked: "Machine checked",
    lowMemory: "This machine has less than 2 GB of memory. Bots may run slowly or stop.",
    lowDisk: "Less than 5 GB of disk is free.",
    inContainer:
      "This looks like a container. In a container, the Novogent image (deploy/docker) is the simpler way.",
  },
  node: {
    looking: "Finding the Node that runs Novogent's server",
    hermes: "Node {{version}} from Hermes",
    system: "Node {{version}} on this computer ({{path}})",
    installing: "Asking Hermes to install its Node",
    installFailed: "Hermes could not install its Node (exit {{code}}).",
    missing:
      "Neither Hermes nor this computer has Node {{min}} or newer, and Hermes could not install it.",
  },
  report: {
    os: "{{name}} ({{arch}})",
    memory: "Memory: {{free}} GB free of {{total}} GB",
    disk: "Disk: {{free}} GB free",
    service: "Background services: {{manager}}",
    serviceNone: "No background service manager; Novogent runs only while a terminal keeps it open",
    linger:
      "Services of {{user}} stop at sign-out. To keep Novogent running, run once: sudo loginctl enable-linger {{user}}",
    container: "Running inside a container",
    root: "Running as root. A normal user account is safer for Bots.",
    tools: "Found: {{tools}}",
    hermesNone: "No Hermes on this machine",
    hermesWsl:
      "A Hermes is installed inside Linux on this computer (WSL): {{path}}. Novogent needs one on Windows itself. To bring its agents over, run hermes backup in Linux, and once Hermes is installed on Windows, run hermes import there with the file it made.",
    hermesBroken: "does not run: {{error}}",
    hermesMethod: "installed with {{method}} in {{dir}}",
    hermesOld: "older than {{min}}, the oldest Hermes Novogent works with",
    hermesNoClient: "this Hermes has no gateway client for Node; update it",
    hermesDesktop: "Hermes's desktop app is installed: {{path}}",
    hermesContainer: "A Hermes container is running: {{name}}",
    homeMissing: "{{path}} does not exist yet",
    home: "{{path}}",
    homeProfiles_one: "{{count}} agent: {{names}}",
    homeProfiles_other: "{{count}} agents: {{names}}",
    homeModel: "Model: {{model}} ({{provider}})",
    homeNoModel: "No model chosen yet",
    homeGatewayUp: "Gateway running (v{{version}})",
    homeGatewayDown: "Gateway not running",
    homePluginOn: "Novogent's plugin is on ({{target}})",
    homePluginOff: "Novogent's plugin is linked but off ({{target}})",
    homeBotMode: "Already holds Novogent's Bots",
  },
  hermes: {
    title: "Hermes",
    looking: "Looking for Hermes",
    shared:
      "Stopped because changing Hermes could interrupt work on {{names}}. Check which installations share Hermes before updating or repairing it.",
    unknown: "an unidentified local installation",
    found_one: "Found {{count}} Hermes",
    found_other: "Found {{count}} Hermes installs",
    oldQuestion: "Hermes {{version}} is older than {{min}}. What should happen?",
    update: "Update this Hermes",
    install: "Install a new Hermes with its official installer",
    folder: "It is in another folder",
    folderQuestion: "Which folder is your Hermes in?",
    folderEmpty: "This folder holds no Hermes. Choose the one with Hermes's config.yaml in it.",
    folderTaken:
      "This folder belongs to a Novogent installed on this computer. Choose another folder.",
    folderNoProgram:
      "This folder holds a Hermes's agents, but not the program that runs them. Choose another folder. To keep these agents, cancel, start again, install a new Hermes, and name this folder when asked where the Bots live.",
    stop: "Stop here",
    stopHint: "Install Hermes yourself, then run this again",
    missingQuestion: "This machine has no Hermes Novogent can use. Install it now?",
    namedBroken:
      "The Hermes chosen for Novogent does not run ({{bin}}: {{problem}}). Nothing was changed. Repair that Hermes or choose another, then run this again.",
    namedNoClient:
      "The Hermes chosen for Novogent ({{bin}}) has no gateway client for Novogent. Nothing was changed. Update that Hermes or choose another, then run this again.",
    stopped: "Stopped. Install Hermes ({{url}}), then run novogent onboard again.",
    stopped_app: "Stopped. Install Hermes ({{url}}), then install Novogent on this computer again.",
    updating: "Updating Hermes with its own updater",
    updateFailed: "Hermes's update ended with code {{code}}.",
    installing: "Running Hermes's installer ({{url}})",
    installFailed: "Hermes's installer ended with code {{code}}.",
    installerChanged:
      "The download of Hermes's installer is not what Novogent expects ({{url}}). Nothing ran.",
    installerUnreachable:
      "Hermes's installer could not be downloaded ({{url}}). Nothing ran. Check this computer's internet connection.",
    retry: "Try again",
    installed: "Hermes installed",
    notSettled:
      "Still no Hermes Novogent can use after installing and updating. See novogent doctor.",
    notSettled_app:
      "Still no Hermes Novogent can use after installing and updating. See Check this computer, under This computer's Novogent in the menu.",
    preparing: "Preparing the workspace's Hermes",
    prepared: "Hermes ready",
  },
  home: {
    title: "Hermes homes",
    question: "Where should the workspace's Bots live?",
    separate: "In a Hermes home of their own (recommended)",
    separateHint: "{{path}}; your own Hermes stays as it is",
    existing: "In your Hermes",
    existingHint_one: "{{path}}; its {{count}} agent becomes a Bot",
    existingHint_other: "{{path}}; its {{count}} agents become Bots",
    existingNew: "{{path}}, created now",
    folder: "In a Hermes in another folder",
    sharedGateway: "Your Hermes's gateway is running; Novogent uses it too.",
  },
  workspace: {
    question: "Folder for Bot files and projects",
    absolute: "Give a full path: starting with /, or with a drive letter on Windows.",
    inRepository:
      "{{repository}} is a git repository. Bots working inside it would treat it as their project.",
  },
  port: {
    invalid: "{{port}} is not a port number (1 to 65535).",
    moved: "Port {{from}} is taken; Novogent uses {{to}}.",
    busy: "Another program is using port {{port}}.",
  },
  access: {
    question: "How will people reach Novogent?",
    addressUsed: "Another workspace uses this address. Choose a different hostname.",
    invalidHostname: "Give a host name such as novogent.example.com, without https://.",
    local: {
      label: "Only this computer",
      hint: "http://localhost; add a way from elsewhere any time in Settings, Remote access, or with novogent connect",
      hint_app:
        "http://localhost; add a way from elsewhere any time under This computer's Novogent in the menu",
    },
    lan: {
      label: "Local network",
      hint: "Phones on the same network open {{address}}",
      none: "This machine has no local network address.",
      passkeys:
        "Browsers allow passkeys and notifications only over HTTPS or on localhost. On a local network address, sign in with a password.",
    },
    cloudflare: {
      label: "Cloudflare Tunnel (recommended from elsewhere)",
      hint: "A fixed https address on your domain with no open port; needs a Cloudflare account with the domain on it",
      hostname: "Address on your domain",
      downloading: "Downloading cloudflared",
      downloaded: "cloudflared downloaded",
      needsLogin:
        "Signing in to Cloudflare needs a browser. Run novogent connect in a terminal, or choose the token way (cloudflare-token).",
      loginNote:
        "A Cloudflare page opens in the browser: sign in, choose the domain and approve. If no browser opens, open the link cloudflared prints.",
      loginFailed: "The Cloudflare sign-in did not finish.",
      downloadFailed: "cloudflared could not be downloaded.",
      creating: "Setting up the tunnel",
      tunnelFailed: "The tunnel could not be set up.",
      routing: "Pointing the address at the tunnel",
      recordExists: "{{host}} already points somewhere. Point it at this tunnel instead?",
      routeFailed: "The DNS record could not be created.",
    },
    cloudflareToken: {
      label: "Cloudflare Tunnel with a token",
      hint: "Create the tunnel in Cloudflare's dashboard and paste its token; needs no browser here",
      steps:
        "1. In Cloudflare's dashboard: Zero Trust > Networks > Tunnels > Create a tunnel (Cloudflared).\n2. Add a public hostname and set its service to {{service}}\n3. Copy the token from the install command shown there (the long text after --token).",
      token: "Tunnel token",
      invalid: "That does not look like a tunnel token.",
    },
    tailscale: {
      label: "Tailscale (private network)",
      ready: "Your devices on the tailnet open https://{{name}}",
      stopped: "Tailscale is installed but not connected. Run tailscale up first.",
      missing: "Tailscale is not installed (tailscale.com/download).",
      serving: "Turning on the tailnet address",
      serveFailed:
        "tailscale serve failed. HTTPS may need turning on for the tailnet in Tailscale's admin console, and without sudo Tailscale needs once: sudo tailscale set --operator=$USER",
    },
    proxy: {
      address: "The proxy machine's IP address (Novogent believes only it about who is visiting)",
      invalidAddress: "Give an IP address, such as 192.168.1.10.",
      label: "My own domain and reverse proxy",
      hint: "Caddy, nginx, Traefik or another proxy in front of this machine",
      url: "The address people open",
      invalid: "Give a full address, such as https://novogent.example.com.",
      remote:
        "Does the proxy run on another machine? Then Novogent listens on the network, not only on this machine.",
      snippet: "Proxy settings (also saved in {{folder}})",
    },
  },
  app: {
    installing: "Installing Novogent",
    installed: "Novogent {{folder}} installed",
  },
  plugin: {
    enabling: "Turning on Novogent's Hermes plugin",
    enabled: "Plugin on",
    keptFolder: "Plugin folder left as it is",
    keptFolderNote:
      "Hermes already has a plugins/novogent folder of its own, so it was left as it is. Remove it and run this again to use this version's plugin.",
    reloading: "Loading the new plugin into Hermes",
    reloaded_one: "Hermes runs the new plugin for {{count}} Bot",
    reloaded_other: "Hermes runs the new plugin for {{count}} Bots",
    noGateway: "Hermes's gateway is not running; it loads the new plugin when it starts",
    notReloaded: "Hermes kept the previous plugin",
    reloadFailed:
      "Hermes keeps the previous plugin for {{bots}} until its gateway restarts (hermes gateway restart).",
    reloadFailed_app:
      "Hermes keeps the previous plugin for {{bots}} until its gateway restarts, for example when this computer restarts.",
  },
  gateway: {
    installing: "Setting up Hermes's gateway as a service",
    installed: "Hermes's gateway service ready",
    failed:
      "Hermes's gateway service could not be set up; Novogent's server starts the gateway when it needs it",
    stopping: "Stopping Hermes's gateway for Novogent's Bots",
    stopped: "Hermes's gateway stopped",
    notStopped: "Hermes's gateway did not stop; its Bots keep working until it ends",
    checking: "Checking that Novogent reaches Hermes",
    reachable: "Novogent reaches Hermes",
    unreachable: "Novogent can't reach Hermes",
    reasonTitle: "What Hermes says",
    repairLater:
      "The Bots can't answer until Novogent reaches Hermes. Once the cause above is settled, novogent repair checks and fixes the connection.",
    repairLater_app:
      "The Bots can't answer until Novogent reaches Hermes. Once the cause above is settled, Repair the connection to Hermes, under This computer's Novogent in the menu, checks and fixes it.",
  },
  service: {
    installing: "Setting up the background service",
    installed: "Service ready ({{manager}})",
    starting: "Starting Novogent",
    started: "Novogent started",
    unavailable: "This machine has no background service manager; start Novogent yourself.",
    linger:
      "Services of {{user}} stop at sign-out. To keep Novogent running, run once: sudo loginctl enable-linger {{user}}",
    lingerOn: "Novogent keeps running after you sign out",
    runYourself: "Start Novogent with",
  },
  health: {
    waiting: "Waiting for the server to answer",
    up: "The server answers (v{{version}})",
    timeout: "The server did not answer within 90 seconds",
    failed: "Novogent did not start.",
    logsTitle: "See why with",
  },
  done: {
    title: "Novogent is ready",
    open: "Open {{url}}",
    addresses: "It also answers at:",
    ownerLink: "Create the workspace's owner account at this link; it carries the setup code:",
    ownerCode: "Setup code, if you type the address yourself: {{code}}",
    model: "Then the app asks for a model account, and the first Bot waits in its chat.",
    connectLater: "To reach it from a phone or from elsewhere: novogent connect",
    outro: "Done.",
  },
  onboard: {
    title: "Novogent {{version}}",
    again:
      "Novogent {{version}} is already installed in {{home}}. This run keeps the workspace's data and changes only what you choose.",
    applying: "Installing",
    stopped: "Installation stopped.",
  },
  doctor: {
    title: "Novogent check",
    noInstall: "Novogent is not installed in {{home}} yet (novogent onboard).",
    noInstall_app: "Novogent is not installed in {{home}} yet.",
    done: "Check finished; nothing was changed.",
  },
  status: {
    title: "Installation",
    version: "Version {{version}} ({{root}})",
    address: "Address: {{url}}",
    access: "Reached through: {{kind}}",
    workspace: "Work folder: {{path}}",
    hermes: "Hermes: {{bin}}, home {{home}}",
    server: "Server service: {{state}}",
    tunnel: "Tunnel service: {{state}}",
    noService: "No background service; started by hand",
    up: "Answers (v{{version}})",
    down: "Does not answer",
    ownerLink: "Owner sign-up (until the first account): {{link}}",
    memory: "Memory (Honcho): {{url}}, {{state}}",
    memoryUp: "running",
    memoryDown: "stopped",
    memoryUnknown: "Docker doesn't answer",
    kinds: {
      local: "this computer only",
      lan: "local network",
      cloudflare: "Cloudflare Tunnel",
      "cloudflare-token": "Cloudflare Tunnel with a token",
      tailscale: "Tailscale",
      proxy: "own domain and reverse proxy",
    },
  },
  manage: {
    notInstalled: "Novogent is not installed in {{home}} (novogent onboard).",
    notInstalled_app: "Novogent is not installed in {{home}}.",
    noService: "This installation has no background service; run it with novogent serve.",
    noService_app:
      "This installation runs without a background service, so the app cannot start or stop it.",
    started: "Started",
    stopped: "Stopped",
    restarted: "Restarted",
    restartYourself: "Restart the running novogent serve to use the new version.",
    restartYourself_app: "Restart Novogent where it runs to use the new version.",
  },
  memory: {
    ask: "Set up memory on this computer? Novogent downloads Honcho, the memory service, in Docker now, and starts it once you pick memory's models in the app.",
    preparing: "Downloading memory's Honcho (the first time takes a few minutes)",
    prepared: "Memory's Honcho is downloaded",
    turnOn:
      "To turn memory on, pick memory's models in the app under Settings, Memory, then Set up memory.",
    elsewhere:
      "Memory runs on Honcho. Novogent sets it up itself on Linux and macOS; here, connect a Honcho you run in the app under Settings, Memory.",
    docker: {
      missing:
        "Memory runs on Honcho in Docker, which this computer doesn't have. Install Docker with Compose, then set memory up in the app under Settings, Memory.",
      stopped:
        "Memory runs on Honcho in Docker, which isn't running. Start Docker, then set memory up in the app under Settings, Memory.",
      denied:
        "Memory runs on Honcho in Docker, which refuses this user. Add the user to the docker group, then set memory up in the app under Settings, Memory.",
    },
    problems: {
      unsupported: "Novogent sets memory's Honcho up itself only on Linux and macOS.",
      noDocker: "Docker with Compose is missing.",
      dockerStopped: "Docker isn't running.",
      dockerDenied: "Docker refuses this user.",
      portsBusy: "Another program holds the ports memory's Honcho takes.",
      download: "Memory's Honcho couldn't be downloaded; Settings, Memory in the app tries again.",
      start: "Memory's Honcho didn't start.",
      timeout: "Memory's Honcho didn't answer in time.",
      database: "Memory's database couldn't be read or written.",
    },
    failed: "Memory's Honcho couldn't be prepared; Settings, Memory in the app tries again.",
    updating: "Updating memory's Honcho",
    updated: "Memory's Honcho is up to date",
    updateFailed: "Memory's Honcho wasn't updated",
    updateFailedNote:
      "Memory's Honcho keeps running on its earlier version. Check that Docker runs, then update again.",
  },
  update: {
    title: "Updating Novogent",
    done: "Updated.",
    same: "Novogent {{version}} already runs this build.",
    older:
      "This package carries {{version}}, older than the installed {{installed}}. Go back to an earlier version with novogent rollback.",
    older_app:
      "This app carries {{version}}, older than the installed {{installed}}. Go back to an earlier version with Go back to the previous version, under This computer's Novogent in the menu.",
    busy: "A backup or a restore is running. Update once it ends.",
    checkTitle: "Checking the update to Novogent {{version}}",
    checkInstalled: "The new version's packages install",
    checkBefore: "Before you update",
    checkOneWay:
      "This update gives Bots new identities, and novogent rollback cannot undo it once it has succeeded. Take a copy of this computer's disk first.",
    checkHermes: "The update also brings Hermes to its newest version, which cannot be taken back.",
    checkUntried:
      "The check cannot try the start of the new version. If it does not start, the update puts this version back.",
    checkDone:
      "The update passes on a copy of your data. Nothing changed: Novogent {{version}} kept running. Run novogent update to install it.",
    checkFailed: "The update would stop here. Nothing changed: Novogent {{version}} kept running.",
    diskFilled:
      "The disk filled up while memory's database was being saved. Free some space, then update again.",
    noRoom: "The update needs {{needed}} free on this disk, and it has {{free}}.",
    hermesNeeded:
      "This version needs Hermes {{min}} or newer, and {{version}} is installed. Hermes is updated once the new version has been tried on a copy of your data.",
    hermesOld:
      "Hermes is still at {{version}}, and this version of Novogent needs {{min}} or newer. Novogent was not changed. Update Hermes, then update Novogent again.",
    hermesUntested:
      "This version of Novogent has not been tested with Hermes {{version}} yet; the newest tested is {{tested}}. Settings, Server shows whether a part of Novogent is affected.",
    stopping: "Stopping the server",
    stopped: "Server stopped",
    saving: "Saving the database as it is",
    saved: "Database saved in {{file}}",
    savingMemory: "Saving memory's database",
    memorySaved: "Memory's database saved in {{file}}",
    memoryNotSaved:
      "Memory's database could not be saved, so memory keeps its current version this time.",
    memoryKept: "Memory keeps its current version, since its database could not be saved first.",
    trying: "Trying the new version's database changes on a copy",
    tried_one: "{{count}} database change applies cleanly",
    tried_other: "{{count}} database changes apply cleanly",
    noChanges: "This version changes nothing in the database",
    transferring: "Verifying Bot identities and workspace records",
    transferred: "Workspace records and Bot bindings verified",
    incompatible: "This build cannot open all the workspaces. Choose a build that supports them.",
    protected:
      "This installation holds additional workspaces. Uninstall without deleting their data.",
    savedTransfer:
      "A previous database for this build already exists. Its recovery files were preserved.",
    uncertain:
      "Some records could not be verified. Use the original Hermes installation, Bot history and workspace.",
    unverified: {
      home: "{{subject}} is not what this installation was set up with. Put the original Hermes home, plugin link and workspace back, then update again.",
      renamed:
        "The Bot {{subject}} had another name before, so its earlier records cannot be told apart from another Bot's.",
      older:
        "{{subject}} is older than the Bot of that name, so it may belong to an earlier one. A copied or restored Hermes home also looks newer than its records.",
      history:
        "The actions recorded for the Bot {{subject}} are in another Bot's history, so they may belong to that one.",
      folder: "{{subject}} is a link. Put the folder itself there, then update again.",
      database: "The database is not one a released version wrote ({{subject}}).",
      record: "This record could not be read: {{subject}}.",
      changed: "{{subject}} changed while the update ran. Update again.",
    },
    deletedBots:
      "The records and files of deleted Bots were kept under their own identity: {{names}}.",
    severalPeople:
      "Each person now has their own chats. The first owner keeps the chats so far, and every other account may talk with every Bot and give it work. Change this in Settings, People.",
    unclaimed_one:
      "Nothing shows who set {{count}} routine or card, so it only reads for now. Open it and save it to have it act for you.",
    unclaimed_other:
      "Nothing shows who set {{count}} routines and cards, so they only read for now. Open each one and save it to have it act for you.",
    trialFailed: "The new version's database changes failed on the copy",
    stoppedBy: "What stopped the update",
    unchanged: "Nothing changed: Novogent {{version}} runs again, with its data as it was.",
    stillDown:
      "Nothing changed, but Novogent {{version}} did not answer when it started again. See why with novogent logs.",
    stillDown_app:
      "Nothing changed, but Novogent {{version}} did not answer when it started again. See why in Server output, under This computer's Novogent in the menu.",
    waiting: "Waiting for Novogent {{version}} to answer",
    noAnswer: "Novogent {{version}} did not answer",
    didNotStart: "Novogent {{version}} did not start.",
    serverOutput: "The server's last output:",
    reverting: "Going back to {{version}}, with the database as it was before the update",
    reverted:
      "Novogent {{version}} runs again, with its data as it was before the update. The update was not applied.",
    revertFailed:
      "Novogent {{version}} did not start either. The database as it was before the update is in {{file}}. See why with novogent logs.",
    revertFailed_app:
      "Novogent {{version}} did not start either. The database as it was before the update is in {{file}}. See why in Server output, under This computer's Novogent in the menu.",
    cannotRevert: "There is no earlier version to go back to. See why with novogent logs.",
    cannotRevert_app:
      "There is no earlier version to go back to. See why in Server output, under This computer's Novogent in the menu.",
  },
  connect: {
    title: "How people reach Novogent",
    address: "The new address",
    done: "People reach Novogent at {{url}}.",
  },
  quick: {
    starting: "Opening a temporary address",
    ready: "Temporary address (until Ctrl+C)",
    temporary:
      "Anyone with this address reaches the sign-in page. It changes on every run; for a fixed one, use novogent connect.",
    closed: "The temporary address is closed.",
  },
  backup: {
    title: "Backing Novogent up",
    off: "Backups have no recovery key yet. Turn them on in the app under Settings, Backups; it shows the key once.",
    steps: {
      hermes:
        "Backing Hermes up: every Bot, its conversations, memory, skills, routines and sign-ins",
      database: "Backing up Novogent's database and secrets",
      memory: "Backing up memory's database",
      archive: "Encrypting the backup with the recovery key, the working folder included",
      folder: "Copying it into the backup folder",
      s3: "Uploading it to the storage",
    },
    problems: {
      off: "Backups have no recovery key yet.",
      notInstalled: "Novogent isn't installed here.",
      busy: "Another backup or restore is running.",
      changed: "Bots were working while the backup was made. Try again when they're done.",
      hermes: "Hermes couldn't back itself up.",
      database: "Novogent's database couldn't be read.",
      archive: "The backup file couldn't be written. Check the free disk space.",
    },
    done: "Backed up: {{file}} ({{size}})",
    missingMachines:
      "This backup is missing data from one or more Hermes installations. Check their connections in Settings > Server and back up again.",
    missingMemory: "Memory's database isn't in this backup: its Honcho wasn't running.",
    missingHermesFiles: "Hermes left some files out of its part; the rest is in the backup.",
    missingMemoryElsewhere:
      "Memory's database isn't in this backup: its service runs apart from Novogent. Back it up where it runs.",
    otherUser:
      "This command must run as the user Novogent runs as, or it leaves files Novogent can't read. In a container, add --user hermes right after docker exec or docker compose exec.",
    folderFailed: "Copying into the backup folder failed.",
    s3Failed: "Uploading to the storage failed.",
  },
  restore: {
    title: "Restoring a backup",
    noFile: "There is no file at {{file}}.",
    askKey: "The backup's recovery key",
    notAKey: "A recovery key starts with AGE-SECRET-KEY-PQ-1.",
    fetching: "Downloading the backup from the storage",
    opening: "Opening the backup",
    opened: "Opened the backup made {{date}}",
    wrongKey: "This recovery key doesn't open the backup.",
    notABackup: "This file isn't a Novogent backup, or it is damaged.",
    otherVersion:
      "Another version of Novogent or Hermes made this backup, so nothing was changed. Restore it with the version that made it, and update after that.",
    otherAccess:
      "This Novogent already has accounts, and they differ from the ones in the backup, so nothing was changed. Restore the backup into a new, empty Novogent before anyone creates an account there.",
    nextStart:
      "The backup is checked and ready. Novogent stops now and puts it in place when its container starts again. If the container doesn't start by itself in a minute, start it. Its log says when the restore is done.",
    nextStartUndo: "To undo it afterwards, restore {{file}} with the same recovery key.",
    summaryTitle: "In the backup",
    summary: "Made {{date}} by Novogent {{novogent}}, with Hermes {{hermes}}.",
    summaryMemory: "Memory's database is in it.",
    summaryNoMemory: "Memory's database isn't in it.",
    undoPoint: "Backing this installation up first, so the restore can be undone",
    undoPointMade: "This installation is backed up in {{file}}",
    stopping: "Stopping Novogent and its Bots",
    steps: {
      hermes: "Putting Hermes back: every Bot, its conversations, memory and sign-ins",
      database: "Putting Novogent's database and secret back",
      workspace: "Putting the working folder back",
      memory: "Putting memory's database back and starting its Honcho",
    },
    hermesNote: "Hermes left some files out:",
    hermesRefused:
      "Hermes refused the backup and restored nothing. This installation is unchanged.",
    unchanged: "Novogent runs again as it was.",
    startYourself: "Start Novogent again: this installation has no service that starts it.",
    workspaceAside: "The working folder that was here is now {{folder}}.",
    memoryFailed:
      "Memory's Honcho couldn't be put back: {{problem}} Bots can't reach memory until it runs again.",
    done: "Restored. To undo it, restore {{file}} with the same recovery key.",
    failed: "The restore stopped before it finished.",
    undo: "Part of the backup is in place. To go back, restore {{file}} with the same recovery key.",
  },
  rollback: {
    incompatible:
      "This version cannot read workspace Bot IDs. Restore the earlier version with its own database and workspace folders.",
    newerData:
      "Nothing was changed. The version you run now has changed the database, so the earlier version cannot open it.",
    savedData:
      "The database as it was before that update is at {{saved}}. To go back to it, run novogent stop, move {{file}} and the files beside it that end in -wal, -shm and -journal to another folder, copy the saved database to {{file}}, and run novogent rollback again. What was recorded in Novogent since the update is then missing.",
    none: "There is no earlier version to go back to.",
    done: "Back on {{folder}}.",
  },
  repair: {
    title: "Repairing Novogent's connection to Hermes",
    noVersion:
      "This installation has no version in place to repair; run novogent onboard to install it again.",
    noVersion_app:
      "This installation has no version in place to repair; install it again with Run the installation again, under This computer's Novogent in the menu.",
    moved: "Novogent now runs Hermes from {{to}} (it was {{from}})",
    gateway: "Bringing Hermes's gateway service up to date",
    gatewayStarted: "Hermes's gateway service is up to date and running",
    gatewayFailed: "Hermes's gateway service did not start",
    noGatewayService:
      "No gateway service in this Hermes home; Novogent's server starts the gateway",
    done: "Repaired: Novogent reaches Hermes.",
    notDone: "Novogent still can't reach Hermes; what Hermes says above names the cause.",
    stopped: "Repair stopped.",
  },
  uninstall: {
    purgeQuestion:
      "Delete {{home}} with the workspace's database, its secret and Novogent's Hermes home? This cannot be undone.",
    keptData: "Removed. The workspace's data stays in {{home}}; novogent onboard finds it again.",
    keptData_app:
      "Removed. The workspace's data stays in {{home}}; installing Novogent on this computer again finds it.",
    purged: "Removed, with all data.",
  },
} as const;
