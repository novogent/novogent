import type { Translated } from "../../translation";

export const botSettings: Translated = {
  row: "Wie {{name}} arbeitet",
  rowNote: "Limits, Tempo und mehr",
  title: "Wie {{name}} arbeitet",
  intro:
    "Hermes wählt für alles hier einen guten Wert. Ändere nur etwas, wenn dir etwas fehlt. Änderungen gelten ab dem nächsten neuen Chat oder sobald Hermes diesen wieder öffnet.",
  loadError:
    "Die Einstellungen konnten nicht geladen werden. Prüfe, ob Hermes läuft, und versuch es noch einmal.",
  groups: {
    work: "Wie lange der Bot arbeitet",
    summary: "Lange Chats zusammenfassen",
    helpers: "Helfer",
    time: "Zeitlimits",
    speed: "Tempo",
    channels: "In Messengern",
  },
  summaryNote: "Änderungen hier gelten ab der nächsten Nachricht.",
  helpersNote:
    "Helfer sind Kopien des Bots, die gleichzeitig an Teilen einer großen Aufgabe arbeiten.",
  known: {
    maxTurns: "Schritte pro Nachricht",
    maxTurnsNote:
      "Jedes Tool, das der Bot nutzt, zählt als Schritt. Ist das Limit erreicht, hört er auf.",
    runBudget: "Zeit pro Nachricht",
    runBudgetNote: "Kurz vor Ablauf der Zeit wird der Bot aufgefordert, zum Ende zu kommen.",
    summarize: "Lange Chats zusammenfassen",
    summarizeNote:
      "Ältere Nachrichten werden zu einer Zusammenfassung, damit ein Chat für das Modell nie zu lang wird.",
    summarizeAt: "Zusammenfassen, sobald der Kontext voll wird",
    summarizeAtNote:
      "Bei Modellen mit kleinem Kontext passiert das erst, wenn er mindestens zu 75 % voll ist.",
    helpersAtOnce: "Gleichzeitige Helfer",
    helpersAtOnceNote: "Mit mehr Helfern geht es schneller, kostet aber auch mehr.",
    helperSteps: "Schritte pro Helfer",
    helperStepsNote: "Ist das Limit erreicht, hört der Helfer auf.",
    questionWait: "Wartezeit auf deine Antwort",
    questionWaitNote: "Hat der Bot eine Frage, macht er nach dieser Zeit ohne dich weiter.",
    helperIdle: "Wartezeit bei hängenden Helfern",
    helperIdleNote: "Kommt ein Helfer so lange nicht voran, wird er gestoppt.",
    fast: "Schnelle Antworten",
    fastNote: "Nur manche Modelle können schneller antworten, und meist kostet es mehr.",
    streaming: "Antworten schon beim Schreiben anzeigen",
    streamingNote:
      "Gilt, sobald die Messenger neu gestartet sind. Nur manche Apps können das anzeigen.",
    interim: "Zwischendurch sagen, was gerade passiert",
    interimNote:
      "Kurze Nachrichten, während der Bot arbeitet, noch vor der fertigen Antwort. Auch in Novogent.",
    footer: "Details unter Antworten anzeigen",
    footerNote: "Eine Zeile mit dem Modell und wie voll sein Kontext ist.",
  },
  fast: {
    off: "Aus",
    fast: "Immer",
    auto: "Am Anfang jeder Antwort",
    cold: "Erste Antwort im Chat",
  },
  noLimit: "Kein Limit",
  steps_one: "{{count}} Schritt",
  steps_other: "{{count}} Schritte",
  helpers_one: "{{count}} Helfer",
  helpers_other: "{{count}} Helfer",
  full: "{{percent}} voll",
  standard: "Standard von Hermes: {{value}}",
  reset: "Auf Standard zurücksetzen",
  resetNamed: "„{{setting}}“ auf Standard zurücksetzen",
  saved: "„{{setting}}“ gespeichert.",
  applies: {
    now: "Gilt ab der nächsten Nachricht.",
    nextSession: "Gilt ab dem nächsten neuen Chat oder sobald Hermes diesen wieder öffnet.",
    messagingRestart: "Gilt, sobald die Messenger neu gestartet sind.",
  },
  undo: "Rückgängig",
  undone: "Rückgängig gemacht. Die Einstellung ist wieder wie vorher.",
  failed: "Die Einstellung konnte nicht gespeichert werden. Versuch es noch einmal.",
  refused: "Hermes hat diesen Wert nicht angenommen.",
  changes: "Änderungsverlauf",
  advanced: {
    title: "Erweitert",
    note: "Alle übrigen Einstellungen von Hermes, so wie Hermes sie nennt. Mit einem falschen Wert arbeitet der Bot vielleicht nicht mehr.",
    search: "Alle Einstellungen durchsuchen",
    none: "Keine Einstellung mit diesen Wörtern gefunden.",
    more_one: "Es gibt {{count}} Treffer. Gib ein weiteres Wort ein, um die Suche einzugrenzen.",
    more_other: "Es gibt {{count}} Treffer. Gib ein weiteres Wort ein, um die Suche einzugrenzen.",
    failed: "Die Einstellungen konnten nicht durchsucht werden. Versuch es noch einmal.",
    elsewhere: "Auf einer anderen Seite",
    locked: "Gesperrt",
    secret: "Vertraulich",
    parts: "Mehrere Werte",
    on: "An",
    off: "Aus",
    empty: "Leer",
    value: "Wert",
    listHint: "Einer pro Zeile.",
    anyHint: "Text, eine Zahl, true oder false. Für keinen Wert leer lassen.",
    notNumber: "Gib eine Zahl ein.",
    save: "Speichern",
    openPage: "Diese Seite öffnen",
    held: {
      action: "Diese Einstellung hat in Novogent einen eigenen Platz und wird dort geändert.",
      secret:
        "Hier steht ein Passwort oder ein Schlüssel, deshalb wird der Wert nie angezeigt. Passwörter fügst du auf der Seite „Passwörter“ des Bots hinzu.",
      shape: "Diese Einstellung besteht aus mehreren Werten und lässt sich hier nicht ändern.",
      bot: "Ein Bot kann das nicht ändern.",
    },
    guard: {
      approvals:
        "Das bestimmt, was ein Bot ohne Rückfrage ausführt. Festgelegt wird es in den Richtlinien deines Unternehmens.",
      allowedCommands:
        "Befehle in dieser Liste laufen ohne Rückfrage. Du fügst einen hinzu, wenn du eine Anfrage des Bots beantwortest.",
      container:
        "Damit könnten die Befehle des Bots den abgeschotteten Bereich verlassen, in dem sie laufen.",
      suggestions:
        "Novogent zeigt keine Nachrichtenvorschläge an. Jeder davon würde also nur Geld kosten.",
      apiHost: "Diesen Teil von Hermes nutzt Novogent selbst.",
      remoteAccess:
        "Das würde einen weiteren Zugang zum Computer öffnen. Wer hineinkommt, legst du in den Einstellungen unter „Fernzugriff“ fest.",
      skillWords:
        "Novogent lässt hier genug Platz, damit der Bot weiß, wann er welchen Skill nutzt.",
    },
  },
};
