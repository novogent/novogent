import type { Translated } from "../../translation";

export const transfer: Translated = {
  title: "Perkėlimas ir perdavimas",
  intro: "Perkelkite šią darbo erdvę į kitą „Novogent“ arba perduokite ją kitam žmogui.",
  settings: {
    title: "Darbo erdvės nustatymai",
    explain:
      "Viename faile: veiklos politika, tikslai ir projektai, kas kuriam Botui vadovauja ir kuo jis rūpinasi, biudžetai. Kitas „Novogent“ juos priima kaip savo savininko pakeitimus: kiekvienas įrašomas į pakeitimų istoriją ir jį galima anuliuoti. Žmonės, pareigos ir istorija lieka čia.",
    export: "Eksportuoti nustatymus",
    exporting: "Eksportuojama…",
    exportFailed: "Nepavyko eksportuoti nustatymų. Bandykite dar kartą.",
    import: "Importuoti nustatymus",
    importing: "Importuojama…",
    ownerOnly: "Importuoti nustatymus gali tik savininkas.",
    notSettings: "Tai ne „Novogent“ nustatymų failas.",
    tooLong: "Šiame faile esanti veiklos politika per ilga, kad tilptų į Botų nurodymus.",
    unreachable:
      "Šiuo metu nepavyksta nuskaityti Botų, todėl nieko neimportuota. Netrukus bandykite dar kartą.",
    importFailed: "Nepavyko importuoti nustatymų. Bandykite dar kartą.",
    done: "Nustatymai importuoti.",
    broughtIn: "Importuota: {{list}}.",
    nothing: "Šioje darbo erdvėje tokie nustatymai jau yra.",
    match:
      "Dar niekas nepakeista. Kiekvienam Botui iš failo pasirinkite vis kitą šios darbo erdvės Botą. Botams, kurių ID sutampa, bus pritaikyti nustatymai iš failo.",
    choose: "Pasirinkti Botą",
    notEnough:
      "Nepakanka laisvų Botų. Prijunkite jų kompiuterius arba importuokite trūkstamus Botų failus, tada vėl pasirinkite nustatymų failą.",
    cycle:
      "Taip Botai vadovautų vieni kitiems ratu. Patikrinkite, ką pasirinkote, ir komandos struktūrą.",
    summary: {
      policy: "veiklos politika",
      goals_one: "{{count}} tikslas",
      goals_few: "{{count}} tikslai",
      goals_many: "{{count}} tikslo",
      goals_other: "{{count}} tikslų",
      projects_one: "{{count}} projektas",
      projects_few: "{{count}} projektai",
      projects_many: "{{count}} projekto",
      projects_other: "{{count}} projektų",
      bots_one: "{{count}} Boto vieta komandoje ir pareigos",
      bots_few: "{{count}} Botų vieta komandoje ir pareigos",
      bots_many: "{{count}} Boto vieta komandoje ir pareigos",
      bots_other: "{{count}} Botų vieta komandoje ir pareigos",
      budgets_one: "{{count}} biudžetas",
      budgets_few: "{{count}} biudžetai",
      budgets_many: "{{count}} biudžeto",
      budgets_other: "{{count}} biudžetų",
    },
  },
  bots: {
    title: "Botai",
    explain:
      "Kiekvienas Botas perkeliamas atskiru failu su nurodymais, atmintimi, įgūdžiais ir rutinomis. Raktai ir prisijungimai lieka čia.",
    export: "Eksportuoti",
    exportFailed: "Nepavyko eksportuoti Boto {{name}}. Bandykite dar kartą.",
    import: "Importuoti Boto failą",
  },
  owner: {
    title: "Savininkai",
    you: "Turite savininko teises: kviečiate žmones, keičiate veiklos politiką bei biudžetus ir atsakote į Botų klausimus savininkams.",
    member:
      "Savininkai kviečia žmones, keičia veiklos politiką bei biudžetus ir atsako į Botų klausimus savininkams.",
    unknown: "Šiuo metu nepavyksta įkelti savininkų.",
    nobody: "Pirma ką nors pakvieskite: savininku gali tapti tik paskyrą turintis žmogus.",
    switch: "{{name}} turi savininko teises",
    last: "Bent vienas savininkas turi likti.",
    made: "Dabar {{name}} turi savininko teises.",
    removed: "Dabar {{name}} turi nario teises.",
    failed: "Nepavyko pakeisti. Bandykite dar kartą.",
  },
  webhooks: {
    title: "Atnaujintini webhookai",
    explain:
      "Žmogus, kuris nebėra savininkas, žino šių webhookų slaptuosius raktus ir vis dar gali paleisti rutinas. Atidarykite kiekvieną, sukurkite naują slaptąjį raktą ir įklijuokite jį paslaugoje, kuri kreipiasi į webhooką.",
    unknown: "Šiuo metu nepavyksta patikrinti, kuriems webhookams reikia naujo slaptojo rakto.",
  },
};
