import type { Translated } from "../../translation";

export const onboarding: Translated = {
  skip: "Überspringen",
  welcome: {
    title: "Das ist Novogent",
    body: "Bots, die für dich arbeiten, auf deinem eigenen Computer.",
    start: "Los geht’s",
  },
  look: {
    title: "Ganz nach deinem Geschmack",
    body: "Wähle Sprache und Design. Beides kannst du jederzeit in den Einstellungen ändern.",
    detected: "Von der Sprache dieses Geräts übernommen.",
    fallback:
      "Die Sprache dieses Geräts spricht Novogent noch nicht, deshalb geht es auf Englisch los.",
    continue: "Weiter",
  },
  ready: {
    title: "Gleich geht es los",
    body: "Novogent verbindet sich mit Hermes.",
    slow: "Es dauert noch etwas. Der erste Start kann ein, zwei Minuten brauchen.",
    failedTitle: "Hermes ist nicht erreichbar",
    failedBody:
      "Der Novogent-Server erreicht Hermes nicht. Prüfe, ob Hermes läuft, und versuch es noch einmal.",
    retry: "Erneut versuchen",
    later: "Vorerst überspringen",
  },
  connect: {
    title: "Modell verbinden",
    body: "Deine Bots brauchen ein Modell zum Denken. Du kannst es jederzeit in den Einstellungen ändern.",
    checking: "Hermes prüft, ob das Modell funktioniert…",
    unusable:
      "{{name}} ist verbunden, aber Hermes kann den Dienst noch nicht nutzen. Versuch einen anderen Weg oder überspring den Schritt und klär das später in den Einstellungen.",
    unusableUnnamed:
      "Der Dienst ist verbunden, aber Hermes kann ihn noch nicht nutzen. Versuch einen anderen Weg oder überspring den Schritt und klär das später in den Einstellungen.",
    unreachable:
      "Das Modell lässt sich nicht prüfen, weil Hermes nicht erreichbar ist. Prüfe, ob Hermes läuft, und versuch es noch einmal.",
    localUnsupported:
      "Dieses Hermes kann auf diesem Server keine Modelle ausführen. Wähle einen anderen Weg.",
    localEmpty: "Hermes hat kein Modell, das auf diesen Server passt. Wähle einen anderen Weg.",
    localStarting: "Download wird gestartet…",
  },
  name: {
    title: "Wie soll dein Bot heißen?",
    body: "Mit diesem Bot chattest du zuerst. Den Namen kannst du jederzeit ändern.",
  },
  purpose: {
    title: "Wofür möchtest du Novogent nutzen?",
    body: "Danach richten sich das Menü und der erste Chat mit deinem Bot. Alle Funktionen stehen dir trotzdem offen.",
    personal: {
      title: "Persönliche Assistenz",
      body: "Meinen Tag planen und an Erledigungen denken.",
    },
    study: {
      title: "Lernen und Recherche",
      body: "Meine Lektüre ordnen und festhalten, was ich lerne.",
    },
    freelance: {
      title: "Selbstständigkeit und Projekte",
      body: "Aufträge und Fristen im Griff behalten.",
    },
    company: {
      title: "Unternehmen und Team",
      body: "Arbeit auf mein Team und Bots verteilen.",
    },
    custom: {
      title: "Etwas anderes",
      body: "Meinem Bot erzählen, was ich vorhabe.",
    },
  },
  done: {
    title: "{{name}} ist bereit",
    body: "Erzähl deinem Bot, wobei du zuerst Hilfe möchtest.",
    meet: "{{name}} kennenlernen",
    needsModel: "Verbinde in den Einstellungen ein Modell, damit dein Bot antworten kann.",
    start: "Chat starten",
    lookFailed:
      "Name und Aussehen des Haupt-Bots konnten nicht übernommen werden. Du kannst sie auf der Seite des Bots ändern.",
    setupFailed:
      "{{name}} konnte die Unterhaltung nicht beginnen. Versuch es noch einmal oder tippe auf „Überspringen“, um den Chat zu öffnen.",
  },
  arrived: {
    title_one: "Dein Bot ist da",
    title_other: "Deine Bots sind da",
    withChats: "Mitgekommen, samt allen Chats: {{who}}.",
    ready_one: "{{who}} ist bereit zum Chatten.",
    ready_other: "{{who}} sind bereit zum Chatten.",
    more_one: "{{count}} weiterer",
    more_other: "{{count}} weitere",
    faces: "+{{count}}",
    counts: "{{bots}} · {{chats}}",
    bots_one: "{{count}} Bot",
    bots_other: "{{count}} Bots",
    chats_one: "{{count}} Chat",
    chats_other: "{{count}} Chats",
    chatsCapped: "Über 100 Chats",
    openChat: "Chat starten",
    openRoster: "Deine Bots ansehen",
  },
  waiting: {
    title: "Dein Workspace wird noch eingerichtet",
    body: "Die Person, die Novogent einrichtet, ist noch nicht fertig. Danach geht es hier von selbst weiter.",
    model: "Es fehlt noch: ein Modell, mit dem die Bots denken.",
    bot: "Der Haupt-Bot wird noch vorbereitet.",
    lookAround: "Trotzdem umsehen",
  },
};
