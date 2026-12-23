import type { Translated } from "../../translation";

export const settings: Translated = {
  title: "Einstellungen",
  loadError:
    "Der Server ist gerade nicht erreichbar. Prüfe, ob er läuft, und versuch es noch einmal.",
  hermesOffline:
    "Hermes ist gerade nicht erreichbar. Prüfe, ob Hermes läuft, und versuch es noch einmal.",
  repair: {
    intro:
      "Die Reparatur sucht Hermes neu, aktualisiert den Gateway-Dienst und prüft die Verbindung. Die Daten deines Workspace bleiben, wie sie sind.",
    start: "Verbindung reparieren",
    running: "Wird repariert…",
    reason: "Meldung von Hermes",
    done: "Repariert. Novogent erreicht Hermes wieder.",
    restarting: "Repariert. Novogent startet dafür neu…",
    notDone:
      "Novogent erreicht Hermes immer noch nicht. Den Grund nennen die letzten Schritte oben.",
    failed: "Die Reparatur wurde vorzeitig abgebrochen. Versuch es noch einmal.",
    notInstalled: "Dieser Server wurde nicht so installiert, dass Novogent ihn reparieren kann.",
  },
  readOnly: "Nur die Person, die Novogent eingerichtet hat, kann das ändern.",
  mainBot: {
    fallback: "Dein Haupt-Bot",
  },
  sections: {
    label: "Bereiche der Einstellungen",
    setup: "Einrichtung",
    account: "Konto",
    company: "Workspace",
    models: "Modelle",
    notifications: "Benachrichtigungen",
    security: "Sicherheit",
    remoteAccess: "Fernzugriff",
    backups: "Backups",
    memory: "Gedächtnis",
    server: "Server",
    about: "Info",
  },
  frame: {
    person: "{{name}}, {{title}}",
    line: "{{company}} · {{person}}",
  },
  index: {
    titleEmail: "{{title}} · {{email}}",
    companyAndBots: "Workspace und Bots",
    access: "Zugriff und Sicherheit",
    services_one: "{{count}} Dienst",
    services_other: "{{count}} Dienste",
    quiet: "Ruhezeit {{start}}–{{end}}",
    devices_one: "{{count}} Gerät",
    devices_other: "{{count}} Geräte",
    version: "Version {{version}}",
    serverHealthy: "Läuft gut",
    serverDegraded: "Prüfen nötig",
    serverUnreachable: "Hermes nicht erreichbar",
  },
  account: {
    title: "Konto",
    intro: "Alle in diesem Workspace sehen deinen Namen und dein Profilbild.",
  },
  company: {
    title: "Workspace",
    intro: "Alle in diesem Workspace sehen denselben Namen, dieselbe Farbe und dasselbe Logo.",
    name: "Name",
    nameHint: "Steht neben dem Icon des Workspace, in Menüs und auf der Seite „Workspace“.",
    nameFailed: "Der Name wurde nicht gespeichert. Versuch es noch einmal.",
    saveName: "Namen speichern",
    timeZone: "Zeitzone",
    timeZoneNote:
      "Neue Routinen und die Wochenberichte richten sich nach dieser Uhr. Vorhandene Routinen behalten ihre.",
    timeZoneFailed: "Die Zeitzone wurde nicht gespeichert. Versuch es noch einmal.",
    contents: "In diesem Workspace",
    teams: "Teams",
    budget: "Budget",
    monthlyLimit: "Monatslimit",
    noLimit: "Keins",
    spent: "Diesen Monat ausgegeben",
    spentShare: "{{spent}} · {{share}} %",
  },
  rows: {
    models: "Modelle",
    modelsNone: "Noch keine",
    bots: "Bots",
    people: "Personen",
    transfer: "Umziehen und übergeben",
    server: "Server",
    remoteAccess: "Fernzugriff",
    backups: "Backups",
    backupsOn: "An",
    backupsOff: "Aus",
    security: "Anmeldung und Sicherheit",
    changes: "Änderungsverlauf",
    about: "Info",
  },
  chat: {
    title: "Chat",
    steps: "Schritte anzeigen, während ein Bot arbeitet",
    stepsNote: "Ausgeschaltet siehst du nur den letzten Schritt. Tippe darauf, um alle zu sehen.",
    lookout: "Randnotizen, während ein Bot arbeitet",
    lookoutNote:
      "Hat ein Bot länger für dich gearbeitet, wird der Chat kurz durchgesehen. Gibt es etwas, das du nicht verpassen solltest, bekommst du einen Hinweis. Das läuft auf dem Modell des Bots.",
  },
  appearance: {
    title: "Darstellung",
    theme: "Design",
    system: "System",
    light: "Hell",
    dark: "Dunkel",
    sample: "A",
    textSize: "Textgröße",
    small: "Kleiner Text",
    default: "Standardgröße",
    large: "Großer Text",
    larger: "Größerer Text",
    largest: "Größter Text",
    note: "Wird mit deinem Konto gespeichert und gilt auf jedem Gerät, auf dem du dich anmeldest.",
    companyColour: "Farbe des Workspace",
    companyColourNote:
      "Das Icon oben im Menü hat für alle diese Farbe. Wähle eine, an der du deine Workspaces leicht unterscheidest.",
    companyColourFailed: "Die Farbe wurde nicht geändert. Versuch es noch einmal.",
    companyLogo: "Logo des Workspace",
    companyLogoNote:
      "Alle sehen dieses Logo links auf breiten Bildschirmen, im Browser-Tab und in der Workspace-Liste der Desktop-App.",
    companyLogoFailed: "Das Logo wurde nicht geändert. Versuch es noch einmal.",
  },
  picture: {
    choose: "Bild auswählen",
    change: "Ändern",
    remove: "Entfernen",
    unreadable:
      "Novogent kann diese Datei nicht als Bild lesen. Wähle ein PNG, JPEG, WebP oder SVG.",
  },
  profile: {
    title: "Profil",
    picture: "Dein Profilbild",
    pictureNote: "Alle in diesem Workspace sehen es neben deinem Namen.",
    pictureFailed: "Das Profilbild wurde nicht geändert. Versuch es noch einmal.",
    name: "Name",
    nameHint: "So sehen dich andere in diesem Workspace.",
    nameEmpty: "Gib einen Namen ein.",
    nameFailed: "Der Name wurde nicht geändert. Versuch es noch einmal.",
    save: "Speichern",
    email: "E-Mail",
  },
  language: {
    title: "Sprache",
    beta: "{{name}} (Beta)",
  },
  timeZone: {
    title: "Zeitzone",
    note: "In dieser Zeitzone siehst du Uhrzeiten und gibst sie ein.",
    device: "Automatisch ({{zone}})",
    server: "Uhr des Servers",
    company: "Uhr des Workspace",
  },
  signOut: "Abmelden",
  signingOut: "Wird abgemeldet…",
  signOutFailed:
    "Das Abmelden hat nicht geklappt. Prüfe deine Verbindung und versuch es noch einmal.",
  backups: {
    title: "Backups",
    intro:
      "Novogent sichert nach deinem Zeitplan die Daten und Konten, den Arbeitsordner und das Gedächtnis des Workspace. Dazu kommen die Bots, Unterhaltungen und Routinen auf jedem verbundenen Computer.",
    unavailable:
      "Dieser Server läuft ohne Installationsordner und erstellt deshalb keine Backups. Sichere den Datenordner dort, wo er läuft.",
    unavailableRestore:
      "Um zu einem früheren Stand zurückzukehren, stopp den Container, stell sein Daten-Volume aus dem Backup der Plattform wieder her, auf der er läuft (Docker, Coolify), und starte ihn wieder.",
    off: {
      title: "Workspace nach Zeitplan sichern",
      body: "Jedes Backup wird mit einem Wiederherstellungsschlüssel verschlüsselt, den nur du hast. Ohne ihn kann niemand ein Backup öffnen, auch Novogent nicht.",
      start: "Backups einschalten",
    },
    key: {
      title: "Dein Wiederherstellungsschlüssel",
      body: "Bewahre ihn in einem Passwortmanager auf oder druck ihn aus und leg ihn an einen sicheren Ort. Er öffnet alle Backups, die ab jetzt entstehen. Novogent speichert ihn nicht und kann ihn nicht noch einmal anzeigen.",
      replacing:
        "Ältere Backups lassen sich weiterhin nur mit dem alten Schlüssel öffnen. Heb ihn auf, bis es sie nicht mehr gibt.",
      copy: "Kopieren",
      copied: "Kopiert",
      save: "Als Datei speichern",
      fileName: "novogent-wiederherstellungsschluessel.txt",
      fileText:
        "# Novogent-Wiederherstellungsschlüssel\n# Er öffnet die Backups, die mit ihm erstellt wurden: novogent restore --key-file <diese Datei> oder age -d -i <diese Datei>.\n{{key}}\n",
      saved: "Ich habe den Schlüssel gespeichert",
      turnOn: "Backups einschalten",
      useNew: "Neuen Schlüssel verwenden",
      failed: "Der Schlüssel konnte nicht erstellt werden. Versuch es noch einmal.",
    },
    status: {
      title: "Status",
      last: "Letztes Backup",
      never: "Noch keins",
      next: "Nächstes Backup",
      soon: "In wenigen Minuten",
      running: "Wird gesichert",
      now: "Jetzt sichern",
      failed: "Das letzte Backup ist fehlgeschlagen",
    },
    steps: {
      hermes: "Bots werden gesichert",
      database: "Daten von Novogent werden gesichert",
      memory: "Gedächtnis wird gesichert",
      archive: "Backup wird verschlüsselt",
      folder: "Wird in den Ordner kopiert",
      s3: "Wird in den S3-Speicher hochgeladen",
    },
    problems: {
      off: "Für Backups fehlt noch der Wiederherstellungsschlüssel.",
      notInstalled: "Dieser Server erstellt keine Backups.",
      busy: "Gerade läuft schon ein Backup oder eine Wiederherstellung. Versuch es danach noch einmal.",
      hermes:
        "Hermes konnte sich nicht sichern. Prüfe, ob Hermes läuft, und versuch es noch einmal.",
      database: "Die Daten von Novogent konnten nicht gelesen werden.",
      archive:
        "Das Backup konnte nicht geschrieben werden. Prüfe den freien Speicherplatz auf dem Server.",
    },
    missingMachines:
      "Im letzten Backup fehlen Daten von mindestens einem gekoppelten Computer. Verbinde ihn wieder und erstelle ein neues Backup, bevor du den Workspace wiederherstellst.",
    missingMemory:
      "Die Datenbank des Gedächtnisses fehlt im letzten Backup, weil der Dienst dafür nicht lief. Mehr dazu unter Einstellungen > Gedächtnis.",
    missingHermesFiles:
      "Hermes hat im letzten Backup ein paar Dateien ausgelassen. Alles andere ist enthalten.",
    folderFailed: "Das letzte Backup konnte nicht in den Ordner kopiert werden.",
    s3Failed: "Das letzte Backup konnte nicht in den S3-Speicher hochgeladen werden.",
    kept: {
      title: "Auf dem Server",
      footer_one: "Auf dem Server in {{location}}. An jedem Ort bleibt nur das neueste erhalten.",
      footer_other:
        "Auf dem Server in {{location}}. An jedem Ort bleiben die neuesten {{count}} erhalten.",
      incomplete: "Unvollständiges Backup",
      memory: "mit Gedächtnis",
      beforeRestore: "vor einer Wiederherstellung erstellt",
      download: "Backup herunterladen: {{date}}",
      none: "Das erste Backup erscheint hier, sobald es fertig ist.",
    },
    schedule: {
      title: "Zeitplan",
      shortcuts: "Schnellauswahl",
      nightly: "Jede Nacht um 04:00 Uhr",
      sixHours: "Alle 6 Stunden",
      hourly: "Jede Stunde",
      weekly: "Sonntags um 04:00 Uhr",
      label: "Cron-Ausdruck",
      hint: "Minute, Stunde, Tag des Monats, Monat und Wochentag, nach der Uhr des Servers ({{zone}}).",
      next: "Als Nächstes: {{runs}}.",
      invalid:
        "Dieser Zeitplan funktioniert nicht. Gib fünf Felder ein, z. B. 0 4 * * * für jede Nacht um 04:00 Uhr.",
      save: "Speichern",
      footer:
        "Verpasst der Server ein Backup, weil er aus ist, holt er es nach, sobald er wieder läuft. Mit „Jetzt sichern“ erstellst du jederzeit eins.",
    },
    keep: {
      title: "Aufbewahrung",
      label: "Backups pro Ort",
      roomLabel: "Maximaler Platz pro Ort (GB)",
      roomHint:
        "Ohne Angabe gibt es kein Limit. Die ältesten werden zuerst gelöscht, und das neueste bleibt, auch wenn es größer ist.",
      roomInvalid: "Gib eine ganze Zahl in GB ein oder lass das Feld leer.",
      hint: "Kommt ein neues dazu, wird das älteste gelöscht.",
      invalid: "Gib eine ganze Zahl von 1 bis {{max}} ein.",
      save: "Speichern",
    },
    folder: {
      title: "In einen Ordner kopieren",
      footer:
        "Ein Ordner auf dem Computer des Servers, etwa auf einer zweiten Festplatte oder im Ordner einer Sync-App. Jedes Backup wird auch dorthin kopiert.",
      label: "Ordner",
      hint: "Der vollständige Pfad eines vorhandenen Ordners, z. B. /mnt/backup/novogent",
      none: "Keiner",
      save: "Speichern",
      remove: "Nicht mehr kopieren",
      unwritable:
        "Novogent kann nicht in diesen Ordner schreiben. Prüfe, ob es ihn gibt und ob der Server dort schreiben darf.",
    },
    s3: {
      title: "In S3-Speicher kopieren",
      footer:
        "Amazon S3, Cloudflare R2, Backblaze B2 oder ein anderer Speicher mit S3-API. Jedes Backup wird verschlüsselt auch dorthin hochgeladen.",
      endpoint: "Endpunkt",
      endpointHint:
        "Z. B. https://<account>.r2.cloudflarestorage.com oder https://s3.eu-central-1.amazonaws.com",
      region: "Region",
      regionHint: "auto für Cloudflare R2",
      bucket: "Bucket",
      prefix: "Ordner im Bucket",
      prefixHint: "Optional, mit / am Ende, z. B. novogent/",
      accessKeyId: "Access Key ID",
      secretAccessKey: "Secret Access Key",
      secretKept: "Leer lassen, um den gespeicherten zu behalten",
      save: "Prüfen und speichern",
      remove: "Nicht mehr hochladen",
      refused:
        "Der Speicher hat die Schlüssel abgelehnt ({{code}}). Prüfe den Bucket und die Berechtigungen des Schlüssels.",
      unreachable: "Der Speicher ist nicht erreichbar. Prüfe den Endpunkt.",
      needsSecret: "Gib den Secret Access Key ein.",
    },
    recovery: {
      title: "Wiederherstellungsschlüssel",
      newKey: "Neuen Schlüssel erstellen",
      newKeyHint: "Falls jemand anderes den alten gesehen haben könnte",
    },
    turnOff: "Backups ausschalten",
    restore: {
      title: "Wiederherstellung",
      footer:
        "Novogent sichert zuerst diesen Server, damit du die Wiederherstellung rückgängig machen kannst. Sie ersetzt die Daten des Workspace und meldet alle ab. Wurde jemandem nach dem Backup ein Bot entzogen, bleibt es dabei. Auf einem neuen Computer behalten zunächst nur Admins ihre Bots. Mit „Rückgängig“ unter „Letzte Änderungen am Organigramm“ im Organigramm bekommen alle ihre Bots auf einmal zurück.",
      pairing:
        "Öffne auf jedem gekoppelten Computer die Novogent-Desktop-App. Verwende das Archiv dieses Computers aus dem wiederhergestellten Backup und einen neuen Kopplungscode aus dem Workspace.",
      start: "Backup wiederherstellen",
      startHint: "Vom Server, aus dem Ordner, dem S3-Speicher oder einer Datei auf diesem Gerät",
      noService: {
        title: "Dieser Server kann sich nicht selbst neu starten",
        body: "Novogent stoppt, um ein Backup einzuspielen, und hier gibt es keinen Dienst, der es wieder startet. Führe auf dem Computer des Servers novogent restore mit der Backup-Datei aus.",
      },
      last: "Letzte Wiederherstellung",
      stages: {
        fetching: "Backup wird aus dem S3-Speicher heruntergeladen",
        opening: "Backup wird geöffnet",
        undoPoint: "Der jetzige Stand wird gesichert, damit du zurückkannst",
        stopping: "Novogent und die Bots werden gestoppt",
        hermes: "Bots werden wiederhergestellt",
        database: "Daten von Novogent werden wiederhergestellt",
        workspace: "Arbeitsordner wird wiederhergestellt",
        memory: "Gedächtnis wird wiederhergestellt",
        starting: "Novogent wird wieder gestartet",
      },
      restarting:
        "Novogent ist gestoppt, während das Backup eingespielt wird. Danach geht es auf dieser Seite von selbst weiter.",
      done: "Dieser Server wurde aus einem Backup wiederhergestellt. Stand: {{date}}.",
      undo: "Um das rückgängig zu machen, stell das unmittelbar davor erstellte Backup ({{backup}}) mit demselben Wiederherstellungsschlüssel wieder her.",
      changedUndo:
        "Ein Teil des Backups ist schon eingespielt. Um zurückzukehren, stell das unmittelbar davor erstellte Backup ({{backup}}) mit demselben Wiederherstellungsschlüssel wieder her.",
      hermesNote: "Hermes hat einige Dateien ausgelassen.",
      hermesSays: "Meldung von Hermes",
      workspaceAside: "Der bisherige Arbeitsordner liegt jetzt auf dem Server unter {{folder}}.",
      memoryFailed:
        "Das Gedächtnis konnte nicht wiederhergestellt werden. Was fehlt, steht unter Einstellungen > Gedächtnis.",
      signIn:
        "Novogent ist mit den Konten aus dem Backup zurück. Melde dich mit den Zugangsdaten von damals an, um zu sehen, wie die Wiederherstellung ausgegangen ist.",
      signInAction: "Anmelden",
      notBack:
        "Novogent ist noch nicht zurück. Lade diese Seite in ein paar Minuten neu. Tut sich nichts, starte Novogent auf dem Computer des Servers.",
      problems: {
        notInstalled:
          "Auf diesem Server gibt es keine Installation, die sich wiederherstellen lässt.",
        noService:
          "Nach einer Wiederherstellung startet kein Dienst diesen Server neu. Führe novogent restore auf dem Computer des Servers aus.",
        busy: "Gerade läuft ein Backup oder eine andere Wiederherstellung. Versuch es danach noch einmal.",
        updating:
          "Hermes wird gerade aktualisiert. Starte die Wiederherstellung, wenn das Update fertig ist.",
        noFile: "Das Backup liegt nicht mehr dort, wo es war. Wähle es noch einmal aus.",
        fetch:
          "Das Backup konnte nicht aus dem S3-Speicher heruntergeladen werden. Prüfe „In S3-Speicher kopieren“ und versuch es noch einmal.",
        wrongKey: "Dieser Wiederherstellungsschlüssel öffnet das Backup nicht.",
        notABackup:
          "Novogent konnte dieses Backup nicht überprüfen. Wähle ein anderes vollständiges Backup.",
        undoPoint:
          "Der jetzige Stand konnte nicht gesichert werden. Deshalb wurde nichts wiederhergestellt.",
        hermesRefused:
          "Hermes hat das Backup abgelehnt und nichts wiederhergestellt. Dieses Novogent ist unverändert.",
        failed: "Die Wiederherstellung wurde vorzeitig abgebrochen.",
        lost: "Die Wiederherstellung endete, ohne ein Ergebnis zu melden.",
      },
      sheet: {
        title: "Backup wiederherstellen",
        description: "Das Backup, das du auswählst, ersetzt die Workspace-Daten auf diesem Server.",
        backup: "Backup",
        choose: "Backup auswählen",
        loadFailed: "Die Backups können gerade nicht aufgelistet werden.",
        none: "Hier gibt es noch kein Backup. Lade eins von diesem Gerät hoch.",
        incomplete:
          "Um den Workspace wiederherzustellen, brauchst du ein vollständiges Backup. Wähle ein anderes oder lade eine Datei hoch.",
        unverified: "Nicht überprüft",
        checkOnOpen:
          "Diese Datei wurde noch nicht überprüft. Novogent prüft sie mit deinem Wiederherstellungsschlüssel, bevor Daten ersetzt werden.",
        places: {
          here: "Auf dem Server",
          folder: "Im Ordner",
          s3: "Im S3-Speicher",
        },
        unread: {
          folder:
            "Der Ordner für die Backups konnte nicht gelesen werden. Die Backups darin fehlen deshalb in der Liste.",
          s3: "Der S3-Speicher war nicht erreichbar. Die Backups darin fehlen deshalb in der Liste.",
        },
        upload: "Backup-Datei hochladen",
        uploading: "{{name}} wird hochgeladen: {{percent}}",
        uploaded: "Von diesem Gerät: {{name}}",
        uploadFailed: "Das Hochladen wurde abgebrochen. Versuch es noch einmal.",
        uploadNoRoom:
          "Auf dem Server ist nicht genug Platz für dieses Backup. Gib Speicherplatz frei und versuch es noch einmal.",
        cancelUpload: "Hochladen abbrechen",
        key: "Wiederherstellungsschlüssel",
        keyHint:
          "Der Schlüssel, den du beim Einschalten der Backups gespeichert hast. Er beginnt mit AGE-SECRET-KEY-PQ-1.",
        warning:
          "Novogent sichert die aktuellen Daten, ersetzt sie und meldet alle ab. Melde dich nach dem Neustart mit einem Konto aus dem Backup an.",
        run: "Wiederherstellen",
      },
    },
    moving: {
      title: "Umzug auf einen anderen Computer",
      steps:
        "Erstelle ein vollständiges Backup und schalte den alten Server aus, damit die Bots nur an einem Ort laufen. Installiere Novogent auf dem neuen Computer. Öffne dort Einstellungen > Backups und lade die Datei hoch oder wähle den Ordner oder S3-Speicher, in dem das Backup liegt. Stell es dann mit deinem Wiederherstellungsschlüssel wieder her.",
    },
  },
  remoteAccess: {
    title: "Fernzugriff",
    intro:
      "Wie Handys und andere Computer dieses Novogent erreichen, zu Hause, im Büro oder unterwegs.",
    now: "Aktuell",
    alsoAt: "Auch erreichbar unter {{addresses}}.",
    choose: "Umstellen auf",
    kinds: {
      local: "Nur dieser Computer",
      lan: "Lokales Netzwerk",
      cloudflare: "Cloudflare Tunnel",
      cloudflareToken: "Cloudflare Tunnel mit Token",
      tailscale: "Tailscale",
      proxy: "Eigene Domain und Reverse-Proxy",
    },
    hints: {
      local: "Öffnet sich nur auf diesem Computer, unter {{address}}.",
      lan: "Geräte im selben Netzwerk erreichen Novogent unter {{address}}. Passkeys und Benachrichtigungen brauchen HTTPS, melde dich dort also mit deinem Passwort an.",
      lanNone: "Dieser Computer hat keine Adresse im lokalen Netzwerk.",
      cloudflare:
        "Empfohlen für den Zugriff von überall: eine feste https-Adresse unter deiner eigenen Domain, ganz ohne offenen Port. Du brauchst ein Cloudflare-Konto, in dem die Domain liegt.",
      cloudflareToken:
        "Für einen Tunnel, den du im Cloudflare-Dashboard erstellst: Füge sein Token hier ein.",
      tailscaleReady:
        "Deine Geräte im Tailnet erreichen Novogent unter https://{{name}}, solange Tailscale an ist.",
      tailscaleStopped: "Tailscale ist auf diesem Computer installiert, aber nicht verbunden.",
      tailscaleMissing: "Tailscale ist auf diesem Computer nicht installiert.",
      proxy: "Caddy, nginx oder ein anderer Reverse-Proxy, den du vor diesem Computer betreibst.",
    },
    hostname: "Adresse unter deiner Domain",
    hostnameHint:
      "Z. B. novogent.example.com, ohne https://. Die Domain muss in deinem Cloudflare-Konto liegen.",
    signedIn: "Dieser Computer ist bei Cloudflare angemeldet.",
    signInFirst:
      "Cloudflare verlangt zuerst eine Anmeldung: Hier erscheint ein Link, dort wählst du die Domain aus und bestätigst.",
    tokenSteps:
      "Öffne im Cloudflare-Dashboard Zero Trust, Networks, Tunnels und erstelle einen Tunnel (Cloudflared). Füge einen Public Hostname mit dem Service http://127.0.0.1:{{port}} hinzu. Kopiere dann das Token aus dem Installationsbefehl, der dort steht: den langen Text nach --token.",
    tokenStepsSocket:
      "Öffne im Cloudflare-Dashboard Zero Trust, Networks, Tunnels und erstelle einen Tunnel (Cloudflared). Füge einen Public Hostname mit dem Service unix:{{socket}} hinzu. Kopiere dann das Token aus dem Installationsbefehl, der dort steht: den langen Text nach --token.",
    token: "Tunnel-Token",
    tokenHint: "Es bleibt auf diesem Computer, und nur Novogent kann es lesen.",
    proxyUrl: "Die Adresse, die alle öffnen",
    proxyUrlHint: "Z. B. https://novogent.example.com.",
    remoteProxy: "Der Proxy läuft auf einem anderen Computer",
    remoteProxyHint: "Novogent ist dann im Netzwerk erreichbar, nicht nur auf diesem Computer.",
    proxyAddress: "IP-Adresse des Proxy-Computers",
    proxyAddressHint:
      "Z. B. 192.168.1.10. Novogent begrenzt die Anmeldeversuche pro Person und erfährt nur über diese Adresse, von wem sie kommen.",
    leaving:
      "Die Adresse dieser Seite, {{address}}, funktioniert nach der Änderung nicht mehr. Öffne dann {{next}}. Auf diesem Computer geht immer http://localhost:{{port}}.",
    passkeys:
      "Ein Passkey funktioniert nur unter der Adresse, unter der er erstellt wurde. Melde dich unter der neuen Adresse einmal mit deinem Passwort an und füge dort einen Passkey hinzu.",
    apply: "Übernehmen",
    applying: "Wird übernommen…",
    stop: "Stoppen",
    stopped: "Gestoppt. Es wurde nichts geändert.",
    steps: {
      download: "cloudflared wird heruntergeladen",
      signIn: "Warten auf die Anmeldung bei Cloudflare",
      tunnel: "Tunnel wird eingerichtet",
      route: "Adresse wird mit dem Tunnel verbunden",
      serve: "Tailnet-Adresse wird eingeschaltet",
    },
    starting: "Wird gestartet",
    signInTitle: "Bei Cloudflare anmelden",
    signInBody:
      "Öffne die Anmeldung, wähle die Domain und bestätige. Danach geht es hier von selbst weiter. Der Link funktioniert auf jedem Gerät.",
    signInOpen: "Cloudflare-Anmeldung öffnen",
    restarting: "Gespeichert. Novogent startet mit der neuen Adresse neu…",
    back: "Fernzugriff geändert. Novogent ist unter {{address}} erreichbar.",
    elsewhere:
      "Gespeichert. Diese Adresse funktioniert ab jetzt nicht mehr. Öffne Novogent unter der neuen.",
    openNew: "{{address}} öffnen",
    later: "Gespeichert. Das gilt ab dem nächsten Start von Novogent.",
    timeout: "Novogent ist noch nicht zurück. Warte einen Moment und lade die Seite dann neu.",
    proxySettings: "Übernimm diese Einstellungen in deinen Proxy. Sie liegen auch in {{folder}}.",
    done: "Fertig",
    tryAgain: "Erneut versuchen",
    replaceRecord: "Hierher umleiten",
    notInstalled:
      "Dieses Novogent läuft ohne das Installationsprogramm, zum Beispiel in einem Container. Die Adresse wird deshalb dort eingestellt, wo es läuft.",
    answersAt: "Erreichbar unter {{addresses}}.",
    problems: {
      busy: "Gerade läuft eine andere Änderung. Versuch es danach noch einmal.",
      notInstalled:
        "Dieses Novogent läuft ohne das Installationsprogramm. Die Adresse wird deshalb dort eingestellt, wo es läuft.",
      hostname: "Gib eine Adresse wie novogent.example.com ein, ohne https://.",
      token: "Das sieht nicht nach einem Tunnel-Token aus.",
      proxyUrl: "Gib eine vollständige Adresse ein, z. B. https://novogent.example.com.",
      proxyAddress: "Gib eine IP-Adresse ein, z. B. 192.168.1.10.",
      noLanAddress: "Dieser Computer hat keine Adresse im lokalen Netzwerk.",
      download:
        "cloudflared konnte nicht heruntergeladen werden. Prüfe die Internetverbindung dieses Computers und versuch es noch einmal.",
      signIn:
        "Die Anmeldung bei Cloudflare wurde nicht abgeschlossen. Versuch es noch einmal und bestätige auf der Seite, die sich öffnet.",
      tunnel: "Cloudflare hat den Tunnel nicht eingerichtet. Versuch es gleich noch einmal.",
      recordExists: "{{host}} führt schon woandershin. Stattdessen auf diesen Tunnel umleiten?",
      route:
        "Cloudflare hat die Adresse nicht erstellt. Prüfe, ob die Domain in dem Cloudflare-Konto liegt, mit dem du dich angemeldet hast.",
      tailscaleMissing:
        "Tailscale ist auf diesem Computer nicht installiert. Installiere es von tailscale.com, verbinde es und versuch es noch einmal.",
      tailscaleStopped:
        "Tailscale ist installiert, aber nicht verbunden. Verbinde es und versuch es noch einmal.",
      addressUsed:
        "Diese Adresse nutzt schon ein anderer Workspace. Wähle einen anderen Hostnamen.",
      tailscaleServe:
        "Tailscale hat die Adresse nicht geöffnet. Vielleicht muss HTTPS für das Tailnet erst in der Admin Console von Tailscale eingeschaltet werden.",
      failed: "Der Fernzugriff konnte nicht geändert werden. Versuch es noch einmal.",
    },
  },
  keepAwake: {
    title: "Diesen Computer wach halten",
    off: "Aus",
    offHint: "Der Computer geht wie gewohnt in den Ruhezustand, auch während Bots arbeiten.",
    working: "Während Bots arbeiten",
    workingHint: "Der Computer bleibt wach, solange ein Bot darauf arbeitet.",
    always: "Immer",
    alwaysHint: "Der Computer bleibt wach, solange Novogent läuft.",
    holding: "Wird gerade wach gehalten.",
    resting: "Wird gerade nicht wach gehalten.",
    lid: "Wenn du den Laptop zuklappst, geht er trotzdem in den Ruhezustand.",
    notHere:
      "Novogent läuft hier in einem Container und kann den Computer nicht wach halten. Stell den Ruhezustand auf dem Computer ein, auf dem der Container läuft.",
    failed: "Das konnte nicht geändert werden. Versuch es noch einmal.",
  },
  health: {
    title: "Zustand",
    logs: "Protokolle",
    logsLine: "Was Hermes und dieser Server bei der Arbeit aufgezeichnet haben",
    hermesLogs: "Was Hermes auf diesem Computer aufgezeichnet hat",
    issues: "Probleme in den Einstellungen",
    issuesNone: "Hermes findet auf diesem Computer bei keinem Bot Probleme in den Einstellungen.",
    issuesCount_one: "{{count}} Problem",
    issuesCount_other: "{{count}} Probleme",
    issuesFailed: "Die Probleme in den Einstellungen konnten nicht gelesen werden.",
    codex:
      "Bei OpenAI-Modellen antwortet für diesen Bot Codex statt Hermes. Novogent unterstützt das nicht: Der Bot kann dort weder sein Gedächtnis noch die Tools von Novogent nutzen.",
    codexLeave: "Hermes verwenden",
    codexLeaveFor: "Hermes für {{name}} verwenden",
    codexLeft: "Ab der nächsten Nachricht antwortet Hermes für {{name}}",
    codexFailed: "Das konnte nicht geändert werden. Versuch es noch einmal.",
    error: "Fehler",
    warning: "Warnung",
    audit: "Sicherheitsprüfung",
    auditRun: "Jetzt prüfen",
    auditRunning: "Die Pakete, auf denen Hermes läuft, werden geprüft…",
    auditNever: "Noch nicht geprüft",
    auditClean_one: "Keine bekannten Sicherheitslücken in {{count}} Paket",
    auditClean_other: "Keine bekannten Sicherheitslücken in {{count}} Paketen",
    auditFound_one: "{{count}} bekannte Sicherheitslücke, geprüfte Pakete: {{components}}",
    auditFound_other: "{{count}} bekannte Sicherheitslücken, geprüfte Pakete: {{components}}",
    auditAt: "Geprüft: {{day}}, {{time}}",
    auditFailed: "Die Prüfung wurde nicht abgeschlossen. Meldung von Hermes:",
    auditStartFailed: "Die Prüfung konnte nicht gestartet werden. Versuch es noch einmal.",
    auditPrivacy:
      "Hermes prüft die Pakete, die Hermes selbst, die Plugins und die Verbindungen des Standard-Bots auf diesem Computer nutzen. Nur Namen und Versionen der Pakete gehen an OSV.dev, eine öffentliche Datenbank für Sicherheitslücken.",
    fixedIn: "Behoben in {{versions}}",
    noFix: "Noch keine Version, die das behebt",
    severity: {
      critical: "Kritisch",
      high: "Hoch",
      moderate: "Mittel",
      low: "Niedrig",
      unknown: "Nicht bewertet",
    },
  },
  logs: {
    title: "Protokolle",
    intro:
      "Die neuesten Zeilen, die allerneueste am Ende. Sie können enthalten, was ein Bot gelesen oder geschrieben hat, deshalb siehst nur du sie.",
    source: "Protokoll",
    bot: "Bot",
    level: "Stufe",
    search: "Suchen",
    searchHint: "Zeigt nur Zeilen mit diesen Wörtern.",
    refresh: "Aktualisieren",
    sources: {
      errors: "Fehler",
      agent: "Arbeit der Bots",
      gateway: "Gateway",
      mcp: "Verbindungen",
      update: "Hermes-Updates",
      server: "Novogent-Server",
    },
    levels: {
      all: "Alle",
      info: "Info",
      warning: "Warnungen",
      error: "Fehler",
    },
    lines: "Protokollzeilen",
    empty: "Keine passenden Zeilen gefunden.",
    noServerLog:
      "Dieser Server ist hier nicht als Dienst installiert. Sein Protokoll findest du dort, wo Novogent gestartet wurde.",
    failed: "Das Protokoll konnte nicht gelesen werden.",
  },
  server: {
    title: "Server",
    intro: "So läuft Hermes auf diesem Computer.",
    status: "Status",
    healthy: "Läuft gut",
    degraded: "Prüfen nötig",
    hermes: "Hermes",
    plugin: "Novogent-Plugin",
    pluginOff: "Nicht eingeschaltet",
    pluginStopped:
      "Die Funktionen des Workspace bleiben ausgeblendet, bis das Plugin eingeschaltet ist. Bitte {{name}} im Chat, das Plugin novogent in Hermes einzuschalten.",
    background: "Messenger und Routinen",
    running: "Läuft",
    stopped: "Gestoppt",
    backgroundStopped:
      "Routinen und Messenger warten, bis das wieder läuft. Bitte {{name}} im Chat, es zu starten.",
    storage: "Datenspeicher",
    storageOk: "In Ordnung",
    storageDegraded: "Prüfen nötig",
    unknown: "Unbekannt",
    apps: "Messenger",
    appsCount: "{{connected}} von {{configured}} verbunden",
    memory: "Arbeitsspeicher",
    disk: "Festplatte",
    free: "{{free}} von {{total}} frei",
    memoryElevated: "Der Arbeitsspeicher wird knapp. Bots können langsamer werden.",
    memoryCritical:
      "Der Arbeitsspeicher ist fast voll. Hermes kann anhalten, bis wieder etwas frei ist.",
    diskElevated: "Der Speicherplatz wird knapp.",
    diskCritical:
      "Die Festplatte ist fast voll. Neue Arbeit wird vielleicht nicht gespeichert, bis wieder Platz ist.",
    data: "Wo Hermes Daten speichert",
    dataLine:
      "Hier speichert Hermes die Chats, das Gedächtnis, die Routinen und das Aufgaben-Board dieses Computers.",
    update: "Hermes-Updates",
    checking: "Wird geprüft…",
    upToDate: "Auf dem neuesten Stand",
    updateAvailable: "Ein neueres Hermes ist verfügbar",
    behind_one: "{{count}} Änderung im Rückstand",
    behind_other: "{{count}} Änderungen im Rückstand",
    updateUnknown: "Novogent kann gerade nicht nach Updates suchen.",
  },
  workspaces: {
    title: "Andere Workspaces auf diesem Server",
    refresh: "Workspaces aktualisieren",
    loadFailed: "Die Liste der Workspaces konnte nicht geladen werden. Aktualisiere sie.",
    empty: "Das ist der einzige Workspace auf diesem Server.",
    name: "Name des neuen Workspace",
    hint: "Jeder Workspace hat eigene Konten, Bots und Dateien.",
    invalid: "Gib einen Namen mit 1 bis 80 Zeichen ein.",
    create: "Workspace erstellen",
    making:
      "Das kann etwa eine Minute dauern, dann öffnet er sich von selbst. Wenn du diese Seite verlässt, läuft die Einrichtung weiter, und du kannst den Workspace in den Einstellungen öffnen.",
    steps: {
      hermes: "Sein eigener Platz in Hermes",
      plugin: "Die Verbindung zwischen Hermes und Novogent",
      start: "Seine Datenbank und der erste Start",
    },
    createFailed:
      "Es ist unklar, ob der neue Workspace erstellt wurde. Sieh in der Liste nach, bevor du es noch einmal versuchst.",
    open: "Öffnen",
    openNamed: "{{name}} öffnen",
    openFailed: "Dieser Workspace konnte nicht geöffnet werden. Versuch es noch einmal.",
    unavailable: "Nicht verfügbar. Aktualisiere die Liste, um es noch einmal zu prüfen.",
  },
  machines: {
    title: "Hermes-Computer",
    primary: "Dieser Server",
    unnamed: "Computer {{id}}",
    add: "Weiteren Computer koppeln",
    empty: "Noch keine Computer gekoppelt.",
    refresh: "Computer aktualisieren",
    loadFailed: "Die Computer dieses Workspace konnten nicht geladen werden.",
    state: {
      online: "Online",
      pending: "Prüfung steht aus",
      offline: "Offline",
      paused: "Pausiert",
      unpaired: "Kopplung nötig",
    },
    pending:
      "Hier beginnt keine Arbeit, bis Novogent die Regeln, Budgets, Plugins und den Dateizugriff des Workspace geprüft hat.",
    paused: "Verbinde diesen Computer wieder, damit er auf den Workspace zugreifen kann.",
    unpaired: "Erstelle einen neuen Kopplungscode, um diesen Computer wieder zu verbinden.",
    address: "Adresse des Computers",
    version: "Hermes-Version",
    identity: "ID der Hermes-Installation",
    seen: "Zuletzt verbunden",
    never: "Nie",
    capabilities: "Gemeldete Funktionen",
    pluginFailed: "Das Novogent-Plugin konnte nicht geprüft werden.",
    noModules: "Keine Module",
    roster: "Bot-Liste",
    busyInput: "Nachrichten, während ein Bot arbeitet",
    none: "Keine gemeldet",
    name: "Name des Computers",
    invalid:
      "Verwende 1 bis 64 Zeichen. Erlaubt sind Buchstaben, Ziffern, Leerzeichen, Punkte, Unterstriche, Bindestriche und Klammern.",
    create: "Kopplungscode holen",
    pairHelp:
      "Öffne auf dem anderen Computer das Installationsprogramm der Begleit-App. Gib dort die HTTPS-Adresse deines Workspace und diesen Einmalcode ein.",
    expires: "Dieser Code läuft um {{time}} Uhr ab und verschwindet, wenn du das Fenster schließt.",
    expired: "Der Code ist abgelaufen. Schließe das Fenster und hol dir einen neuen.",
    pairFailed:
      "Es kam kein Code an. Sieh in der Liste der Computer nach, bevor du es noch einmal versuchst.",
    rename: "Umbenennen",
    save: "Namen speichern",
    test: "Verbindung testen",
    testing: "Verbindung wird getestet…",
    testOk: "Der Computer hat geantwortet.",
    testFailed: "Keine Antwort. Prüfe, ob die Begleit-App läuft, und versuch es noch einmal.",
    disconnect: "Verbindung pausieren",
    reconnect: "Wieder verbinden",
    rotate: "Kopplungsschlüssel ersetzen",
    recoveryId: "Computer-ID für die Wiederherstellung aus einem Backup",
    rotateWarning:
      "Sobald du einen Code erstellst, ist der jetzige Schlüssel ungültig. Der Computer muss dann neu gekoppelt werden, bevor er sich wieder verbinden kann.",
    revoke: "Zugriff entziehen",
    revokeWarning:
      "Dieser Computer verliert endgültig den Zugriff auf den Workspace. Das lässt sich nicht rückgängig machen. Die Daten auf dem anderen Computer bleiben dort.",
    saving: "Änderungen werden gespeichert…",
    failed:
      "Es ist unklar, ob die Änderung angekommen ist. Aktualisiere die Liste der Computer, bevor du es noch einmal versuchst.",
  },
  maintenanceRisk:
    "Die Wartung kann auch die Arbeit auf diesen Computern unterbrechen: {{names}}. Verbinde Computer wieder, die offline sind, und stimme Update oder Reparatur auf allen ab, die sich ein Hermes teilen.",
  unknownMachine: "unbekannter Computer",
  updates: {
    title: "Novogent-Updates",
    notSetUp:
      "In dieser Version sind automatische Updates nicht eingerichtet. Novogent sucht nicht von selbst nach neuen Versionen.",
    neverChecked: "Noch nicht geprüft",
    checked: "Auf dem neuesten Stand. Zuletzt geprüft: {{time}}.",
    checkedWaiting: "Zuletzt geprüft: {{time}}",
    check: "Jetzt prüfen",
    checking: "Wird geprüft…",
    checkFailed: "Die Suche nach Updates hat nicht geklappt. Versuch es noch einmal.",
    loadFailed: "Die Novogent-Updates konnten nicht geladen werden.",
    problem: {
      unreachable:
        "Bei der letzten Prüfung kam keine Antwort. Novogent versucht es innerhalb von etwa einer Stunde noch einmal.",
      refused:
        "Die letzte Prüfung hat etwas gefunden, das nicht vom Novogent-Team signiert ist. Es wurde nicht verwendet, und diese Version läuft weiter.",
      tooNew:
        "Es gibt eine neue Version, die dieses Novogent nicht lesen kann. Führe auf dem Server novogent update aus oder installiere die neueste Desktop-App.",
      older:
        "Die letzte Prüfung hat eine Version gefunden, die älter ist als eine schon bekannte. Sie wurde nicht verwendet.",
    },
    quiet: {
      unreached:
        "Novogent erreicht seine Update-Adresse seit zwei Wochen nicht. Vielleicht fehlen deshalb Sicherheitsupdates. Prüfe die Internetverbindung des Servers.",
      old: "Novogent hat seit Monaten nichts Neues gefunden. Falls du von einer neueren Version weißt, erreicht dieser Server sie vielleicht nicht.",
    },
    waitingTitle: "Novogent {{version}}",
    urgency: {
      urgent: "Dringendes Sicherheitsupdate",
      security: "Sicherheitsupdate",
      ordinary: "Neue Version",
    },
    when: "Installiert sich von selbst, sobald deine Bots mit ihrer Arbeit fertig sind. Frühestens: {{from}}. Spätestens: {{latest}}.",
    postponed:
      "Verschoben bis {{from}}. Danach installiert sich das Update von selbst. Spätestens: {{latest}}.",
    hold: {
      ordinary: "Du entscheidest, wann sie installiert wird.",
      hermes:
        "Dafür ist Hermes {{hermes}} oder neuer nötig. Aktualisiere zuerst weiter unten Hermes. Ein Hermes-Update lässt sich nicht rückgängig machen, deshalb startet Novogent es nicht von selbst.",
      shared:
        "Ein anderes Novogent auf diesem Computer nutzt dasselbe Hermes, deshalb installiert sich das Update nicht von selbst. Installiere es hier, wenn es gut passt.",
      off: "Die automatische Installation ist aus, das Update wartet auf dich.",
      takenBack:
        "Jemand ist zur Version davor zurückgekehrt, deshalb installiert sich das Update nicht von selbst.",
      failed:
        "Die Installation ist mehrmals fehlgeschlagen, deshalb versucht Novogent es nicht noch einmal von selbst.",
    },
    way: {
      container:
        "Dieses Novogent läuft aus einem Docker-Image. Neue Versionen bekommst du, wenn du das Image dort aktualisierst, wo du es hostest.",
      noService:
        "Dieser Server hat keinen Hintergrunddienst und kann sich deshalb nicht selbst neu starten. Neue Versionen bekommst du, wenn du auf dem Server novogent update ausführst.",
      development: "Das ist eine Entwicklungskopie. Neue Versionen kommen mit dem Code.",
      workspace:
        "Der erste Workspace auf diesem Server kümmert sich für alle um die Updates. Du findest sie in dessen Einstellungen.",
    },
    notes: "Was sich ändert",
    install: "Jetzt installieren",
    postpone: "Um einen Tag verschieben",
    installHint:
      "Während der Installation ist Novogent ein bis zwei Minuten nicht erreichbar. Deine Bots arbeiten weiter.",
    failedAction: "Das hat nicht geklappt. Die Seite zeigt jetzt den aktuellen Stand.",
    running: {
      starting: "Novogent {{version}} wird installiert. Vorbereitung läuft…",
      downloading: "Novogent {{version}} wird installiert. Download läuft…",
      checking: "Novogent {{version}} wird installiert. Download wird geprüft…",
      installing:
        "Novogent {{version}} wird installiert. Novogent ist gleich ein bis zwei Minuten nicht erreichbar…",
    },
    lastDone: "Novogent {{version}} wurde installiert: {{time}}.",
    lastFailed: "Novogent {{version}} konnte nicht installiert werden: {{time}}. {{why}}",
    why: {
      busy: "Gerade lief ein Backup oder eine andere Änderung. Novogent versucht es noch einmal.",
      download: "Der Download wurde nicht abgeschlossen.",
      refused: "Der Download war nicht die signierte Version und wurde deshalb nicht verwendet.",
      hermes: "Das installierte Hermes ist dafür zu alt.",
      update: "Die vorherige Version läuft weiter.",
      interrupted: "Die Installation wurde unterbrochen, die vorherige Version läuft weiter.",
    },
    automatic: "Sicherheitsupdates automatisch installieren",
    automaticHint:
      "Du bekommst jeweils davor und danach eine Nachricht. Andere Updates warten, bis du sie installierst.",
    automaticFailed: "Das konnte nicht geändert werden. Versuch es noch einmal.",
    tell: {
      willTitle: "Novogent {{version}} behebt ein Sicherheitsproblem",
      willBody:
        "Das Update installiert sich von selbst, sobald deine Bots mit ihrer Arbeit fertig sind. Frühestens: {{from}}. Spätestens: {{latest}}. Unter Einstellungen > Server kannst du es verschieben.\n\n{{notes}}",
      newTitle: "Novogent {{version}} ist da",
      newBody: "Installiere es unter Einstellungen > Server, wenn es dir passt.\n\n{{notes}}",
      needsTitle: "Novogent {{version}} behebt ein Sicherheitsproblem und braucht dich",
      needs: {
        hermes:
          "Dafür ist Hermes {{hermes}} oder neuer nötig. Ein Hermes-Update lässt sich nicht rückgängig machen. Aktualisiere deshalb unter Einstellungen > Server zuerst Hermes und installiere dort dann Novogent.",
        shared:
          "Ein anderes Novogent auf diesem Computer nutzt dasselbe Hermes, deshalb installiert sich das Update nicht von selbst. Installiere es unter Einstellungen > Server, wenn es gut passt.",
        off: "Die automatische Installation ist aus. Installiere das Update unter Einstellungen > Server.",
        container:
          "Dieses Novogent läuft aus einem Docker-Image. Aktualisiere das Image dort, wo du es hostest.",
        noService: "Führe zum Installieren auf dem Server novogent update aus.",
      },
      doneTitle: "Novogent {{version}} ist installiert",
      doneBody: "Das Update hat Version {{from}} ersetzt. Alles läuft wieder.",
      failedTitle: "Novogent {{version}} konnte nicht installiert werden",
      failedBody:
        "Version {{from}} läuft weiter, und Novogent versucht es nicht noch einmal von selbst. Was passiert ist, steht unter Einstellungen > Server.",
      failedAgain:
        "Version {{from}} läuft weiter. Novogent versucht es von selbst noch einmal. Was passiert ist, steht unter Einstellungen > Server.",
      quietTitle: "Novogent verpasst vielleicht Updates",
      quietBody:
        "Dieser Server hat schon lange keinen neuen Hinweis auf Updates bekommen. Den Grund findest du unter Einstellungen > Server.",
    },
  },
  hermesUpdate: {
    start: "Aktualisieren",
    startUntested: "Trotzdem aktualisieren",
    untested: "Hermes {{version}} ist da, aber noch nicht mit diesem Novogent getestet",
    untestedAny: "Ein neueres Hermes ist da, aber noch nicht mit diesem Novogent getestet",
    untestedHint:
      "Die getestete Version kommt mit einem Update von Novogent. Wenn du Hermes jetzt aktualisierst, funktionieren Teile von Novogent vielleicht nicht mehr, und Novogent kann Hermes nicht auf die alte Version zurücksetzen.",
    ahead: "Hermes {{version}} ist neuer als die Version, mit der dieses Novogent getestet wurde",
    aheadFine:
      "Alles, was Novogent aufruft, ist noch da. Ob sich Hermes anders verhält, ist hier nicht zu sehen.",
    aheadUnknown: "Novogent konnte nicht prüfen, ob alles, was es aufruft, noch da ist.",
    aheadAffected:
      "Diese Teile funktionieren vielleicht nicht, bis Novogent aktualisiert ist: {{parts}}. Hermes bietet etwas nicht mehr an, das sie aufrufen.",
    part: {
      connection: "die Verbindung zu Hermes",
      plugin: "das Novogent-Plugin in Hermes",
      chat: "Chat",
      bots: "Bots",
      groups: "Gruppen",
      models: "Modelle und Konten",
      connections: "Verbindungen",
      passwords: "Passwörter und Schlüssel",
      abilities: "Fähigkeiten",
      tasks: "Aufgaben",
      routines: "Routinen",
      memory: "Gedächtnis",
      files: "Dateien",
      messaging: "Messenger",
      computer: "der Computer der Bots",
      voice: "Stimme",
      apps: "Apps",
      settings: "Servereinstellungen",
    },
    starting: "Update wird gestartet…",
    waiting: "Es wird noch gearbeitet: {{names}}. Bis das erledigt ist, ändert Hermes nichts.",
    waitingAnyone:
      "Das Update wartet, bis die laufende Arbeit erledigt ist. Bis dahin ändert Hermes nichts.",
    waitLeft_one:
      "Dauert die Arbeit länger als {{count}} Minute, bricht das Update ab, ohne etwas zu ändern.",
    waitLeft_other:
      "Dauert die Arbeit länger als {{count}} Minuten, bricht das Update ab, ohne etwas zu ändern.",
    stopWork: "Arbeit stoppen und jetzt aktualisieren",
    cancel: "Update abbrechen",
    cancelling: "Update wird abgebrochen…",
    updating: "Hermes wird aktualisiert…",
    fitting: "Hermes ist aktualisiert. Novogent stellt sich darauf ein…",
    steps: "Schritte von Hermes",
    passed: "Diese Auswahl gibt es nicht mehr.",
    restarting: "Das neue Hermes ist installiert. Novogent startet dafür neu…",
    restartingVersion: "Hermes {{version}} ist installiert. Novogent startet dafür neu…",
    done: "Das neue Hermes ist bereit, und deine Bots sind wieder erreichbar.",
    doneVersion: "Hermes {{version}} ist bereit, und deine Bots sind wieder erreichbar.",
    note: "Eine Sache überlässt Hermes dir:",
    notReached:
      "Hermes wurde aktualisiert, aber Novogent erreicht es noch nicht. Reparier die Verbindung, dann geht es wieder.",
    failed:
      "Das Update wurde nicht abgeschlossen. Falls ein Bot nicht antwortet, reparier die Verbindung.",
    refused: "Hermes hat das Update nicht gestartet.",
    lost: "Novogent weiß nicht, wie weit das Update ist. Sieh gleich noch einmal nach und reparier die Verbindung, falls ein Bot nicht antwortet.",
    cancelled: "Das Update wurde abgebrochen. Es wurde nichts geändert.",
    notInstalled:
      "Dieser Server wurde nicht so installiert, dass Novogent ihn aktualisieren kann. Hermes wird deshalb dort aktualisiert, wo es installiert wurde.",
    elsewhere:
      "Dieses Hermes wird nicht hier aktualisiert, sondern mit seiner Umgebung, etwa dem Container-Image.",
    hermesSays: "Meldung von Hermes",
  },
  whatsNew: {
    title: "Neuigkeiten",
    heading: "Neu in Novogent {{version}}",
    intro: "Novogent wurde aktualisiert. Das ist neu.",
    row: "Neuigkeiten",
    rowHint: "Was in dieser Version von Novogent neu ist",
    done: "Verstanden",
    open: "Öffnen",
    notes: {
      makingBot: {
        title: "Sieh zu, wie ein neuer Bot entsteht",
        body: "Während Hermes einen neuen Bot einrichtet, zeigt dessen Seite jeden fertigen Schritt. Du kannst sie verlassen, der Bot wird trotzdem erstellt.",
      },
      languageLook: {
        title: "Von Anfang an deine Sprache und dein Design",
        body: "Wer neu dazukommt, wählt zuerst Sprache und Design für das Gerät. Vorausgewählt ist die Sprache des Geräts, sonst Englisch.",
      },
      securityUpdates: {
        title: "Sicherheitsupdates installieren sich von selbst",
        body: "Novogent installiert seine Sicherheitsupdates jetzt selbst und sagt den Admins Bescheid. Wo das nicht geht, etwa in Docker, sehen sie einen Hinweis, was zu tun ist. Unter Einstellungen > Server können Admins die automatische Installation ausschalten.",
      },
      botsCall: {
        title: "Bots können dich anrufen",
        body: "Ein Bot kann dich in Novogent anrufen, wenn du darum gebeten hast oder wenn es etwas Wichtiges gibt. Du bestimmst, welche Bots anrufen dürfen und wann.",
      },
      setupInChat: {
        title: "Novogent im Chat mit einem Bot einrichten",
        body: "Der Haupt-Bot führt Admins im Chat durch die Einrichtung und erledigt nach einem Ja das meiste selbst.",
      },
      designedCards: {
        title: "Schönere Karten von deinen Bots",
        body: "Was ein Bot in einer Antwort zeichnet, steht jetzt auf einer Karte mit Abstand zum Rand und mit eigenen Schriften und Icons. Bots bauen auf fünfzehn fertigen Designs auf und erfahren, wenn Text schlecht lesbar war oder über die Karte hinausging.",
      },
      cardsEverywhere: {
        title: "Gezeichnete Karten brauchen nichts von außen",
        body: "Eine Karte, die ein Bot zeichnet, wartet nicht mehr auf Schriften oder Stile von anderen Websites. Du siehst sie auch, wenn du Novogent unter einer Adresse ohne https öffnest.",
      },
      repliesStay: {
        title: "Antworten bleiben, wo sie sind",
        body: "Eine Antwort oder eine daraus geöffnete Vollbildseite schließt sich nicht mehr und verschwindet auch nicht kurz, wenn gleich danach die nächste Antwort des Bots beginnt.",
      },
      onAMac: {
        title: "Auf einem Mac getestet",
        body: "Auf einem Mac mit Apple-Chip liefen jetzt die Desktop-App, der Server im Hintergrund, seine Updates und Cloudflare Tunnel.",
      },
      pullToRefresh: {
        title: "Auf dem Handy zum Aktualisieren ziehen",
        body: "Liegt die App auf dem Home-Bildschirm deines Handys, zieh eine Seite ganz oben nach unten. Sie lädt dann in der neuesten Version neu.",
      },
      pagesAfterUpdate: {
        title: "Seiten öffnen sich nach einem Update",
        body: "Eine Seite, die schon vor einem Update offen war, lädt die neue Version von selbst, statt einen Fehler zu zeigen.",
      },
      memoryCap: {
        title: "Das Gedächtnis funktioniert mit mehr Modellen",
        body: "Das Gedächtnis fragt jetzt jedes Modell so, wie es das erwartet. Damit können auch Modelle wie DeepSeek festhalten, was aus Unterhaltungen zu lernen ist.",
      },
      notePlaces: {
        title: "Benachrichtigungen führen an die richtige Stelle",
        body: "Die Antwort eines Bots öffnet den Chat genau dort, auch in der App auf dem Home-Bildschirm. Eine Bitte, einen Computer zu übernehmen, öffnet diese Anfrage.",
      },
      memoryFormat: {
        title: "Das Gedächtnis lernt mit mehr Modellen",
        body: "Lehnt ein Modell das Antwortformat ab, das das Gedächtnis verlangt, antwortet es jetzt ohne dieses Format. So bleibt erhalten, was aus Unterhaltungen zu lernen ist.",
      },
      liveChat: {
        title: "Antworten zum Mitlesen",
        body: "Du siehst eine Antwort, während der Bot sie schreibt, auch auf dem Handy. Bearbeitete Nachrichten erscheinen sofort, und der Text in den Schritten eines Bots lässt sich kopieren.",
      },
      pauseAll: {
        title: "Alle pausieren",
        body: "Ein Schalter hält alle Bots an: Routinen und neue Arbeit warten, bis jemand fortsetzt. Was schon läuft, wird noch fertig.",
      },
      forYou: {
        title: "„Für dich“ als Liste",
        body: "Was auf dich wartet, steht in einer Liste, das Neueste zuerst. Jeder Eintrag öffnet sich daneben. Dort antwortest du und kannst es rückgängig machen.",
      },
      views: {
        title: "Ansichten für die Daten eines Bots",
        body: "Bots können gespeicherte Ansichten wiederverwenden, um Ergebnisse in Antworten zu zeigen. Unter „Ansichten“ siehst du alle in deinem Workspace und kannst sie entfernen.",
      },
      calls: {
        title: "Anrufe, bei denen der Bot live zuhört",
        body: "Im Anruf hört der Bot dir zu, während du sprichst, antwortet in deiner Sprache und fängt schon an zu reden, während der Ton noch entsteht.",
      },
      planBudget: {
        title: "Was von einem Abo übrig ist",
        body: "Läuft ein Bot über ein Abo, zeigt die Seite „Budget“, wie viel davon noch übrig ist.",
      },
      restoreBackup: {
        title: "Backups in der App wiederherstellen",
        body: "Auf der Seite „Backups“ kannst du den Workspace aus einem Backup wiederherstellen oder einen Bot darum bitten.",
      },
      usageHistory: {
        title: "Nutzungsverlauf",
        body: "Was die Bots gekostet und wie viele Tokens sie verbraucht haben, je Dienst, Modell und Bot, über 7, 30 oder 90 Tage.",
      },
      pageLinks: {
        title: "Links zur richtigen Seite",
        body: "Verweist dich ein Bot auf eine Einstellung, öffnet sein Link diese Seite in der App. Steht der Link allein, erscheint er als Karte.",
      },
      reviews: {
        title: "Vorschläge eines Bots einzeln prüfen",
        body: "Gib jeden Vorschlag, den ein Bot dir zur Prüfung vorlegt, frei, ändere ihn mit einer Notiz oder überspring ihn. Dann sendest du alles zusammen.",
      },
      tasksLine: {
        title: "Offene Aufgaben eines Bots über dem Chat",
        body: "Eine Zeile über dem Nachrichtenfeld zeigt, was der Bot noch zu tun hat. Jede Aufgabe lässt sich von dort öffnen.",
      },
      learning: {
        title: "Bestimme, wie ein Bot lernt",
        body: "Auf der Gedächtnisseite eines Bots schaltest du ein oder aus, dass er von selbst lernt, oder lässt ihn fragen, bevor er sich etwas merkt.",
      },
      filePanel: {
        title: "Dateien öffnen sich neben dem Chat",
        body: "Eine Datei, die dir ein Bot übergibt, öffnet sich in der Seitenleiste. So liest du sie, ohne die Unterhaltung zu verlassen.",
      },
    },
  },
  about: {
    title: "Info",
    versionRow: "Version",
    hermes: "Hermes",
    connection: "Verbindung",
    connected: "Verbunden",
    notConnected: "Nicht verbunden",
    chats: "Wo deine Chats liegen",
    chatsLine: "In Hermes auf diesem Server.",
    license: "Lizenz",
    licenseLine:
      "PolyForm Noncommercial 1.0.0. Für die kommerzielle Nutzung brauchst du eine kommerzielle Lizenz von Novogent.",
    diagnostics: "Diagnosedatei herunterladen",
    diagnosticsPreparing: "Wird vorbereitet…",
    diagnosticsFooter:
      "Versionen und Einstellungen für den Support. Bei Schlüsseln steht nur, ob sie gesetzt sind. Nachrichten, Gedächtnis und Dateien sind nicht enthalten. Es wird nichts gesendet.",
    diagnosticsFailed: "Die Diagnosedatei konnte nicht vorbereitet werden. Versuch es noch einmal.",
  },
};
