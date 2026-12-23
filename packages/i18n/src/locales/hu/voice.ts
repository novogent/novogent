import type { Translated } from "../../translation";

export const voice: Translated = {
  title: "Hang",
  linkWord: "a link",
  language: {
    title: "Ezen a nyelven beszélek",
    note: "A Botok ezen a nyelven értik a felvételeidet és a hívásaidat, és azon a nyelven válaszolnak, amelyiken beszélsz. Hívás közben bármikor átválthatsz, vagy megkérheted rá a Botot.",
    app: "Ugyanaz, mint az alkalmazásé ({{language}})",
    auto: "Felismerés minden alkalommal",
    autoShort: "Automatikus",
    call: "A nyelv, amelyen beszélsz: {{language}}",
  },
  dictate: "Diktálás gépelés helyett",
  dictation: {
    listening: "Figyel…",
    working: "Átírás szöveggé…",
    done: "Kész, átírás szöveggé",
    cancel: "Mégse",
    level: "Mikrofon jelszintje",
    sendNote: "Küldés hangüzenetként",
    sending: "Hangüzenet küldése…",
  },
  note: {
    label: "Hangüzenet",
    play: "Hangüzenet lejátszása",
    pause: "Hangüzenet szüneteltetése",
    failed: "Nem sikerült lejátszani a hangüzenetet. Próbáld újra.",
  },
  readAloud: "Felolvasás",
  stopReading: "Felolvasás leállítása",
  listen: "Meghallgatás",
  listenTo: "{{name}} meghallgatása",
  problems: {
    micDenied:
      "A Novogent nem használhatja a mikrofont. Engedélyezd ennek a webhelynek a böngésző beállításaiban, majd próbáld újra.",
    micMissing: "Nem található mikrofon. Csatlakoztass egyet, majd próbáld újra.",
    micBusy: "A mikrofont egy másik alkalmazás használja. Zárd be, majd próbáld újra.",
    micInsecure:
      "A böngészők csak biztonságos oldalaknak engedik a mikrofont. Nyisd meg a Novogentet https címen, majd próbáld újra.",
    micFailed: "Nem sikerült elindítani a mikrofont. Próbáld újra.",
    notSetUp: "A diktálás még nincs beállítva. Gépelni addig is tudsz.",
    nothingHeard: "Semmi sem hallatszott. Próbáld újra, kicsit közelebb a mikrofonhoz.",
    tooLong: "Túl hosszú lett a felvétel. Próbáld meg rövidebben.",
    notHeard: "Nem sikerült szöveggé átírni. Próbáld újra.",
    noteNotSent: "A hangüzenet nem ment el. Próbáld újra.",
    cantSpeak: "{{name}} még nem tud beszélni. Válassz neki hangot a beállításokban.",
    notSpoken: "Ezt nem sikerült felolvasni. A szöveg ott van a csevegésben.",
  },
  calls: {
    title: "Hívások",
    saved: "Hívásmód mentve: {{name}} · {{mode}}",
    savedAll: "Hívásmód mentve az összes Botnak · {{mode}}",
    now: "Következő hívás {{name}} Bottal · {{mode}}",
    failed: "Nem sikerült menteni a hívásmódot. Próbáld újra.",
    partial:
      "Nem sikerült minden Botnál beállítani a hívásmódot. Lehet, hogy néhányan már átváltottak.",
    modes: {
      chained: "Felváltva",
      auto: "Élő hang, ha elérhető",
      "gpt-live": "GPT-Live",
      "grok-live": "Grok Voice",
      "gemini-live": "Gemini Live",
      "elevenlabs-live": "ElevenLabs Realtime",
    },
    notes: {
      chained: "A Bot meghallgatja, amit mondasz, majd a saját hangján válaszol.",
      auto: "Élő hang, amelyhez már van kulcs, vagy ha nincs ilyen, akkor felváltva.",
      "gpt-live": "Az OpenAI élő hangja beszélget veled, és minden kérésedet továbbadja a Botnak.",
      "grok-live": "Az xAI élő hangja beszélget veled, és minden kérésedet továbbadja a Botnak.",
      "gemini-live":
        "A Google élő hangja beszélget veled, és minden kérésedet továbbadja a Botnak.",
      "elevenlabs-live":
        "Az ElevenLabs élő hangja beszélget veled, és minden kérésedet továbbadja a Botnak.",
    },
    needs: {
      "gpt-live": "OpenAI-kulcs vagy ChatGPT-bejelentkezés kell hozzá a „Modellek” oldalon.",
      "grok-live": "xAI-kulcs vagy -bejelentkezés kell hozzá a „Modellek” oldalon.",
      "gemini-live": "Google Gemini-kulcs kell hozzá a „Modellek” oldalon.",
      "elevenlabs-live": "ElevenLabs-kulcs kell hozzá: válaszd fent az ElevenLabs hangját.",
    },
  },
  sheet: {
    description:
      "Ahogy {{name}} hall téged, és ahogy beszél híváskor, diktáláskor és felolvasáskor.",
    everyBot: "Alkalmazás minden Botra",
    only: "A hang és a hívásmód csak itt érvényes: {{name}}.",
    all: "A választásaid az összes számítógépen minden Botra érvényesek. A pipák azt mutatják, mit használ {{name}}.",
    options: {
      hermes: "A Hermes saját hangja",
      openai: "OpenAI API",
      elevenlabs: "ElevenLabs API",
    },
    notes: {
      hermes: "Ingyenes, nem kell hozzá fiók",
      openai: "Az OpenAI a beszédfelismerésért és a beszédért is percdíjat számít fel",
      elevenlabs: "A legélethűbb, a díját az ElevenLabs számítja fel",
    },
    other: "A Hermesben beállítva",
    otherNote: "Egy hang, amelyet valaki magában a Hermesben választott ki",
    inUse: "Használatban",
    addKey: "Kulcs hozzáadása",
    setUp: "Beállítás",
    settingUp: "Beállítás…",
    settingUpNote:
      "Beszédfelismerő települ {{name}} számítógépére. Ez néhány percig tarthat, és akkor is folytatódik, ha elhagyod az oldalt.",
    needsSetupNote: "Ahhoz, hogy {{name}} halljon téged, egyszer be kell állítani a számítógépét.",
    cantHear: "Még nem hall",
    cantSpeak: "Még nem beszél",
    details: "{{name}} · hallás: {{hearing}} · beszéd: {{speaking}}",
    nothing: "még semmi",
    keyLabel: "{{name}}-kulcs",
    keyPlaceholder: "Illeszd be a kulcsot",
    showKey: "Kulcs megjelenítése",
    hideKey: "Kulcs elrejtése",
    useKey: "Kulcs használata",
    useKeyAll: "Használat minden Bothoz",
    checking: "Ellenőrzés…",
    keyPrivacy:
      "A Hermes ezt a kulcsot csak {{name}} részére menti. A Novogent többé nem mutatja meg.",
    keyPrivacyAll:
      "A Hermes ezt a kulcsot az összes számítógépen minden Bot részére menti. A Novogent többé nem mutatja meg.",
    keyRejected: "Ez a kulcs nem működött. Ellenőrizd, és illeszd be újra.",
    keyNeeded: "Előbb illessz be egy kulcsot ehhez a hanghoz.",
    failed: "Nem sikerült hangot váltani. Próbáld újra.",
    partial:
      "Nem sikerült minden Botnál beállítani a hangot. Lehet, hogy néhányan már átváltottak.",
    partialKey:
      "Nem sikerült minden Botnál beállítani a hangot. Lehet, hogy néhányan már megkapták ezt a kulcsot.",
    saved: "Hang mentve: {{name}} · {{voice}}",
    savedAll: "Hang mentve az összes Botnak · {{voice}}",
    hello: "Szia, {{name}} vagyok. Így szól a hangom.",
    member: "A hangot az választja ki, aki a Novogentet telepítette.",
    loadError:
      "A hangbeállítások nem olvashatók. Ellenőrizd, hogy fut-e a Hermes, majd próbáld újra.",
  },
};
