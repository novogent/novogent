import type { Translated } from "../../translation";

export const abilities: Translated = {
  title: "Amit {{name}} tud",
  subtitle:
    "Készségek, amelyeket {{name}} megtanult vagy kapott, és az eszközök, amelyeket használhat. Kapcsold ki, amit nem kellene használnia.",
  tile: "Amit tud",
  tileOn_one: "{{count}} bekapcsolva",
  tileOn_other: "{{count}} bekapcsolva",
  tileNone: "Még nincs",
  on_one: "{{count}} bekapcsolva",
  on_other: "{{count}} bekapcsolva",
  skills: {
    title: "Készségek",
    find: "Készség keresése",
    noMatch: "Nincs találat erre: „{{query}}”.",
    empty:
      "{{name}} még nem szerzett készséget. Ahogy megtanulja, hogyan szereted a dolgokat, le is írja őket.",
    loadFailed: "A készségek most nem tölthetők be.",
    changeFailed: "Nem sikerült módosítani: {{title}}. Próbáld újra.",
    sections: {
      learned: "Itt tanulta",
      company: "Közös készségek",
      installed: "Telepítve",
      builtIn: "A Hermes része",
    },
    origins: {
      learned: "{{name}} magától tanulta",
      taught: "{{name}} embertől tanulta",
      made: "Hozzáadva: {{name}}",
      installed: "Kívülről telepítve",
      company: "A közös készségek közül",
      builtIn: "A Hermes része",
    },
  },
  changes: {
    title: "Legutóbbi módosítások",
    footer: "A visszavonás a módosítás előtti állapotába állítja vissza a készséget.",
    created: {
      bot: "{{name}} írta le",
      review: "{{name}} írta le, amikor átnézte a munkáját",
      person: "Ember adta hozzá",
    },
    changed: {
      bot: "{{name}} módosította",
      review: "{{name}} módosította, amikor átnézte a munkáját",
      person: "Ember módosította",
    },
    removed: {
      bot: "{{name}} eltávolította",
      review: "{{name}} eltette, amikor átnézte a munkáját",
      person: "Ember eltávolította",
    },
    restored: {
      bot: "Visszaállítva",
      review: "Visszaállítva",
      person: "Ember állította vissza",
    },
    undo: "Visszavonás",
    undoLabel: "Módosítás visszavonása: {{title}}",
    undone: "Visszaállítva: {{title}}.",
    undoFailed: "Nem sikerült visszavonni a módosítást: {{title}}. Próbáld újra.",
    loadFailed: "A legutóbbi módosítások most nem tölthetők be.",
  },
  hub: {
    open: "További készségek keresése",
    title: "Készség keresése",
    subtitle:
      "Készségek, amelyeket mások írtak. A Hermes ellenőrzi őket, mielőtt {{name}} megkapja.",
    search: "Keresés a készségek között",
    hint: "Arra keress, amit el szeretnél végeztetni, például „számlák” vagy „közösségi média”.",
    searching: "Keresés…",
    searchFailed: "Most nem lehet keresni. Próbáld újra.",
    noMatch: "Nincs találat erre: „{{query}}”.",
    installed: "Már telepítve",
    back: "Találatok",
    scanning: "A Hermes ellenőrzi, biztonságos-e…",
    scanFailed: "Most nem sikerült ellenőrizni. Próbáld újra később.",
    install: "Telepítés",
    installing: "Telepítés…",
    installedFor: "Telepítve. {{name}} a következő üzenetétől használhatja.",
    installFailed: "Nem sikerült telepíteni. Próbáld újra.",
    blocked: "A Hermes veszélyes dolgot talált benne, ezért nem telepíthető.",
    ownerOnly:
      "Készséget csak az telepíthet, aki a Novogentet telepítette, mert idegen fájlokat ad hozzá.",
    trust: {
      builtin: "A Hermes része",
      trusted: "Megbízható forrásból",
      community: "A közösség írta",
    },
    policy: {
      allow: "A Hermes semmi kockázatosat nem talált benne.",
      ask: "Van benne, amit érdemes megnézni, de telepíthető.",
      block: "A Hermes veszélyes dolgot talált benne. Nem telepíthető.",
    },
    severity: {
      critical: "Kritikus",
      high: "Súlyos",
      medium: "Közepes",
      low: "Enyhe",
    },
  },
  plugins: {
    title: "Bővítmények",
    loadFailed: "A bővítmények most nem tölthetők be.",
    empty:
      "Még nincs bővítmény. A Hermes katalógusából telepített bővítményekkel {{name}} új eszközöket kap.",
    open: "Bővítmény keresése",
    ownerOnly:
      "Bővítményt csak az kapcsolhat be vagy ki, aki a Novogentet telepítette, mert a bővítmények saját kódot futtatnak a szerveren.",
    changeFailed: "Nem sikerült módosítani: {{plugin}}. Próbáld újra.",
    removed: "A telepítése óta kikerült a Hermes katalógusából",
    fromGit: "A saját címéről telepítve, nem a katalógusból",
    store: {
      title: "Bővítmény keresése",
      subtitle:
        "Bővítmények a Hermes katalógusából. Mindegyik saját kódot futtat a szerveren, {{name}} hozzáférésével.",
      search: "Keresés a bővítmények között",
      hint: "Arra keress, amit el szeretnél végeztetni, például „naptár” vagy „számlák”.",
      searching: "Keresés…",
      searchFailed: "Most nem lehet keresni. Próbáld újra.",
      noMatch: "Nincs találat erre: „{{query}}”.",
      installed: "Már telepítve",
      back: "Találatok",
      by: "Készítette: {{maintainer}}",
      version: "Verzió: {{version}}",
      adds: "Mit ad hozzá",
      tools_one: "{{count}} eszköz: {{tools}}",
      tools_other: "{{count}} eszköz: {{tools}}",
      hooks_one: "{{count}} ponton lép be {{name}} munkájába",
      hooks_other: "{{count}} ponton lép be {{name}} munkájába",
      keys: "Saját kulcs kell hozzá ({{keys}}), amelyet a Novogent még nem tud hozzáadni.",
      knownIssues_one: "A Hermes {{count}} ismert hibát tart nyilván róla.",
      knownIssues_other: "A Hermes {{count}} ismert hibát tart nyilván róla.",
      docs: "Mit csinál, részletesen",
      consent:
        "A telepítés letölti a kódját, hozzáadja a Hermeshez a szükséges csomagokat, és bekapcsolja {{name}} részére. A Hermes előbb ellenőrzi, és a kockázatosat elutasítja.",
      install: "Telepítés",
      installing: "Telepítés… Ez néhány percig is eltarthat.",
      installedFor: "Telepítve. {{name}} a következő üzenetétől használhatja.",
      installFailed:
        "Nem sikerült telepíteni. Lehet, hogy a Hermes az ellenőrzés után elutasította, vagy megszakadt a letöltés.",
      tooNew: "Újabb Hermes kell hozzá, mint ami ezen a szerveren fut.",
      ownerOnly:
        "Bővítményt csak az telepíthet, aki a Novogentet telepítette, mert a bővítmények idegen kódot futtatnak.",
      tier: {
        official: "A Hermes készítette",
        verified: "A Hermes ellenőrizte",
        community: "A közösség írta",
      },
    },
  },
  use: {
    title: "Mikor használja {{name}}",
    off: "Kikapcsolva",
    needed: "Ha kell",
    always: "Mindig",
    offNote: "{{name}} nem látja.",
    neededNote:
      "{{name}} látja, mikor kell használni, a többit akkor olvassa el, ha a munka megkívánja.",
    alwaysNote:
      "{{name}} minden beszélgetésben az egészet szem előtt tartja. Csak arra használd, ami minden munkájára igaz: egy hosszú szöveg minden választ megdrágít.",
  },
  form: {
    new: "Készség írása",
    edit: "Módosítás: {{title}}",
    forOne: "{{name}} a következő üzenetétől használja.",
    forAll: "Amit ide írsz, azt minden Bot elolvassa, aki ezt a készséget használja.",
    name: "Név",
    nameHint: "Néhány szó arról, milyen munkához való.",
    namePlaceholder: "Árajánlatok",
    savedAs: "Mentési név: {{value}}",
    taken: "Már van ilyen nevű készség: {{title}}. Válassz másik nevet.",
    when: "Mikor kell használni",
    whenHint:
      "{{name}} csak ezt a sort olvassa, amíg nincs szüksége a többire, ezért írd bele, milyen munkához való.",
    whenPlaceholder: "Használd minden árajánlathoz, amit egy ügyfél kér.",
    whenLong:
      "{{used}} karakter, de legfeljebb {{max}} lehet. A többit írd át az alábbi lépésekbe.",
    how: "Mi a teendő",
    howHint: "Úgy írd, mintha egy új kollégának mondanád el: a lépések, a szabályok és egy példa.",
    howPlaceholder: "1. Indulj ki a Fájlok között lévő árlistából…",
    add: "Hozzáadás",
    save: "Mentés",
    discard: "Elvetés",
    added: "{{name}} a következő üzenetétől használhatja: {{title}}.",
    addedForAll: "Minden Bot a következő üzenetétől használhatja: {{title}}.",
    saved: "Mentve: {{title}}.",
    overtaken:
      "Valaki módosította ezt, miután megnyitottad. Ments újra, ha a te szövegedet szeretnéd a helyére tenni, vagy vesd el a tiédet, ha az övét szeretnéd látni.",
    refused: "A Hermes nem fogadta el: {{reason}}",
    failed: "Nem sikerült menteni. Próbáld újra.",
  },
  readers: {
    pending: "Várakozás, amíg ez a számítógép átveszi a módosítást",
    localOnly: "Csak a forrásgépen érhető el",
    title: "Más Botok, akik használják",
    loadFailed: "Most nem tölthető be, mely Botok használják.",
    uses: "{{name}} ezt használja: {{title}}",
    other: "Ilyen néven van sajátja",
    taken:
      "Annak a Botnak van egy ugyanilyen nevű saját készsége ({{title}}), ezért ez nála nem kapcsolható be.",
    newBots: "Később hozzáadott Botok",
    own: "Kapcsold be egy másik Botnál is, és közös lesz. Minden Bot, aki használja, ugyanazt a szöveget látja, a módosításokkal együtt.",
    shared: "Ez egyetlen szöveg: a módosítás minden Bothoz eljut, aki használja.",
    sharedByOwner:
      "Ez egyetlen szöveg minden Botnak, aki használja, ezért csak a munkaterület egy tulajdonosa módosíthatja. A saját Botjaidnál továbbra is be- és kikapcsolhatod.",
    ownerOnly:
      "Több Botnál csak az kapcsolhatja be, aki a Novogentet telepítette, mert mások írták.",
  },
  skill: {
    content: "Mi áll benne",
    files: "Fájljai",
    filesNote:
      "Ha egy másik Bot is használja ezt a készséget, a fájlok is vele mennek, és a szkripteket egy Bot le is futtathatja. Nyiss meg egyet, ha elolvasnád.",
    fileFailed:
      "Ez a fájl most nem jeleníthető meg. Lehet, hogy megváltozott: nyisd meg újra az oldalt.",
    edit: "Módosítás",
    remove: "Eltávolítás: {{name}}",
    removeForAll: "Eltávolítás minden Bottól",
    removeForAllNote: "Ha csak egy Botnál szeretnéd megszüntetni, annál az egynél kapcsold ki.",
    removed: "{{title}} eltávolítva, {{name}} már nem használja.",
    removedForAll: "{{title}} eltávolítva minden Bottól.",
    removeFailed: "Nem sikerült eltávolítani: {{title}}. Próbáld újra.",
    loadFailed: "Ez most nem nyitható meg.",
    gone: "Ez a készség már nincs itt.",
    used_one: "{{count}} alkalommal használta",
    used_other: "{{count}} alkalommal használta",
    neverUsed: "Még nem használta",
    locked: "{{name}} úgy hagyja, ahogy meg van írva, és nem módosítja.",
    technical: "Technikai név: {{value}}",
    category: "Kategória: {{value}}",
    version: "Verzió: {{value}}",
    author: "Szerző: {{value}}",
    license: "Licenc: {{value}}",
  },
  tools: {
    title: "Eszközök",
    loadFailed: "Az eszközök most nem tölthetők be.",
    empty: "Nincs megjeleníthető eszköz.",
    needsSetup: "Előbb be kell állítani hozzá egy szolgáltatást",
    setUp: "Beállítás",
    setUpInModels: "Beállítás a „Modellek” oldalon",
    ownerOnly:
      "Ezt csak az kapcsolhatja be, aki a Novogentet telepítette, mert egy programot telepít a szerverre.",
    settingUp: "{{name}} előkészíti ezt az eszközt: {{tool}}. Ez néhány percig is eltarthat.",
    changeFailed: "Nem sikerült módosítani: {{tool}}. Próbáld újra.",
    detail: "{{tool}}: {{toolset}} ({{tools}})",
    groups: {
      work: "Munka",
      media: "Kép és hang",
      thinking: "Gondolkodás és tervezés",
      company: "Munkaterület",
      outside: "Külső szolgáltatások",
    },
  },
  setup: {
    title: "Beállítás: {{tool}}",
    description:
      "Válaszd ki, melyik szolgáltatást használja hozzá {{name}}, és add meg, ami kell hozzá.",
    service: "Szolgáltatás",
    loadFailed: "A szolgáltatások most nem tölthetők be.",
    none: "Ehhez az eszközhöz nincs választható szolgáltatás.",
    onlyElsewhere:
      "Ehhez minden szolgáltatás olyan bejelentkezést kér, amelyet a Novogent itt nem tud elvégezni: {{services}}.",
    elsewhere:
      "Ezek is elérhetők, de olyan bejelentkezéssel, amelyet a Novogent itt nem tud elvégezni: {{services}}.",
    state: {
      ready: "Használatra kész.",
      values: "Meg kell adni a kulcsait.",
      install: "Mentés után települ a szerverre. Ez néhány percig is eltarthat.",
    },
    savedPlaceholder: "Mentve",
    savedNote: "Mentve. Ha le szeretnéd cserélni, írj be új értéket.",
    whereToGet: "Hol szerezheted be",
    privacy:
      "A kulcsok egyenesen {{name}} beállításai közé kerülnek a szerveren, és többé nem jelennek meg.",
    turnOn: "{{tool}} bekapcsolása {{name}} részére",
    save: "Mentés",
    saving: "Mentés…",
    ownerOnly:
      "Szolgáltatást csak az csatlakoztathat, aki a Novogentet telepítette, mert a kulcsok használata pénzbe kerülhet.",
    refused: "A Hermes nem fogadta el az egyik értéket. Ellenőrizd, és próbáld újra.",
    failed: "Nem sikerült beállítani. Próbáld újra.",
    stillNeeds: "Ehhez még kellenek a kulcsok: {{service}}.",
    ready: "{{tool}} készen áll, {{name}} már használhatja.",
  },
  families: {
    web: {
      name: "Web",
      description: "Keres a weben, és oldalakat olvas",
    },
    browser: {
      name: "Böngésző",
      description: "Megnyit webhelyeket, és végigkattintja őket",
    },
    terminal: {
      name: "Parancsok",
      description: "Parancsokat futtat a szerveren",
    },
    file: {
      name: "Fájlok",
      description: "Fájlokat olvas és ír",
    },
    code_execution: {
      name: "Kód",
      description: "Lefuttatja a kódot, amit ír",
    },
    computer_use: {
      name: "Számítógép",
      description: "A szerver képernyőjét, egerét és billentyűzetét használja",
    },
    vision: {
      name: "Képek megnézése",
      description: "Megnézi a képeket és a képernyőképeket",
    },
    video: {
      name: "Videók megnézése",
      description: "Megnézi a videókat, és elmondja, mi van bennük",
    },
    image_gen: {
      name: "Képek készítése",
      description: "Leírás alapján képet rajzol",
    },
    video_gen: {
      name: "Videók készítése",
      description: "Rövid videókat készít",
    },
    tts: {
      name: "Beszéd",
      description: "Felolvassa a válaszait",
    },
    stt: {
      name: "Hangfelismerés",
      description: "Érti a hangüzeneteket",
    },
    skills: {
      name: "Készségek",
      description: "Használja a készségeit, és újakat is leír",
    },
    todo: {
      name: "Tervek",
      description: "Lépésről lépésre haladó tervet vezet a hosszú munkákhoz",
    },
    memory: {
      name: "Memória",
      description: "Két csevegés között is emlékszik dolgokra",
    },
    session_search: {
      name: "Korábbi csevegések",
      description: "Visszanéz a korábbi beszélgetésekre",
    },
    context_engine: {
      name: "Hosszú beszélgetések",
      description: "Segít észben tartani a hosszú beszélgetéseket",
    },
    clarify: {
      name: "Kérdések",
      description: "Megkérdez, ha valami nem világos",
    },
    delegation: {
      name: "Segítők",
      description: "A munka egyes részeit segítőknek adja",
    },
    kanban: {
      name: "Tábla",
      description: "Feladatokat vesz fel a tábláról, és frissíti őket",
    },
    cronjob: {
      name: "Rutinok",
      description: "Rutinokat állít be és futtat",
    },
    connections: {
      name: "Kapcsolatok",
      description: "A csatlakoztatott szolgáltatásaidat és fiókjaidat használja",
    },
    x_search: {
      name: "Keresés az X-en",
      description: "Posztokat keres az X-en",
    },
    discord: {
      name: "Discord",
      description: "Olvassa a Discord-csatornákat, és hozzá is szól",
    },
    discord_admin: {
      name: "Discord-kezelés",
      description: "Egy Discord-szervert kezel",
    },
    a2a: {
      name: "Más ügynökök",
      description: "A munkaterületen kívüli AI-ügynökökkel beszél",
    },
    spotify: {
      name: "Spotify",
      description: "Zenét keres és játszik le a Spotifyon",
    },
  },
};
