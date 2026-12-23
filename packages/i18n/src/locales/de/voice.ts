import type { Translated } from "../../translation";

export const voice: Translated = {
  title: "Stimme",
  linkWord: "der Link",
  language: {
    title: "Sprache, die ich spreche",
    note: "In dieser Sprache verstehen Bots deine Aufnahmen und Anrufe. Sie antworten in der Sprache, die du sprichst. Im Anruf kannst du jederzeit wechseln oder den Bot darum bitten.",
    app: "Wie in der App ({{language}})",
    auto: "Jedes Mal erkennen",
    autoShort: "Automatisch",
    call: "Deine Sprache: {{language}}",
  },
  words: {
    title: "Namen und Begriffe",
    note: "Namen und Begriffe, die oft falsch verstanden werden. Sie gehen zusammen mit deinen Aufnahmen an den Dienst, der Sprache in Text umwandelt.",
    count_one: "{{count}} Wort",
    count_other: "{{count}} Wörter",
    none: "Noch keine",
    word: "Richtige Schreibweise",
    heardAs: "Verstanden als (optional)",
    add: "Wort hinzufügen",
    remove: "{{word}} entfernen",
    removeEmpty: "Diese Zeile entfernen",
    save: "Speichern",
    saveFailed: "Deine Wörter konnten nicht gespeichert werden. Versuch es noch einmal.",
    loadFailed:
      "Deine Wörter konnten nicht geladen werden. Schließ das Fenster und versuch es noch einmal.",
  },
  dictate: "Sprechen statt tippen",
  dictation: {
    listening: "Hört zu…",
    working: "Wird in Text umgewandelt…",
    done: "Fertig, in Text umwandeln",
    cancel: "Abbrechen",
    level: "Mikrofonpegel",
    sendNote: "Als Sprachnachricht senden",
    sending: "Sprachnachricht wird gesendet…",
  },
  note: {
    label: "Sprachnachricht",
    play: "Sprachnachricht abspielen",
    pause: "Sprachnachricht pausieren",
    failed: "Die Sprachnachricht konnte nicht abgespielt werden. Versuch es noch einmal.",
  },
  readAloud: "Vorlesen",
  stopReading: "Vorlesen stoppen",
  listen: "Anhören",
  listenTo: "{{name}} anhören",
  problems: {
    micDenied:
      "Novogent darf das Mikrofon nicht verwenden. Erlaube es für diese Website in den Browser-Einstellungen und versuch es noch einmal.",
    micMissing: "Kein Mikrofon gefunden. Schließ eins an und versuch es noch einmal.",
    micBusy: "Eine andere App verwendet das Mikrofon. Schließ sie und versuch es noch einmal.",
    micInsecure:
      "Browser geben das Mikrofon nur für sichere Seiten frei. Öffne Novogent über https und versuch es noch einmal.",
    micFailed: "Das Mikrofon konnte nicht gestartet werden. Versuch es noch einmal.",
    notSetUp: "Diktieren ist noch nicht eingerichtet. Tippen geht weiterhin.",
    nothingHeard: "Es war nichts zu hören. Versuch es noch einmal, etwas näher am Mikrofon.",
    tooLong: "Die Aufnahme war zu lang. Versuch es mit einer kürzeren.",
    notHeard: "Das konnte nicht in Text umgewandelt werden. Versuch es noch einmal.",
    noteNotSent: "Die Sprachnachricht wurde nicht gesendet. Versuch es noch einmal.",
    cantSpeak: "{{name}} kann noch nicht sprechen. Wähle in den Einstellungen eine Stimme.",
    notSpoken: "Das konnte nicht vorgelesen werden. Der Text steht im Chat.",
  },
  calls: {
    title: "Anrufe",
    saved: "Anrufmodus für {{name}} gespeichert · {{mode}}",
    savedAll: "Anrufmodus für alle Bots gespeichert · {{mode}}",
    now: "Nächster Anruf mit {{name}} · {{mode}}",
    failed: "Der Anrufmodus konnte nicht gespeichert werden. Versuch es noch einmal.",
    partial:
      "Der Anrufmodus konnte nicht für alle Bots geändert werden. Bei einigen gilt er vielleicht schon.",
    modes: {
      chained: "Abwechselnd",
      auto: "Live-Stimme, wenn eine bereit ist",
      "gpt-live": "GPT-Live",
      "grok-live": "Grok Voice",
      "gemini-live": "Gemini Live",
      "elevenlabs-live": "ElevenLabs Realtime",
    },
    notes: {
      chained:
        "Der Bot hört dir zu, bis du fertig bist, und antwortet dann mit seiner eigenen Stimme.",
      auto: "Eine Live-Stimme, für die ein Schlüssel eingerichtet ist. Gibt es keine, sprecht ihr abwechselnd.",
      "gpt-live":
        "Die Live-Stimme von OpenAI spricht mit dir und gibt jede Bitte an den Bot weiter.",
      "grok-live": "Die Live-Stimme von xAI spricht mit dir und gibt jede Bitte an den Bot weiter.",
      "gemini-live":
        "Die Live-Stimme von Google spricht mit dir und gibt jede Bitte an den Bot weiter.",
      "elevenlabs-live":
        "Die Live-Stimme von ElevenLabs spricht mit dir und gibt jede Bitte an den Bot weiter.",
    },
    needs: {
      "gpt-live": "Braucht einen OpenAI-Schlüssel oder eine ChatGPT-Anmeldung, unter „Modelle“.",
      "grok-live": "Braucht einen xAI-Schlüssel oder eine xAI-Anmeldung, unter „Modelle“.",
      "gemini-live": "Braucht einen Google-Gemini-Schlüssel, unter „Modelle“.",
      "elevenlabs-live":
        "Braucht einen ElevenLabs-Schlüssel: Wähle oben die Stimme von ElevenLabs.",
    },
  },
  sheet: {
    description:
      "Wie {{name}} dich hört und spricht: bei Anrufen, beim Diktieren und beim Vorlesen.",
    everyBot: "Für alle Bots übernehmen",
    only: "Stimme und Anrufmodus gelten nur für {{name}}.",
    all: "Deine Auswahl gilt für die Bots auf allen Computern. Die Häkchen zeigen, was {{name}} verwendet.",
    options: {
      hermes: "Eigene Stimme von Hermes",
      openai: "OpenAI-API",
      elevenlabs: "ElevenLabs-API",
    },
    notes: {
      hermes: "Kostenlos, ohne Konto",
      openai: "OpenAI berechnet jede gehörte und gesprochene Minute",
      elevenlabs: "Klingt am natürlichsten, Abrechnung über ElevenLabs",
    },
    other: "In Hermes eingerichtet",
    otherNote: "Eine Stimme, die jemand direkt in Hermes gewählt hat",
    inUse: "In Verwendung",
    addKey: "Schlüssel hinzufügen",
    setUp: "Einrichten",
    settingUp: "Wird eingerichtet…",
    settingUpNote:
      "Auf dem Computer von {{name}} wird die Spracherkennung installiert. Das kann ein paar Minuten dauern und läuft weiter, auch wenn du die Seite verlässt.",
    needsSetupNote:
      "Damit {{name}} dich hören kann, ist auf dem Computer eine einmalige Einrichtung nötig.",
    cantHear: "Kann noch nicht hören",
    cantSpeak: "Kann noch nicht sprechen",
    details: "{{name}} hört mit {{hearing}} · spricht mit {{speaking}}",
    nothing: "noch nichts",
    keyLabel: "Schlüssel für {{name}}",
    keyPlaceholder: "Schlüssel einfügen",
    showKey: "Schlüssel anzeigen",
    hideKey: "Schlüssel ausblenden",
    useKey: "Diesen Schlüssel verwenden",
    useKeyAll: "Für alle Bots verwenden",
    checking: "Wird geprüft…",
    keyPrivacy:
      "Hermes speichert diesen Schlüssel nur für {{name}}. Novogent zeigt ihn nicht noch einmal an.",
    keyPrivacyAll:
      "Hermes speichert diesen Schlüssel für alle Bots auf allen Computern. Novogent zeigt ihn nicht noch einmal an.",
    keyRejected: "Dieser Schlüssel hat nicht funktioniert. Prüfe ihn und füge ihn noch einmal ein.",
    keyNeeded: "Füge zuerst einen Schlüssel für diese Stimme ein.",
    failed: "Die Stimme konnte nicht gewechselt werden. Versuch es noch einmal.",
    partial:
      "Die Stimme konnte nicht für alle Bots geändert werden. Bei einigen gilt sie vielleicht schon.",
    partialKey:
      "Die Stimme konnte nicht für alle Bots geändert werden. Einige haben diesen Schlüssel vielleicht schon bekommen.",
    saved: "Stimme für {{name}} gespeichert · {{voice}}",
    savedAll: "Stimme für alle Bots gespeichert · {{voice}}",
    hello: "Hallo, ich bin {{name}}. So klinge ich.",
    member: "Die Stimme wählt die Person, die Novogent eingerichtet hat.",
    loadError:
      "Die Einstellungen der Stimme können nicht geladen werden. Prüfe, ob Hermes läuft, und versuch es noch einmal.",
  },
};
