import type { Translated } from "../../translation";

export const transfer: Translated = {
  title: "Költöztetés és átadás",
  intro: "Költöztesd át ezt a munkaterületet egy másik Novogentbe, vagy add át valaki másnak.",
  settings: {
    title: "A munkaterület beállításai",
    explain:
      "Egyetlen fájlba kerül a működési szabályzat, a célok, a projektek és a költségkeretek, valamint minden Bot vezetője és feladatköre. Egy másik Novogentben a tulajdonos módosításaiként jelennek meg, és a változásnaplóban egyenként visszavonhatók. Az emberek, a beosztások és az előzmények itt maradnak.",
    export: "Beállítások exportálása",
    exporting: "Exportálás…",
    exportFailed: "Nem sikerült exportálni a beállításokat. Próbáld újra.",
    import: "Beállítások importálása",
    importing: "Importálás…",
    ownerOnly: "Beállításokat csak a tulajdonos importálhat.",
    notSettings: "Ez nem Novogent-beállításfájl.",
    tooLong: "A fájlban lévő működési szabályzat túl hosszú, nem fér bele a Botok utasításaiba.",
    unreachable:
      "A Botok adatai most nem olvashatók, ezért semmi sem lett importálva. Próbáld újra egy kicsit később.",
    importFailed: "Nem sikerült importálni a beállításokat. Próbáld újra.",
    done: "Beállítások importálva.",
    broughtIn: "Importálva: {{list}}.",
    nothing: "A munkaterületen már ezek a beállítások vannak érvényben.",
    match:
      "Még semmi sem változott. A fájlban szereplő minden Bothoz válassz itt egy-egy külön Botot. Ha az azonosító egyezik, a Bot a fájlból kapja a beállításait.",
    choose: "Válassz Botot",
    notEnough:
      "Nincs elég elérhető Bot. Csatlakoztasd a számítógépüket, vagy importáld a hiányzó Botok fájljait, majd válaszd ki újra a beállításfájlt.",
    cycle:
      "Így a Botok körben egymás vezetői lennének. Ellenőrizd a kiválasztott Botokat és a csapatfelépítést.",
    summary: {
      policy: "a működési szabályzat",
      goals_one: "{{count}} cél",
      goals_other: "{{count}} cél",
      projects_one: "{{count}} projekt",
      projects_other: "{{count}} projekt",
      bots_one: "{{count}} Bot vezetője és feladatköre",
      bots_other: "{{count}} Bot vezetője és feladatköre",
      budgets_one: "{{count}} költségkeret",
      budgets_other: "{{count}} költségkeret",
    },
  },
  bots: {
    title: "Botok",
    explain:
      "Minden Bot külön fájlban költözik, az utasításaival, a memóriájával, a készségeivel és a rutinjaival. A kulcsok és a bejelentkezések itt maradnak.",
    export: "Exportálás",
    exportFailed: "Nem sikerült exportálni {{name}} Botot. Próbáld újra.",
    import: "Bot importálása fájlból",
  },
  owner: {
    title: "Tulajdonosok",
    you: "Ennek a telepítésnek a tulajdonosa vagy: te hívsz meg embereket, te módosítod a szabályzatot és a költségkereteket, és te válaszolsz arra, amit a Botok a tulajdonosoktól kérdeznek.",
    member:
      "A tulajdonosok hívnak meg embereket, ők módosítják a szabályzatot és a költségkereteket, és ők válaszolnak arra, amit a Botok a tulajdonosoktól kérdeznek.",
    unknown: "A tulajdonosok most nem tölthetők be.",
    nobody: "Előbb hívj meg valakit: csak az lehet tulajdonos, akinek fiókja van.",
    switch: "{{name}} tulajdonos",
    last: "Legalább egy tulajdonosnak maradnia kell.",
    made: "{{name}} mostantól tulajdonos.",
    removed: "{{name}} mostantól tag.",
    failed: "Nem sikerült módosítani. Próbáld újra.",
  },
  webhooks: {
    title: "Megújítandó webhookok",
    explain:
      "Valaki, aki már nem tulajdonos, ismeri ezeknek a webhookoknak a titkos kulcsát, és továbbra is el tudja indítani a rutinokat. Nyisd meg őket egyenként, hozz létre új titkos kulcsot, és illeszd be abba a szolgáltatásba, amely a webhookot hívja.",
    unknown: "Most nem ellenőrizhető, mely webhookokhoz kell új titkos kulcs.",
  },
};
