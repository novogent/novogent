import type { Translated } from "../../translation";

export const installer: Translated = {
  common: {
    yes: "ja",
    no: "nein",
    cancelled:
      "Angehalten. Die abgeschlossenen Schritte bleiben, wie sie sind. Führe den Befehl noch einmal aus, um weiterzumachen.",
    needsAnswer:
      "Keine Antwort auf „{{question}}“. Führe den Befehl in einem Terminal aus oder gib die Antwort als Option an (novogent help).",
  },
  companion: {
    title: "Hermes mit einem bestehenden Workspace verbinden",
    origin:
      "Gib die HTTPS-Adresse des Workspace ein. Direkt auf dem Server geht auch http://127.0.0.1 mit dem Port des Servers.",
    name: "Gib der Hermes-Installation auf diesem Computer einen Namen. Mit demselben Namen verbindest du sie später wieder.",
    invalidName:
      "Verwende 1 bis 32 Zeichen: Kleinbuchstaben von a bis z, Ziffern oder Bindestriche. Beginne mit einem Buchstaben oder einer Ziffer.",
    invalidOrigin:
      "Gib nur die Adresse des Workspace ein. Aus der Ferne geht die Verbindung nur über HTTPS.",
    secret:
      "Gib den einmaligen Kopplungscode ein. Du findest ihn in deinem Workspace unter Einstellungen > Server.",
    code: "Gib den vollständigen Kopplungscode ein.",
    restore:
      "Eine verlorene Hermes-Installation aus einem Workspace-Backup auf diesem Computer wiederherstellen?",
    renewCode:
      "Erneuere unter Einstellungen > Server den Code der verlorenen Installation und gib ihn hier ein. Der Code legt fest, zu welchem Workspace sie gehört.",
    backupFile: "Gib den vollständigen Pfad zum .age-Backup des Workspace auf diesem Computer ein.",
    invalidFile: "Gib den vollständigen Pfad zu einer vorhandenen .age-Datei ein.",
    installation:
      "Kopiere unter Einstellungen > Server die ID der verlorenen Installation und gib sie hier ein.",
    invalidInstallation: "Gib die vollständige Installations-ID ein, mit allen Bindestrichen.",
    restoring: "Ausgewählte Hermes-Installation wird wiederhergestellt",
    restoreFailed:
      "Diese Installation konnte nicht wiederhergestellt werden. Prüfe Backup, Workspace und Installations-ID. Für eine andere Installation wähle einen neuen Namen.",
    incomplete:
      "Dieser Ordner enthält schon Daten. Um das Backup wiederherzustellen, fang mit einem unbenutzten Namen neu an.",
    retry:
      "Diese Installation wartet noch auf die Kopplung. Öffne das Installationsprogramm, verwende denselben Namen und dieselbe Workspace-Adresse und erneuere den Code dieser Installation unter Einstellungen > Server.",
    foreign: "Dieser Name gehört zu einem anderen Workspace. Wähle einen neuen Namen.",
    busy: "Diese Hermes-Installation wird gerade gekoppelt oder gewartet. Warte, bis das abgeschlossen ist.",
    protected:
      "Dieser Ordner enthält eigenständige Hermes-Installationen. Entferne Novogent, ohne die Daten zu löschen.",
    options:
      "Diese Verbindung lässt sich warten, ohne Hermes zu aktualisieren oder Daten zu löschen. Lass --hermes und --purge weg.",
    missing:
      "Unter diesem Namen gibt es keine gekoppelte Installation. Prüfe den Namen oder kopple Hermes neu.",
    incompatible:
      "Diese Installation braucht Hermes {{min}} oder neuer samt Gateway-Client. Prüfe, welche Version auf diesem Computer installiert ist.",
    working:
      "Es ließ sich nicht feststellen, ob die Bots gerade frei sind. Prüfe Hermes und warte, bis laufende Arbeiten fertig sind.",
    older:
      "Dieses Paket ist älter als die installierte Version. Verwende rollback mit demselben Installationsnamen.",
    affected: "Von dieser Änderung auf {{name}} betroffen: {{bots}}.",
    maintained:
      "{{name}} ist wieder mit dem Workspace verbunden und läuft mit Novogent {{version}}.",
    removed:
      "Verbindungsdienst und installierte Versionen sind entfernt. Der Hermes-Ordner, die Kopplung und der Workspace sind unverändert.",
    maintenanceFailed:
      "Die Wartung ist fehlgeschlagen. Prüfe die Dateien dieser Installation und die Verbindung zum Workspace, bevor du es noch einmal versuchst.",
    recovered:
      "Die vorherige Version ist wiederhergestellt. Führe den Befehl noch einmal aus, um die Änderung erneut zu versuchen.",
    recoveryFailed:
      "Die Wiederherstellung wurde nicht abgeschlossen. Prüfe Hermes und die Verbindung zum Workspace und führe dann repair mit demselben Namen aus.",
    unavailable: "Auf diesem Computer kann kein Hintergrunddienst laufen.",
    pairing: "Workspace und Hermes-Installation werden geprüft",
    failed:
      "Die Verbindung konnte nicht bestätigt werden. Prüfe die Adresse und lass dir von einem Admin des Workspace einen neuen Code geben.",
    done: "Hermes ist gekoppelt. Wie weit die Zugriffsprüfungen sind, siehst du unter Einstellungen > Server.",
  },
  help: {
    companion: "Eine eigenständige Hermes-Installation mit einem bestehenden Workspace verbinden",
    usage: "Verwendung: novogent <command> [Optionen]",
    onboard:
      "Novogent auf diesem Computer installieren oder die Installation noch einmal ausführen",
    doctor: "Diesen Computer, sein Hermes und die Installation prüfen, ohne etwas zu ändern",
    repair: "Hermes neu suchen und beheben, was Novogent daran hindert, es zu erreichen",
    status: "Die Installation anzeigen und ob sie antwortet",
    control: "Den Server (und seinen Tunnel) starten, stoppen oder neu starten",
    logs: "Die Ausgabe des Servers anzeigen; -f zeigt sie fortlaufend, --tunnel zeigt die des Tunnels",
    update:
      "Diese Version installieren und neu starten; Hermes wird zuerst aktualisiert, wenn diese Version das verlangt oder du --hermes angibst",
    updateCheck:
      "Das Update an einer Kopie der Daten testen und zeigen, was es tun würde; die laufende Version bleibt, wie sie ist",
    rollback: "Zur vorher installierten Version zurückkehren",
    connect: "Ändern, wie Novogent erreichbar ist",
    quick: "Eine vorübergehende öffentliche Adresse ohne Cloudflare-Konto öffnen, bis Strg+C",
    serve: "Den Server in diesem Terminal ausführen (das macht auch der Dienst)",
    uninstall: "Die Dienste und installierten Versionen entfernen; --purge löscht auch die Daten",
    backup: "Die ganze Installation jetzt sichern, genau wie ein geplantes Backup",
    restore:
      "Die Daten dieser Installation durch ein Backup ersetzen; fragt nach dem Wiederherstellungsschlüssel",
    options: "Optionen:",
    home: "Der Ordner der Installation (Standard: ~/.novogent)",
    lang: "Die Sprache dieser Meldungen",
    yes: "Nichts fragen und überall die Standardantwort nehmen",
    access: "Wie Novogent erreichbar ist, ohne Rückfrage",
    memory: "Honcho für das Gedächtnis in Docker vorbereiten oder nicht, ohne Rückfrage",
  },
  system: {
    title: "Dieser Computer",
    checking: "Computer wird geprüft",
    checked: "Computer geprüft",
    lowMemory:
      "Dieser Computer hat weniger als 2 GB Arbeitsspeicher. Bots laufen dann vielleicht langsam oder bleiben stehen.",
    lowDisk: "Auf der Festplatte sind weniger als 5 GB frei.",
    inContainer:
      "Das hier sieht nach einem Container aus. In einem Container ist das Novogent-Image (deploy/docker) der einfachere Weg.",
  },
  node: {
    looking: "Node für den Novogent-Server wird gesucht",
    hermes: "Node {{version}} von Hermes",
    system: "Node {{version}} auf diesem Computer ({{path}})",
    installing: "Hermes installiert sein Node",
    installFailed: "Hermes konnte sein Node nicht installieren (Exit-Code {{code}}).",
    missing:
      "Weder Hermes noch dieser Computer hat Node {{min}} oder neuer, und Hermes konnte es nicht installieren.",
  },
  report: {
    os: "{{name}} ({{arch}})",
    memory: "Arbeitsspeicher: {{free}} von {{total}} GB frei",
    disk: "Festplatte: {{free}} GB frei",
    service: "Hintergrunddienste: {{manager}}",
    serviceNone:
      "Keine Verwaltung für Hintergrunddienste; Novogent läuft nur, solange ein Terminal offen ist",
    linger:
      "Dienste von {{user}} enden mit der Abmeldung. Damit Novogent weiterläuft, führe einmal aus: sudo loginctl enable-linger {{user}}",
    container: "Läuft in einem Container",
    root: "Läuft als root. Für Bots ist ein normales Benutzerkonto sicherer.",
    tools: "Gefunden: {{tools}}",
    hermesNone: "Kein Hermes auf diesem Computer",
    hermesBroken: "läuft nicht: {{error}}",
    hermesMethod: "mit {{method}} in {{dir}} installiert",
    hermesOld: "älter als {{min}}, die älteste Hermes-Version, mit der Novogent läuft",
    hermesNoClient: "dieses Hermes hat keinen Gateway-Client für Node, aktualisiere es",
    hermesDesktop: "Die Desktop-App von Hermes ist installiert: {{path}}",
    hermesContainer: "Ein Hermes-Container läuft: {{name}}",
    homeMissing: "{{path}} gibt es noch nicht",
    home: "{{path}}",
    homeProfiles_one: "{{count}} Agent: {{names}}",
    homeProfiles_other: "{{count}} Agenten: {{names}}",
    homeModel: "Modell: {{model}} ({{provider}})",
    homeNoModel: "Noch kein Modell gewählt",
    homeGatewayUp: "Gateway läuft (v{{version}})",
    homeGatewayDown: "Gateway läuft nicht",
    homePluginOn: "Das Novogent-Plugin ist eingeschaltet ({{target}})",
    homePluginOff: "Das Novogent-Plugin ist verknüpft, aber ausgeschaltet ({{target}})",
    homeBotMode: "Enthält schon die Bots von Novogent",
  },
  hermes: {
    title: "Hermes",
    looking: "Hermes wird gesucht",
    shared:
      "Angehalten, weil eine Änderung an Hermes dort laufende Arbeit unterbrechen könnte: {{names}}. Prüfe vor dem Aktualisieren oder Reparieren, welche Installationen sich Hermes teilen.",
    unknown: "eine unbekannte lokale Installation",
    found_one: "{{count}} Hermes-Installation gefunden",
    found_other: "{{count}} Hermes-Installationen gefunden",
    oldQuestion: "Hermes {{version}} ist älter als {{min}}. Wie soll es weitergehen?",
    update: "Dieses Hermes aktualisieren",
    install: "Ein neues Hermes mit dem offiziellen Installationsprogramm installieren",
    stop: "Hier aufhören",
    stopHint: "Installiere Hermes selbst und starte den Vorgang dann noch einmal",
    missingQuestion:
      "Auf diesem Computer gibt es kein Hermes, das Novogent nutzen kann. Jetzt installieren?",
    namedBroken:
      "Das für Novogent gewählte Hermes läuft nicht ({{bin}}: {{problem}}). Es wurde nichts geändert. Repariere dieses Hermes oder wähle ein anderes und starte den Vorgang dann noch einmal.",
    namedNoClient:
      "Das für Novogent gewählte Hermes ({{bin}}) hat keinen Gateway-Client für Novogent. Es wurde nichts geändert. Aktualisiere dieses Hermes oder wähle ein anderes und starte den Vorgang dann noch einmal.",
    stopped:
      "Angehalten. Installiere Hermes ({{url}}) und führe dann novogent onboard noch einmal aus.",
    stopped_app:
      "Angehalten. Installiere Hermes ({{url}}) und danach Novogent noch einmal auf diesem Computer.",
    updating: "Hermes wird mit seiner eigenen Update-Funktion aktualisiert",
    updateFailed: "Das Hermes-Update endete mit Code {{code}}.",
    installing: "Installationsprogramm von Hermes läuft ({{url}})",
    installFailed: "Das Installationsprogramm von Hermes endete mit Code {{code}}.",
    installed: "Hermes installiert",
    notSettled:
      "Auch nach dem Installieren und Aktualisieren gibt es kein Hermes, das Novogent nutzen kann. Mehr dazu zeigt novogent doctor.",
    notSettled_app:
      "Auch nach dem Installieren und Aktualisieren gibt es kein Hermes, das Novogent nutzen kann. Mehr dazu zeigt „Diesen Computer prüfen“ im Menü unter „Novogent auf diesem Computer“.",
    preparing: "Hermes wird für den Workspace vorbereitet",
    prepared: "Hermes bereit",
  },
  home: {
    title: "Hermes-Ordner",
    question: "Wo sollen die Bots des Workspace zu Hause sein?",
    separate: "In einem eigenen Hermes-Ordner (empfohlen)",
    separateHint: "{{path}}; dein eigenes Hermes bleibt, wie es ist",
    existing: "In deinem Hermes",
    existingHint_one: "{{path}}; der Agent darin wird zum Bot",
    existingHint_other: "{{path}}; die {{count}} Agenten darin werden zu Bots",
    existingNew: "{{path}}, wird jetzt erstellt",
    sharedGateway: "Das Gateway deines Hermes läuft schon; Novogent nutzt es mit.",
  },
  workspace: {
    question: "Ordner für die Dateien und Projekte der Bots",
    absolute:
      "Gib einen vollständigen Pfad an. Er beginnt mit /, unter Windows mit einem Laufwerksbuchstaben.",
    inRepository:
      "{{repository}} ist ein Git-Repository. Bots, die darin arbeiten, würden es für ihr Projekt halten.",
  },
  port: {
    invalid: "{{port}} ist keine Portnummer (1 bis 65535).",
    moved: "Port {{from}} ist belegt, Novogent nimmt {{to}}.",
    busy: "Ein anderes Programm nutzt Port {{port}}.",
  },
  access: {
    question: "Wie soll Novogent erreichbar sein?",
    addressUsed: "Ein anderer Workspace nutzt diese Adresse. Wähle einen anderen Hostnamen.",
    invalidHostname: "Gib einen Hostnamen wie novogent.example.com an, ohne https://.",
    local: {
      label: "Nur dieser Computer",
      hint: "http://localhost; Zugriff von woanders kannst du jederzeit hinzufügen, unter Einstellungen > Fernzugriff oder mit novogent connect",
      hint_app:
        "http://localhost; Zugriff von woanders kannst du jederzeit im Menü unter „Novogent auf diesem Computer“ hinzufügen",
    },
    lan: {
      label: "Lokales Netzwerk",
      hint: "Handys im selben Netzwerk öffnen {{address}}",
      none: "Dieser Computer hat keine Adresse im lokalen Netzwerk.",
      passkeys:
        "Browser erlauben Passkeys und Benachrichtigungen nur über HTTPS oder auf localhost. Melde dich über eine lokale Netzwerkadresse mit einem Passwort an.",
    },
    cloudflare: {
      label: "Cloudflare Tunnel (empfohlen für Zugriff von überall)",
      hint: "Eine feste https-Adresse unter deiner Domain, ohne offenen Port; dafür brauchst du ein Cloudflare-Konto mit dieser Domain",
      hostname: "Adresse unter deiner Domain",
      downloading: "cloudflared wird heruntergeladen",
      downloaded: "cloudflared heruntergeladen",
      needsLogin:
        "Die Anmeldung bei Cloudflare braucht einen Browser. Führe novogent connect in einem Terminal aus oder nimm den Weg über ein Token (cloudflare-token).",
      loginNote:
        "Im Browser öffnet sich eine Cloudflare-Seite: Melde dich an, wähle die Domain und stimme zu. Öffnet sich kein Browser, nimm den Link, den cloudflared ausgibt.",
      loginFailed: "Die Anmeldung bei Cloudflare wurde nicht abgeschlossen.",
      downloadFailed: "cloudflared konnte nicht heruntergeladen werden.",
      creating: "Tunnel wird eingerichtet",
      tunnelFailed: "Der Tunnel konnte nicht eingerichtet werden.",
      routing: "Adresse wird mit dem Tunnel verbunden",
      recordExists:
        "{{host}} zeigt schon auf ein anderes Ziel. Stattdessen auf diesen Tunnel zeigen lassen?",
      routeFailed: "Der DNS-Eintrag konnte nicht erstellt werden.",
    },
    cloudflareToken: {
      label: "Cloudflare Tunnel mit Token",
      hint: "Erstelle den Tunnel im Dashboard von Cloudflare und füge sein Token ein; hier ist kein Browser nötig",
      steps:
        "1. Im Dashboard von Cloudflare: Zero Trust > Networks > Tunnels > Create a tunnel (Cloudflared).\n2. Füge unter „Public hostname“ einen Hostnamen hinzu und trag als Dienst {{service}} ein.\n3. Kopiere das Token aus dem Installationsbefehl, der dort steht (der lange Text nach --token).",
      token: "Tunnel-Token",
      invalid: "Das sieht nicht nach einem Tunnel-Token aus.",
    },
    tailscale: {
      label: "Tailscale (privates Netzwerk)",
      ready: "Deine Geräte im Tailnet öffnen https://{{name}}",
      stopped: "Tailscale ist installiert, aber nicht verbunden. Führe zuerst tailscale up aus.",
      missing: "Tailscale ist nicht installiert (tailscale.com/download).",
      serving: "Tailnet-Adresse wird eingeschaltet",
      serveFailed:
        "tailscale serve ist fehlgeschlagen. Vielleicht muss HTTPS für das Tailnet erst in der Admin-Konsole von Tailscale eingeschaltet werden. Ohne sudo braucht Tailscale außerdem einmal: sudo tailscale set --operator=$USER",
    },
    proxy: {
      address:
        "IP-Adresse des Proxy-Computers (nur ihm glaubt Novogent, von wem ein Zugriff kommt)",
      invalidAddress: "Gib eine IP-Adresse an, zum Beispiel 192.168.1.10.",
      label: "Eigene Domain und Reverse-Proxy",
      hint: "Caddy, nginx, Traefik oder ein anderer Proxy vor diesem Computer",
      url: "Die Adresse, unter der Novogent geöffnet wird",
      invalid: "Gib eine vollständige Adresse an, zum Beispiel https://novogent.example.com.",
      remote:
        "Läuft der Proxy auf einem anderen Computer? Dann nimmt Novogent Verbindungen aus dem Netzwerk an, nicht nur von diesem Computer.",
      snippet: "Proxy-Einstellungen (auch in {{folder}} gespeichert)",
    },
  },
  app: {
    installing: "Novogent wird installiert",
    installed: "Novogent {{folder}} installiert",
  },
  plugin: {
    enabling: "Hermes-Plugin von Novogent wird eingeschaltet",
    enabled: "Plugin eingeschaltet",
    keptFolder: "Plugin-Ordner unverändert gelassen",
    keptFolderNote:
      "Hermes hat schon einen eigenen Ordner plugins/novogent, deshalb blieb er unverändert. Um das Plugin dieser Version zu nutzen, entferne den Ordner und starte den Vorgang dann noch einmal.",
    reloading: "Neues Plugin wird in Hermes geladen",
    reloaded_one: "Hermes nutzt das neue Plugin für {{count}} Bot",
    reloaded_other: "Hermes nutzt das neue Plugin für {{count}} Bots",
    noGateway: "Das Gateway von Hermes läuft nicht; es lädt das neue Plugin beim Start",
    notReloaded: "Hermes hat das bisherige Plugin behalten",
    reloadFailed:
      "Noch mit dem bisherigen Plugin: {{bots}}. Das neue nutzt Hermes, sobald sein Gateway neu startet (hermes gateway restart).",
    reloadFailed_app:
      "Noch mit dem bisherigen Plugin: {{bots}}. Das neue nutzt Hermes, sobald sein Gateway neu startet, zum Beispiel beim Neustart dieses Computers.",
  },
  gateway: {
    installing: "Gateway von Hermes wird als Dienst eingerichtet",
    installed: "Gateway-Dienst von Hermes bereit",
    failed:
      "Der Gateway-Dienst von Hermes konnte nicht eingerichtet werden; der Novogent-Server startet das Gateway bei Bedarf selbst",
    stopping: "Hermes-Gateway der Novogent-Bots wird gestoppt",
    stopped: "Gateway von Hermes gestoppt",
    notStopped:
      "Das Gateway von Hermes wurde nicht gestoppt; seine Bots arbeiten weiter, bis es endet",
    checking: "Verbindung von Novogent zu Hermes wird geprüft",
    reachable: "Novogent erreicht Hermes",
    unreachable: "Novogent erreicht Hermes nicht",
    reasonTitle: "Meldung von Hermes",
    repairLater:
      "Die Bots können erst antworten, wenn Novogent Hermes erreicht. Sobald die Ursache oben behoben ist, prüft und repariert novogent repair die Verbindung.",
    repairLater_app:
      "Die Bots können erst antworten, wenn Novogent Hermes erreicht. Sobald die Ursache oben behoben ist, wähle im Menü unter „Novogent auf diesem Computer“ den Punkt „Verbindung zu Hermes reparieren“. Er prüft und repariert die Verbindung.",
  },
  service: {
    installing: "Hintergrunddienst wird eingerichtet",
    installed: "Dienst bereit ({{manager}})",
    starting: "Novogent wird gestartet",
    started: "Novogent gestartet",
    unavailable:
      "Dieser Computer hat keine Verwaltung für Hintergrunddienste; starte Novogent selbst.",
    linger:
      "Dienste von {{user}} enden mit der Abmeldung. Damit Novogent weiterläuft, führe einmal aus: sudo loginctl enable-linger {{user}}",
    lingerOn: "Novogent läuft auch weiter, wenn du dich abmeldest",
    runYourself: "Novogent startest du mit",
  },
  health: {
    waiting: "Warten auf die Antwort des Servers",
    up: "Der Server antwortet (v{{version}})",
    timeout: "Der Server hat 90 Sekunden lang nicht geantwortet",
    failed: "Novogent ist nicht gestartet.",
    logsTitle: "Den Grund siehst du mit",
  },
  done: {
    title: "Novogent ist bereit",
    open: "Öffne {{url}}",
    addresses: "Auch erreichbar unter:",
    ownerLink:
      "Erstelle über diesen Link das Admin-Konto des Workspace. Der Einrichtungscode ist schon enthalten:",
    ownerCode: "Einrichtungscode, falls du die Adresse selbst eintippst: {{code}}",
    model: "Danach fragt die App nach einem Modellkonto, und der erste Bot wartet in seinem Chat.",
    connectLater: "Für den Zugriff vom Handy oder von unterwegs: novogent connect",
    outro: "Fertig.",
  },
  onboard: {
    title: "Novogent {{version}}",
    again:
      "Novogent {{version}} ist schon in {{home}} installiert. Dieser Durchlauf behält die Daten des Workspace und ändert nur, was du auswählst.",
    applying: "Wird installiert",
    stopped: "Installation angehalten.",
  },
  doctor: {
    title: "Novogent-Prüfung",
    noInstall: "In {{home}} ist Novogent noch nicht installiert (novogent onboard).",
    noInstall_app: "In {{home}} ist Novogent noch nicht installiert.",
    done: "Prüfung abgeschlossen; es wurde nichts geändert.",
  },
  status: {
    title: "Installation",
    version: "Version {{version}} ({{root}})",
    address: "Adresse: {{url}}",
    access: "Zugriff über: {{kind}}",
    workspace: "Arbeitsordner: {{path}}",
    hermes: "Hermes: {{bin}}, Ordner {{home}}",
    server: "Server-Dienst: {{state}}",
    tunnel: "Tunnel-Dienst: {{state}}",
    noService: "Kein Hintergrunddienst; wird von Hand gestartet",
    up: "Antwortet (v{{version}})",
    down: "Antwortet nicht",
    ownerLink: "Admin-Konto erstellen (bis zum ersten Konto): {{link}}",
    memory: "Gedächtnis (Honcho): {{url}}, {{state}}",
    memoryUp: "läuft",
    memoryDown: "gestoppt",
    memoryUnknown: "Docker antwortet nicht",
    kinds: {
      local: "nur dieser Computer",
      lan: "lokales Netzwerk",
      cloudflare: "Cloudflare Tunnel",
      "cloudflare-token": "Cloudflare Tunnel mit Token",
      tailscale: "Tailscale",
      proxy: "eigene Domain und Reverse-Proxy",
    },
  },
  manage: {
    notInstalled: "In {{home}} ist Novogent nicht installiert (novogent onboard).",
    notInstalled_app: "In {{home}} ist Novogent nicht installiert.",
    noService: "Diese Installation hat keinen Hintergrunddienst; starte sie mit novogent serve.",
    noService_app:
      "Diese Installation läuft ohne Hintergrunddienst, deshalb kann die App sie weder starten noch stoppen.",
    started: "Gestartet",
    stopped: "Gestoppt",
    restarted: "Neu gestartet",
    restartYourself: "Starte das laufende novogent serve neu, um die neue Version zu nutzen.",
    restartYourself_app: "Starte Novogent dort neu, wo es läuft, um die neue Version zu nutzen.",
  },
  memory: {
    ask: "Gedächtnis auf diesem Computer einrichten? Novogent lädt jetzt Honcho, den Gedächtnisdienst, in Docker herunter und startet ihn, sobald du in der App die Modelle für das Gedächtnis auswählst.",
    preparing:
      "Honcho für das Gedächtnis wird heruntergeladen (beim ersten Mal dauert das ein paar Minuten)",
    prepared: "Honcho für das Gedächtnis ist heruntergeladen",
    turnOn:
      "Um das Gedächtnis einzuschalten, wähle in der App unter Einstellungen > Gedächtnis die Modelle und dann „Gedächtnis einrichten“.",
    elsewhere:
      "Das Gedächtnis läuft auf Honcho. Unter Linux und macOS richtet Novogent es selbst ein; hier verbindest du in der App unter Einstellungen > Gedächtnis ein Honcho, das du selbst betreibst.",
    docker: {
      missing:
        "Das Gedächtnis läuft auf Honcho in Docker, und Docker fehlt auf diesem Computer. Installiere Docker mit Compose und richte dann das Gedächtnis in der App unter Einstellungen > Gedächtnis ein.",
      stopped:
        "Das Gedächtnis läuft auf Honcho in Docker, und Docker läuft gerade nicht. Starte Docker und richte dann das Gedächtnis in der App unter Einstellungen > Gedächtnis ein.",
      denied:
        "Das Gedächtnis läuft auf Honcho in Docker, und Docker lässt dieses Benutzerkonto nicht zu. Füge es zur Gruppe docker hinzu und richte dann das Gedächtnis in der App unter Einstellungen > Gedächtnis ein.",
    },
    problems: {
      unsupported:
        "Novogent richtet Honcho für das Gedächtnis nur unter Linux und macOS selbst ein.",
      noDocker: "Docker mit Compose fehlt.",
      dockerStopped: "Docker läuft nicht.",
      dockerDenied: "Docker lässt dieses Benutzerkonto nicht zu.",
      portsBusy: "Ein anderes Programm belegt die Ports, die Honcho für das Gedächtnis braucht.",
      download:
        "Honcho für das Gedächtnis konnte nicht heruntergeladen werden; in der App kannst du es unter Einstellungen > Gedächtnis noch einmal versuchen.",
      start: "Honcho für das Gedächtnis ist nicht gestartet.",
      timeout: "Honcho für das Gedächtnis hat nicht rechtzeitig geantwortet.",
      database: "Die Datenbank des Gedächtnisses konnte nicht gelesen oder geschrieben werden.",
    },
    failed:
      "Honcho für das Gedächtnis konnte nicht vorbereitet werden; in der App kannst du es unter Einstellungen > Gedächtnis noch einmal versuchen.",
    updating: "Honcho für das Gedächtnis wird aktualisiert",
    updated: "Honcho für das Gedächtnis ist auf dem neuesten Stand",
    updateFailed: "Honcho für das Gedächtnis wurde nicht aktualisiert",
    updateFailedNote:
      "Honcho für das Gedächtnis läuft mit der bisherigen Version weiter. Prüfe, ob Docker läuft, und aktualisiere dann noch einmal.",
  },
  update: {
    title: "Novogent wird aktualisiert",
    done: "Aktualisiert.",
    same: "Novogent {{version}} läuft schon mit diesem Build.",
    older:
      "Dieses Paket enthält Version {{version}}, installiert ist die neuere Version {{installed}}. Zu einer früheren Version kommst du mit novogent rollback zurück.",
    older_app:
      "Diese App enthält Version {{version}}, installiert ist die neuere Version {{installed}}. Zu einer früheren Version kommst du im Menü unter „Novogent auf diesem Computer“ mit „Zur vorherigen Version zurück“.",
    busy: "Gerade läuft ein Backup oder eine Wiederherstellung. Aktualisiere, sobald das abgeschlossen ist.",
    checkTitle: "Update auf Novogent {{version}} wird geprüft",
    checkInstalled: "Die Pakete der neuen Version lassen sich installieren",
    checkBefore: "Vor dem Update",
    checkOneWay:
      "Dieses Update gibt den Bots neue IDs. Ist es einmal gelungen, kann novogent rollback es nicht rückgängig machen. Erstelle vorher eine Kopie der Festplatte dieses Computers.",
    checkHermes:
      "Das Update bringt auch Hermes auf die neueste Version, und das lässt sich nicht rückgängig machen.",
    checkUntried:
      "Ob die neue Version startet, kann diese Prüfung nicht testen. Startet sie nicht, stellt das Update die jetzige Version wieder her.",
    checkDone:
      "Das Update läuft mit einer Kopie deiner Daten fehlerfrei durch. Es hat sich nichts geändert: Novogent {{version}} lief die ganze Zeit weiter. Zum Installieren führst du novogent update aus.",
    checkFailed:
      "Hier würde das Update abbrechen. Es hat sich nichts geändert: Novogent {{version}} lief die ganze Zeit weiter.",
    diskFilled:
      "Beim Sichern der Datenbank des Gedächtnisses ist die Festplatte vollgelaufen. Gib Speicherplatz frei und starte das Update noch einmal.",
    noRoom: "Das Update braucht {{needed}} freien Platz auf dieser Festplatte, frei sind {{free}}.",
    hermesNeeded:
      "Diese Version braucht Hermes {{min}} oder neuer, installiert ist {{version}}. Hermes wird aktualisiert, sobald die neue Version an einer Kopie deiner Daten getestet ist.",
    hermesOld:
      "Hermes ist noch auf Version {{version}}, diese Version von Novogent braucht aber {{min}} oder neuer. An Novogent wurde nichts geändert. Aktualisiere Hermes und danach noch einmal Novogent.",
    hermesUntested:
      "Diese Version von Novogent wurde mit Hermes {{version}} noch nicht getestet; die neueste getestete Version ist {{tested}}. Ob ein Teil von Novogent betroffen ist, steht unter Einstellungen > Server.",
    stopping: "Server wird gestoppt",
    stopped: "Server gestoppt",
    saving: "Aktueller Stand der Datenbank wird gesichert",
    saved: "Datenbank in {{file}} gesichert",
    savingMemory: "Datenbank des Gedächtnisses wird gesichert",
    memorySaved: "Datenbank des Gedächtnisses in {{file}} gesichert",
    memoryNotSaved:
      "Die Datenbank des Gedächtnisses konnte nicht gesichert werden, deshalb behält es dieses Mal seine aktuelle Version.",
    memoryKept:
      "Das Gedächtnis behält seine aktuelle Version, weil seine Datenbank vorher nicht gesichert werden konnte.",
    trying: "Datenbankänderungen der neuen Version werden an einer Kopie getestet",
    tried_one: "{{count}} Datenbankänderung läuft fehlerfrei durch",
    tried_other: "{{count}} Datenbankänderungen laufen fehlerfrei durch",
    noChanges: "Diese Version ändert nichts an der Datenbank",
    transferring: "IDs der Bots und Einträge des Workspace werden geprüft",
    transferred: "Einträge des Workspace und Zuordnung der Bots geprüft",
    incompatible:
      "Dieser Build kann nicht alle Workspaces öffnen. Wähle einen Build, der sie unterstützt.",
    protected:
      "Diese Installation enthält weitere Workspaces. Deinstalliere sie, ohne die Daten zu löschen.",
    savedTransfer:
      "Für diesen Build gibt es schon eine frühere Datenbank. Ihre Dateien zur Wiederherstellung sind erhalten geblieben.",
    uncertain:
      "Einige Einträge konnten nicht bestätigt werden. Verwende die ursprüngliche Hermes-Installation samt Bot-Verlauf und Workspace.",
    unverified: {
      home: "{{subject}} entspricht nicht dem, womit diese Installation eingerichtet wurde. Stell den ursprünglichen Hermes-Ordner, die Plugin-Verknüpfung und den Arbeitsordner wieder her und starte das Update noch einmal.",
      renamed:
        "Der Bot {{subject}} hatte früher einen anderen Namen. Seine älteren Einträge lassen sich deshalb nicht von denen eines anderen Bots unterscheiden.",
      older:
        "{{subject}} ist älter als der Bot mit diesem Namen und gehört deshalb vielleicht zu einem früheren. Auch ein kopierter oder wiederhergestellter Hermes-Ordner wirkt neuer als seine Einträge.",
      history:
        "Die für den Bot {{subject}} aufgezeichneten Aktionen stehen im Verlauf eines anderen Bots und gehören deshalb vielleicht zu diesem.",
      folder:
        "{{subject}} ist nur eine Verknüpfung. Leg dort den Ordner selbst ab und starte das Update noch einmal.",
      database: "Diese Datenbank stammt nicht von einer veröffentlichten Version ({{subject}}).",
      record: "Dieser Eintrag konnte nicht gelesen werden: {{subject}}.",
      changed: "{{subject}} hat sich während des Updates geändert. Starte das Update noch einmal.",
    },
    deletedBots:
      "Einträge und Dateien gelöschter Bots sind unter eigener ID erhalten geblieben: {{names}}.",
    severalPeople:
      "Alle haben jetzt eigene Chats. Die bisherigen Chats behält das erste Admin-Konto. Alle anderen Konten dürfen mit jedem Bot chatten und ihm Arbeit geben. Ändern kannst du das unter Einstellungen > Personen.",
    unclaimed_one:
      "Bei {{count}} Routine oder Karte ist unklar, wer sie eingerichtet hat. Sie darf deshalb vorerst nur lesen. Öffne und speichere sie, damit sie in deinem Namen handelt.",
    unclaimed_other:
      "Bei {{count}} Routinen und Karten ist unklar, wer sie eingerichtet hat. Sie dürfen deshalb vorerst nur lesen. Öffne und speichere jede einzeln, damit sie in deinem Namen handelt.",
    trialFailed: "Die Datenbankänderungen der neuen Version sind an der Kopie gescheitert",
    stoppedBy: "Was das Update angehalten hat",
    unchanged:
      "Es hat sich nichts geändert: Novogent {{version}} läuft wieder, mit unveränderten Daten.",
    stillDown:
      "Es hat sich nichts geändert, aber Novogent {{version}} hat nach dem Neustart nicht geantwortet. Den Grund zeigt novogent logs.",
    stillDown_app:
      "Es hat sich nichts geändert, aber Novogent {{version}} hat nach dem Neustart nicht geantwortet. Den Grund zeigt die „Server-Ausgabe“ im Menü unter „Novogent auf diesem Computer“.",
    waiting: "Warten auf die Antwort von Novogent {{version}}",
    noAnswer: "Novogent {{version}} hat nicht geantwortet",
    didNotStart: "Novogent {{version}} ist nicht gestartet.",
    serverOutput: "Letzte Ausgabe des Servers:",
    reverting: "Zurück zu {{version}}, mit der Datenbank von vor dem Update",
    reverted:
      "Novogent {{version}} läuft wieder, mit den Daten von vor dem Update. Das Update wurde nicht übernommen.",
    revertFailed:
      "Auch Novogent {{version}} ist nicht gestartet. Die Datenbank von vor dem Update liegt in {{file}}. Den Grund zeigt novogent logs.",
    revertFailed_app:
      "Auch Novogent {{version}} ist nicht gestartet. Die Datenbank von vor dem Update liegt in {{file}}. Den Grund zeigt die „Server-Ausgabe“ im Menü unter „Novogent auf diesem Computer“.",
    cannotRevert:
      "Es gibt keine frühere Version, zu der du zurückkehren kannst. Den Grund für den Fehler zeigt novogent logs.",
    cannotRevert_app:
      "Es gibt keine frühere Version, zu der du zurückkehren kannst. Den Grund für den Fehler zeigt die „Server-Ausgabe“ im Menü unter „Novogent auf diesem Computer“.",
  },
  connect: {
    title: "So ist Novogent erreichbar",
    address: "Die neue Adresse",
    done: "Novogent ist jetzt unter {{url}} erreichbar.",
  },
  quick: {
    starting: "Vorübergehende Adresse wird geöffnet",
    ready: "Vorübergehende Adresse (bis Strg+C)",
    temporary:
      "Wer diese Adresse kennt, kommt auf die Anmeldeseite. Sie ändert sich bei jedem Start; eine feste Adresse bekommst du mit novogent connect.",
    closed: "Die vorübergehende Adresse ist geschlossen.",
  },
  backup: {
    title: "Novogent wird gesichert",
    off: "Für Backups gibt es noch keinen Wiederherstellungsschlüssel. Schalte sie in der App unter Einstellungen > Backups ein; dort wird der Schlüssel einmal angezeigt.",
    steps: {
      hermes:
        "Hermes wird gesichert: alle Bots mit Unterhaltungen, Gedächtnis, Skills, Routinen und Anmeldungen",
      database: "Datenbank und vertrauliche Daten von Novogent werden gesichert",
      memory: "Datenbank des Gedächtnisses wird gesichert",
      archive: "Backup wird samt Arbeitsordner mit dem Wiederherstellungsschlüssel verschlüsselt",
      folder: "Backup wird in den Backup-Ordner kopiert",
      s3: "Backup wird in den S3-Speicher hochgeladen",
    },
    problems: {
      off: "Für Backups gibt es noch keinen Wiederherstellungsschlüssel.",
      notInstalled: "Novogent ist hier nicht installiert.",
      busy: "Gerade läuft ein anderes Backup oder eine Wiederherstellung.",
      hermes: "Hermes konnte seine Daten nicht sichern.",
      database: "Die Datenbank von Novogent konnte nicht gelesen werden.",
      archive:
        "Die Backup-Datei konnte nicht geschrieben werden. Prüfe, ob auf der Festplatte genug Platz frei ist.",
    },
    done: "Gesichert: {{file}} ({{size}})",
    missingMachines:
      "In diesem Backup fehlen Daten von mindestens einer Hermes-Installation. Prüfe unter Einstellungen > Server die Verbindungen und erstelle noch einmal ein Backup.",
    missingMemory: "Die Datenbank des Gedächtnisses fehlt in diesem Backup: Honcho lief nicht.",
    missingHermesFiles:
      "Hermes hat in seinem Teil einige Dateien ausgelassen; alles andere ist im Backup.",
    folderFailed: "Das Backup konnte nicht in den Backup-Ordner kopiert werden.",
    s3Failed: "Das Backup konnte nicht in den S3-Speicher hochgeladen werden.",
  },
  restore: {
    title: "Backup wird wiederhergestellt",
    noFile: "Unter {{file}} gibt es keine Datei.",
    askKey: "Der Wiederherstellungsschlüssel des Backups",
    notAKey: "Ein Wiederherstellungsschlüssel beginnt mit AGE-SECRET-KEY-PQ-1.",
    fetching: "Backup wird aus dem S3-Speicher heruntergeladen",
    opening: "Backup wird geöffnet",
    opened: "Backup geöffnet, erstellt: {{date}}",
    wrongKey: "Dieser Wiederherstellungsschlüssel passt nicht zum Backup.",
    notABackup: "Diese Datei ist kein Novogent-Backup oder sie ist beschädigt.",
    summaryTitle: "Im Backup",
    summary: "Erstellt: {{date}}, mit Novogent {{novogent}} und Hermes {{hermes}}.",
    summaryMemory: "Die Datenbank des Gedächtnisses ist dabei.",
    summaryNoMemory: "Die Datenbank des Gedächtnisses ist nicht dabei.",
    undoPoint:
      "Diese Installation wird zuerst gesichert, damit du die Wiederherstellung rückgängig machen kannst",
    undoPointMade: "Diese Installation ist in {{file}} gesichert",
    stopping: "Novogent und seine Bots werden gestoppt",
    steps: {
      hermes:
        "Hermes wird wiederhergestellt: alle Bots mit Unterhaltungen, Gedächtnis und Anmeldungen",
      database: "Datenbank und vertrauliche Daten von Novogent werden wiederhergestellt",
      workspace: "Arbeitsordner wird wiederhergestellt",
      memory: "Datenbank des Gedächtnisses wird wiederhergestellt und Honcho gestartet",
    },
    hermesNote: "Hermes hat einige Dateien ausgelassen:",
    hermesRefused:
      "Hermes hat das Backup abgelehnt und nichts wiederhergestellt. Diese Installation ist unverändert.",
    unchanged: "Novogent läuft wieder wie vorher.",
    startYourself:
      "Starte Novogent selbst wieder: Diese Installation hat keinen Dienst, der das übernimmt.",
    workspaceAside: "Der bisherige Arbeitsordner heißt jetzt {{folder}}.",
    memoryFailed:
      "Honcho für das Gedächtnis konnte nicht wiederhergestellt werden: {{problem}} Bis Honcho wieder läuft, haben die Bots keinen Zugriff auf ihr Gedächtnis.",
    done: "Wiederhergestellt. Um das rückgängig zu machen, stelle {{file}} mit demselben Wiederherstellungsschlüssel wieder her.",
    failed: "Die Wiederherstellung wurde vorzeitig abgebrochen.",
    undo: "Ein Teil des Backups ist schon übernommen. Um zum alten Stand zurückzukehren, stelle {{file}} mit demselben Wiederherstellungsschlüssel wieder her.",
  },
  rollback: {
    incompatible:
      "Diese Version kann die Bot-IDs des Workspace nicht lesen. Stelle die frühere Version mit ihrer eigenen Datenbank und ihren Arbeitsordnern wieder her.",
    none: "Es gibt keine frühere Version, zu der du zurückkehren kannst.",
    done: "Wieder auf Version {{folder}}.",
  },
  repair: {
    title: "Verbindung von Novogent zu Hermes wird repariert",
    noVersion:
      "In dieser Installation ist keine Version vorhanden, die sich reparieren lässt; installiere Novogent mit novogent onboard neu.",
    noVersion_app:
      "In dieser Installation ist keine Version vorhanden, die sich reparieren lässt; installiere Novogent neu, im Menü unter „Novogent auf diesem Computer“ mit „Installation noch einmal ausführen“.",
    moved: "Novogent nutzt Hermes jetzt aus {{to}} (vorher {{from}})",
    gateway: "Gateway-Dienst von Hermes wird aktualisiert",
    gatewayStarted: "Der Gateway-Dienst von Hermes ist aktuell und läuft",
    gatewayFailed: "Der Gateway-Dienst von Hermes ist nicht gestartet",
    noGatewayService:
      "In diesem Hermes-Ordner gibt es keinen Gateway-Dienst; der Novogent-Server startet das Gateway",
    done: "Repariert: Novogent erreicht Hermes.",
    notDone:
      "Novogent erreicht Hermes immer noch nicht; die Ursache steht oben in der Meldung von Hermes.",
    stopped: "Reparatur angehalten.",
  },
  uninstall: {
    purgeQuestion:
      "{{home}} mit der Datenbank und den vertraulichen Daten des Workspace und dem Hermes-Ordner von Novogent löschen? Das lässt sich nicht rückgängig machen.",
    keptData:
      "Entfernt. Die Daten des Workspace bleiben in {{home}}; novogent onboard findet sie wieder.",
    keptData_app:
      "Entfernt. Die Daten des Workspace bleiben in {{home}}; eine neue Installation auf diesem Computer findet sie wieder.",
    purged: "Entfernt, mit allen Daten.",
  },
};
