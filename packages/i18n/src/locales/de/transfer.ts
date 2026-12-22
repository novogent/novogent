import type { Translated } from "../../translation";

export const transfer: Translated = {
  title: "Umziehen und übergeben",
  intro:
    "Zieh mit diesem Workspace in eine andere Novogent-Installation um oder übergib ihn an jemand anderen.",
  settings: {
    title: "Workspace-Einstellungen",
    explain:
      "Alles in einer Datei: die Richtlinien, Ziele und Projekte, an wen jeder Bot berichtet und worum er sich kümmert, und die Budgets. Ein anderes Novogent übernimmt den Inhalt als Änderungen seines Admins. Jede davon steht im Änderungsverlauf und lässt sich rückgängig machen. Personen, Rollen und Verlauf bleiben hier.",
    export: "Einstellungen exportieren",
    exporting: "Wird exportiert…",
    exportFailed: "Die Einstellungen konnten nicht exportiert werden. Versuch es noch einmal.",
    import: "Einstellungen importieren",
    importing: "Wird importiert…",
    ownerOnly: "Nur Admins können Einstellungen importieren.",
    notSettings: "Das ist keine Einstellungsdatei von Novogent.",
    tooLong: "Die Richtlinien in dieser Datei sind zu lang für die Anweisungen der Bots.",
    unreachable:
      "Die Bots können gerade nicht gelesen werden, deshalb wurde nichts importiert. Versuch es gleich noch einmal.",
    importFailed: "Die Einstellungen konnten nicht importiert werden. Versuch es noch einmal.",
    done: "Einstellungen importiert.",
    broughtIn: "Übernommen: {{list}}.",
    nothing: "Dieser Workspace hat diese Einstellungen schon.",
    match:
      "Es wurde noch nichts geändert. Ordne jedem Bot aus der Datei einen Bot aus diesem Workspace zu, jeden nur einmal. Bots mit derselben ID bekommen ihre Einstellungen aus der Datei.",
    choose: "Bot auswählen",
    notEnough:
      "Es sind nicht genug Bots verfügbar. Verbinde ihre Computer oder importiere die fehlenden Bot-Dateien und wähle dann die Einstellungsdatei noch einmal aus.",
    cycle: "So würden Bots im Kreis berichten. Prüfe die Auswahl der Bots und das Organigramm.",
    summary: {
      policy: "die Richtlinien",
      goals_one: "{{count}} Ziel",
      goals_other: "{{count}} Ziele",
      projects_one: "{{count}} Projekt",
      projects_other: "{{count}} Projekte",
      bots_one: "die Angaben zu {{count}} Bot",
      bots_other: "die Angaben zu {{count}} Bots",
      budgets_one: "{{count}} Budget",
      budgets_other: "{{count}} Budgets",
    },
  },
  bots: {
    title: "Bots",
    explain:
      "Jeder Bot zieht als eigene Datei um, mit Anweisungen, Gedächtnis, Skills und Routinen. Schlüssel und Anmeldungen bleiben hier.",
    export: "Exportieren",
    exportFailed: "{{name}} konnte nicht exportiert werden. Versuch es noch einmal.",
    import: "Bot-Datei importieren",
  },
  owner: {
    title: "Admins",
    you: "Du bist Admin dieser Installation: Du lädst Personen ein, änderst Richtlinien und Budgets und beantwortest, was Bots die Admins fragen.",
    member:
      "Admins laden Personen ein, ändern Richtlinien und Budgets und beantworten, was Bots sie fragen.",
    unknown: "Die Admins können gerade nicht geladen werden.",
    nobody: "Lade zuerst jemanden ein: Nur wer ein Konto hat, kann Admin werden.",
    switch: "{{name}} ist Admin",
    last: "Die Installation braucht mindestens einen Admin.",
    made: "{{name}} ist jetzt Admin.",
    removed: "{{name}} ist jetzt Mitglied.",
    failed: "Das konnte nicht geändert werden. Versuch es noch einmal.",
  },
  webhooks: {
    title: "Webhooks mit altem Secret",
    explain:
      "Jemand kennt die Secrets dieser Webhooks und kann die Routinen weiterhin starten, obwohl die Person kein Admin mehr ist. Öffne jeden Webhook, erstelle ein neues Secret und füge es in dem Dienst ein, der ihn aufruft.",
    unknown: "Welche Webhooks ein neues Secret brauchen, lässt sich gerade nicht feststellen.",
  },
};
