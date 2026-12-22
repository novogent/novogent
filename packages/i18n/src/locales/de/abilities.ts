import type { Translated } from "../../translation";

export const abilities: Translated = {
  title: "Was {{name}} kann",
  subtitle:
    "Skills, die {{name}} gelernt oder bekommen hat, und Tools, die der Bot nutzen kann. Schalte aus, was nicht genutzt werden soll.",
  tile: "Fähigkeiten",
  tileOn_one: "{{count}} aktiv",
  tileOn_other: "{{count}} aktiv",
  tileNone: "Noch keine",
  on_one: "{{count}} aktiv",
  on_other: "{{count}} aktiv",
  skills: {
    title: "Skills",
    find: "Skills finden",
    noMatch: "Nichts gefunden für „{{query}}“.",
    empty:
      "{{name}} hat noch keine Skills. Sie entstehen, während der Bot lernt, wie du Dinge erledigt haben möchtest.",
    loadFailed: "Die Skills können gerade nicht geladen werden.",
    changeFailed: "{{title}} konnte nicht geändert werden. Versuch es noch einmal.",
    sections: {
      learned: "Hier gelernt",
      company: "Gemeinsame Skills",
      installed: "Installiert",
      builtIn: "Von Hermes mitgeliefert",
    },
    origins: {
      learned: "{{name}} hat das selbst gelernt",
      taught: "{{name}} hat das von einer Person gelernt",
      made: "Zu {{name}} hinzugefügt",
      installed: "Von außen installiert",
      company: "Aus den gemeinsamen Skills",
      builtIn: "Von Hermes mitgeliefert",
    },
  },
  changes: {
    title: "Letzte Änderungen",
    footer: "„Rückgängig“ stellt den Skill so wieder her, wie er vor der Änderung war.",
    created: {
      bot: "Von {{name}} aufgeschrieben",
      review: "Von {{name}} beim Rückblick auf die Arbeit aufgeschrieben",
      person: "Von einer Person hinzugefügt",
    },
    changed: {
      bot: "Von {{name}} geändert",
      review: "Von {{name}} beim Rückblick auf die Arbeit geändert",
      person: "Von einer Person geändert",
    },
    removed: {
      bot: "Von {{name}} entfernt",
      review: "Von {{name}} beim Rückblick auf die Arbeit entfernt",
      person: "Von einer Person entfernt",
    },
    restored: {
      bot: "Wiederhergestellt",
      review: "Wiederhergestellt",
      person: "Von einer Person wiederhergestellt",
    },
    undo: "Rückgängig",
    undoLabel: "Änderung an {{title}} rückgängig machen",
    undone: "{{title}} ist wieder wie vorher.",
    undoFailed:
      "Die Änderung an {{title}} konnte nicht rückgängig gemacht werden. Versuch es noch einmal.",
    loadFailed: "Die letzten Änderungen können gerade nicht geladen werden.",
  },
  hub: {
    open: "Weitere Skills finden",
    title: "Skills finden",
    subtitle: "Skills, die andere geschrieben haben. Hermes prüft sie, bevor {{name}} sie bekommt.",
    search: "Skills suchen",
    hint: "Such nach dem, was erledigt werden soll, etwa „Rechnungen“ oder „Social Media“.",
    searching: "Suche läuft…",
    searchFailed: "Die Suche funktioniert gerade nicht. Versuch es noch einmal.",
    noMatch: "Nichts gefunden für „{{query}}“.",
    installed: "Schon installiert",
    back: "Ergebnisse",
    scanning: "Hermes prüft, ob der Skill sicher ist…",
    scanFailed: "Der Skill kann gerade nicht geprüft werden. Versuch es später noch einmal.",
    install: "Installieren",
    installing: "Wird installiert…",
    installedFor: "Installiert. {{name}} kann den Skill ab der nächsten Nachricht nutzen.",
    installFailed: "Die Installation hat nicht geklappt. Versuch es noch einmal.",
    blocked:
      "Hermes hat darin etwas Gefährliches gefunden, deshalb lässt sich der Skill nicht installieren.",
    ownerOnly:
      "Skills kann nur die Person installieren, die Novogent eingerichtet hat, denn dabei kommen Dateien von anderen auf den Server.",
    trust: {
      builtin: "Von Hermes mitgeliefert",
      trusted: "Aus vertrauenswürdiger Quelle",
      community: "Aus der Community",
    },
    policy: {
      allow: "Nichts Riskantes gefunden.",
      ask: "Sieh dir etwas darin genauer an. Installieren kannst du ihn trotzdem.",
      block: "Etwas Gefährliches gefunden. Der Skill lässt sich nicht installieren.",
    },
    severity: {
      critical: "Kritisch",
      high: "Hoch",
      medium: "Mittel",
      low: "Niedrig",
    },
  },
  plugins: {
    title: "Plugins",
    loadFailed: "Die Plugins können gerade nicht geladen werden.",
    empty:
      "Noch keine Plugins. Mit Plugins aus dem Katalog von Hermes bekommt {{name}} neue Tools.",
    open: "Plugins finden",
    ownerOnly:
      "Plugins kann nur die Person ein- und ausschalten, die Novogent eingerichtet hat, denn sie führen eigenen Code auf dem Server aus.",
    changeFailed: "{{plugin}} konnte nicht geändert werden. Versuch es noch einmal.",
    removed: "Seit der Installation aus dem Katalog von Hermes genommen",
    fromGit: "Über die eigene Adresse installiert, nicht aus dem Katalog",
    store: {
      title: "Plugins finden",
      subtitle:
        "Plugins aus dem Katalog von Hermes. Jedes führt auf dem Server eigenen Code aus, mit denselben Zugriffsrechten wie {{name}}.",
      search: "Plugins suchen",
      hint: "Such nach dem, was erledigt werden soll, etwa „Kalender“ oder „Rechnungen“.",
      searching: "Suche läuft…",
      searchFailed: "Die Suche funktioniert gerade nicht. Versuch es noch einmal.",
      noMatch: "Nichts gefunden für „{{query}}“.",
      installed: "Schon installiert",
      back: "Ergebnisse",
      by: "Von {{maintainer}}",
      version: "Version {{version}}",
      adds: "Was es hinzufügt",
      tools_one: "{{count}} Tool: {{tools}}",
      tools_other: "{{count}} Tools: {{tools}}",
      hooks_one: "Greift an {{count}} Stelle in die Arbeit von {{name}} ein",
      hooks_other: "Greift an {{count}} Stellen in die Arbeit von {{name}} ein",
      keys: "Braucht einen eigenen Schlüssel ({{keys}}), den Novogent noch nicht hinzufügen kann.",
      knownIssues_one: "Hermes führt dazu {{count}} bekanntes Problem auf.",
      knownIssues_other: "Hermes führt dazu {{count}} bekannte Probleme auf.",
      docs: "Nachlesen, was es macht",
      consent:
        "Beim Installieren wird der Code heruntergeladen, Hermes bekommt die nötigen Pakete, und das Plugin wird für {{name}} eingeschaltet. Hermes prüft es vorher und lehnt riskante Plugins ab.",
      install: "Installieren",
      installing: "Wird installiert… Das kann ein paar Minuten dauern.",
      installedFor: "Installiert. {{name}} kann das Plugin ab der nächsten Nachricht nutzen.",
      installFailed:
        "Die Installation hat nicht geklappt. Vielleicht hat Hermes das Plugin nach der Prüfung abgelehnt, oder der Download ist fehlgeschlagen.",
      tooNew: "Das Plugin braucht eine neuere Version von Hermes als die auf diesem Server.",
      ownerOnly:
        "Plugins kann nur die Person installieren, die Novogent eingerichtet hat, denn sie führen Code von anderen aus.",
      tier: {
        official: "Von Hermes entwickelt",
        verified: "Von Hermes geprüft",
        community: "Aus der Community",
      },
    },
  },
  use: {
    title: "Wann {{name}} den Skill nutzt",
    off: "Aus",
    needed: "Bei Bedarf",
    always: "Immer",
    offNote: "{{name}} sieht den Skill nicht.",
    neededNote:
      "{{name}} weiß, wofür der Skill da ist, und liest den Rest, wenn die Arbeit es verlangt.",
    alwaysNote:
      "{{name}} hat den ganzen Text in jeder Unterhaltung im Kopf. Nimm das nur für Dinge, die bei jeder Arbeit gelten: Ein langer Text macht jede Antwort teurer.",
  },
  form: {
    new: "Skill schreiben",
    edit: "{{title}} ändern",
    forOne: "{{name}} nutzt den Skill ab der nächsten Nachricht.",
    forAll: "Alle Bots mit diesem Skill lesen, was du hier schreibst.",
    name: "Name",
    nameHint: "Ein paar Wörter für die Arbeit, um die es geht.",
    namePlaceholder: "Preisangebote",
    savedAs: "Gespeichert als {{value}}",
    taken: "Es gibt schon einen Skill namens {{title}}. Wähle einen anderen Namen.",
    when: "Wann er genutzt wird",
    whenHint:
      "{{name}} liest nur diese Zeile, bis der Rest gebraucht wird. Nenne also die Arbeit, für die der Skill gedacht ist.",
    whenPlaceholder: "Für jedes Preisangebot, das bei uns angefragt wird.",
    whenLong:
      "Das sind {{used}} Zeichen, erlaubt sind {{max}}. Schreib den Rest in die Schritte darunter.",
    how: "Was zu tun ist",
    howHint:
      "Schreib so, wie du es jemandem erklären würdest, der neu im Team ist: die Schritte, die Regeln und ein Beispiel.",
    howPlaceholder: "1. Geh von der Preisliste unter „Dateien“ aus…",
    add: "Hinzufügen",
    save: "Speichern",
    discard: "Verwerfen",
    added: "{{name}} kann {{title}} ab der nächsten Nachricht nutzen.",
    addedForAll: "Alle Bots können {{title}} ab ihrer nächsten Nachricht nutzen.",
    saved: "{{title}} ist gespeichert.",
    overtaken:
      "Jemand hat den Skill geändert, nachdem du ihn geöffnet hast. Speichere noch einmal, um den Text durch deinen zu ersetzen, oder verwirf deinen, um den anderen zu sehen.",
    refused: "Hermes hat den Skill nicht angenommen: {{reason}}",
    failed: "Der Skill konnte nicht gespeichert werden. Versuch es noch einmal.",
  },
  readers: {
    pending: "Wartet, bis dieser Computer die Änderung übernimmt",
    localOnly: "Nur auf dem Computer verfügbar, von dem er stammt",
    title: "Andere Bots mit diesem Skill",
    loadFailed: "Es kann gerade nicht geladen werden, welche Bots den Skill nutzen.",
    uses: "{{name}} nutzt {{title}}",
    other: "Hat einen eigenen mit diesem Namen",
    taken:
      "Dieser Bot hat einen eigenen Skill namens {{title}}, deshalb lässt sich dieser hier bei ihm nicht einschalten.",
    newBots: "Bots, die du später hinzufügst",
    own: "Schalte ihn für einen weiteren Bot ein, um ihn zu teilen. Alle Bots, die ihn nutzen, sehen denselben Text und jede Änderung daran.",
    shared: "Es ist ein gemeinsamer Text: Eine Änderung gilt für alle Bots, die ihn nutzen.",
    sharedByOwner:
      "Alle Bots, die ihn nutzen, teilen sich einen Text, deshalb können ihn nur Admins dieses Workspace ändern. Für deine Bots kannst du ihn trotzdem ein- und ausschalten.",
    ownerOnly:
      "Für weitere Bots kann ihn nur die Person einschalten, die Novogent eingerichtet hat, denn er stammt von anderen.",
  },
  skill: {
    content: "Was darin steht",
    files: "Dateien",
    filesNote:
      "Nutzt ein anderer Bot diesen Skill, bekommt er auch die Dateien. Ein Bot kann die Skripte ausführen. Öffne eine Datei, um sie zu lesen.",
    fileFailed:
      "Diese Datei kann gerade nicht angezeigt werden. Vielleicht wurde sie geändert. Öffne die Seite noch einmal.",
    edit: "Ändern",
    remove: "Von {{name}} entfernen",
    removeForAll: "Von allen Bots entfernen",
    removeForAllNote:
      "Soll nur ein Bot ihn nicht mehr nutzen, schalte ihn stattdessen für diesen Bot aus.",
    removed: "{{title}} von {{name}} entfernt.",
    removedForAll: "{{title}} von allen Bots entfernt.",
    removeFailed: "{{title}} konnte nicht entfernt werden. Versuch es noch einmal.",
    loadFailed: "Der Skill kann gerade nicht geöffnet werden.",
    gone: "Diesen Skill gibt es nicht mehr.",
    used_one: "{{count}}-mal genutzt",
    used_other: "{{count}}-mal genutzt",
    neverUsed: "Noch nicht genutzt",
    locked: "{{name}} lässt den Text so, wie er ist, und ändert ihn nicht.",
    technical: "Technischer Name: {{value}}",
    category: "Kategorie: {{value}}",
    version: "Version {{value}}",
    author: "Von {{value}}",
    license: "Lizenz: {{value}}",
  },
  tools: {
    title: "Tools",
    loadFailed: "Die Tools können gerade nicht geladen werden.",
    empty: "Keine Tools vorhanden.",
    needsSetup: "Zuerst muss ein Dienst eingerichtet werden",
    setUp: "Einrichten",
    setUpInModels: "Unter „Modelle“ einrichten",
    ownerOnly:
      "Das kann nur die Person einschalten, die Novogent eingerichtet hat, denn dabei wird ein Programm auf dem Server installiert.",
    settingUp: "{{name}} bereitet {{tool}} vor. Das kann ein paar Minuten dauern.",
    changeFailed: "{{tool}} konnte nicht geändert werden. Versuch es noch einmal.",
    detail: "{{tool}}: {{toolset}} ({{tools}})",
    groups: {
      work: "Arbeiten",
      media: "Bild und Ton",
      thinking: "Denken und Planen",
      company: "Workspace",
      outside: "Externe Dienste",
    },
  },
  setup: {
    title: "{{tool}} einrichten",
    description: "Wähle den Dienst, den {{name}} dafür nutzen soll, und gib ein, was er braucht.",
    service: "Dienst",
    loadFailed: "Die Dienste können gerade nicht geladen werden.",
    none: "Für dieses Tool gibt es keinen Dienst zur Auswahl.",
    onlyElsewhere:
      "Alle Dienste dafür brauchen eine Anmeldung, die Novogent hier nicht durchführen kann: {{services}}.",
    elsewhere:
      "Ebenfalls möglich, aber mit einer Anmeldung, die Novogent hier nicht durchführen kann: {{services}}.",
    state: {
      ready: "Bereit.",
      values: "Es fehlen noch Schlüssel.",
      install:
        "Wird nach dem Speichern auf dem Server installiert. Das kann ein paar Minuten dauern.",
    },
    savedPlaceholder: "Gespeichert",
    savedNote: "Gespeichert. Gib einen neuen Wert ein, um ihn zu ersetzen.",
    whereToGet: "Wo du ihn bekommst",
    privacy:
      "Schlüssel gehen direkt in die Einstellungen von {{name}} auf dem Server und werden nie wieder angezeigt.",
    turnOn: "{{tool}} für {{name}} einschalten",
    save: "Speichern",
    saving: "Wird gespeichert…",
    ownerOnly:
      "Dienste kann nur die Person verbinden, die Novogent eingerichtet hat, denn über ihre Schlüssel können Kosten entstehen.",
    refused: "Hermes hat einen der Werte nicht angenommen. Prüfe ihn und versuch es noch einmal.",
    failed: "Die Einrichtung hat nicht geklappt. Versuch es noch einmal.",
    stillNeeds: "Für {{service}} fehlen noch die Schlüssel.",
    ready: "{{tool}} ist für {{name}} bereit.",
  },
  families: {
    web: {
      name: "Web",
      description: "Sucht im Web und liest Seiten",
    },
    browser: {
      name: "Browser",
      description: "Öffnet Websites und klickt sich durch",
    },
    terminal: {
      name: "Befehle",
      description: "Führt Befehle auf dem Server aus",
    },
    file: {
      name: "Dateien",
      description: "Liest und schreibt Dateien",
    },
    code_execution: {
      name: "Code",
      description: "Führt selbst geschriebenen Code aus",
    },
    computer_use: {
      name: "Computer",
      description: "Nutzt Bildschirm, Maus und Tastatur des Servers",
    },
    vision: {
      name: "Bilder ansehen",
      description: "Sieht sich Bilder und Screenshots an",
    },
    video: {
      name: "Videos ansehen",
      description: "Sieht sich Videos an und sagt, was darin vorkommt",
    },
    image_gen: {
      name: "Bilder erstellen",
      description: "Zeichnet Bilder nach einer Beschreibung",
    },
    video_gen: {
      name: "Videos erstellen",
      description: "Erstellt kurze Videos",
    },
    tts: {
      name: "Sprechen",
      description: "Liest Antworten laut vor",
    },
    stt: {
      name: "Zuhören",
      description: "Versteht Sprachnachrichten",
    },
    skills: {
      name: "Skills",
      description: "Nutzt vorhandene Skills und schreibt neue",
    },
    todo: {
      name: "Pläne",
      description: "Plant lange Arbeiten Schritt für Schritt",
    },
    memory: {
      name: "Gedächtnis",
      description: "Merkt sich Dinge über einzelne Chats hinaus",
    },
    session_search: {
      name: "Frühere Chats",
      description: "Sieht in früheren Unterhaltungen nach",
    },
    context_engine: {
      name: "Lange Unterhaltungen",
      description: "Hilft, bei langen Unterhaltungen den Überblick zu behalten",
    },
    clarify: {
      name: "Rückfragen",
      description: "Fragt dich, wenn etwas unklar ist",
    },
    delegation: {
      name: "Helfer",
      description: "Gibt Teile der Arbeit an Helfer ab",
    },
    kanban: {
      name: "Board",
      description: "Übernimmt und aktualisiert Aufgaben auf dem Board",
    },
    cronjob: {
      name: "Routinen",
      description: "Richtet Routinen ein und führt sie aus",
    },
    connections: {
      name: "Verbindungen",
      description: "Nutzt die Dienste und Konten, die du verbindest",
    },
    x_search: {
      name: "Suche auf X",
      description: "Durchsucht Beiträge auf X",
    },
    discord: {
      name: "Discord",
      description: "Liest und schreibt in Discord-Kanälen",
    },
    discord_admin: {
      name: "Discord-Verwaltung",
      description: "Verwaltet einen Discord-Server",
    },
    a2a: {
      name: "Andere Agenten",
      description: "Spricht mit KI-Agenten außerhalb dieses Workspace",
    },
    spotify: {
      name: "Spotify",
      description: "Findet und spielt Musik auf Spotify",
    },
  },
};
