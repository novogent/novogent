import type { Translated } from "../../translation";

export const transfer: Translated = {
  title: "Přesun a předání",
  intro:
    "Přesuňte tento pracovní prostor do jiné instalace Novogentu, nebo ho předejte někomu jinému.",
  settings: {
    title: "Nastavení pracovního prostoru",
    explain:
      "Provozní zásady, cíle a projekty, zařazení každého Bota v týmu a co má na starosti, i rozpočty, to všechno v jednom souboru. Jiný Novogent je převezme jako změny od svého vlastníka: každá bude v historii změn a půjde vrátit zpět. Lidé, pozice a historie zůstanou tady.",
    export: "Exportovat nastavení",
    exporting: "Exportování…",
    exportFailed: "Nastavení se nepodařilo exportovat. Zkuste to znovu.",
    import: "Importovat nastavení",
    importing: "Importování…",
    ownerOnly: "Nastavení může importovat jen vlastník.",
    notSettings: "Toto není soubor s nastavením Novogentu.",
    tooLong: "Provozní zásady v tomto souboru jsou pro pokyny Botů příliš dlouhé.",
    unreachable: "Boty teď nejde načíst, takže se nic neimportovalo. Zkuste to za chvíli znovu.",
    importFailed: "Nastavení se nepodařilo importovat. Zkuste to znovu.",
    done: "Nastavení importováno.",
    broughtIn: "Převzato: {{list}}.",
    nothing: "Tento pracovní prostor už stejné nastavení má.",
    match:
      "Zatím se nic nezměnilo. Každému Botovi ze souboru přiřaďte jednoho zdejšího Bota, pokaždé jiného. Boti se stejným ID dostanou svoje nastavení ze souboru.",
    choose: "Vybrat Bota",
    notEnough:
      "Není k dispozici dost Botů. Připojte jejich počítače nebo importujte chybějící soubory Botů a pak soubor s nastavením vyberte znovu.",
    cycle:
      "Podle tohoto výběru by vedení v týmu tvořilo kruh. Zkontrolujte vybrané Boty a strukturu týmu.",
    summary: {
      policy: "provozní zásady",
      goals_one: "{{count}} cíl",
      goals_few: "{{count}} cíle",
      goals_many: "{{count}} cíle",
      goals_other: "{{count}} cílů",
      projects_one: "{{count}} projekt",
      projects_few: "{{count}} projekty",
      projects_many: "{{count}} projektu",
      projects_other: "{{count}} projektů",
      bots_one: "zařazení a náplň práce {{count}} Bota",
      bots_few: "zařazení a náplň práce {{count}} Botů",
      bots_many: "zařazení a náplň práce {{count}} Bota",
      bots_other: "zařazení a náplň práce {{count}} Botů",
      budgets_one: "{{count}} rozpočet",
      budgets_few: "{{count}} rozpočty",
      budgets_many: "{{count}} rozpočtu",
      budgets_other: "{{count}} rozpočtů",
    },
  },
  bots: {
    title: "Boti",
    explain:
      "Každý Bot se přesouvá jako samostatný soubor s pokyny, pamětí, dovednostmi a rutinami. Klíče a přihlášení zůstanou tady.",
    export: "Exportovat",
    exportFailed: "Bota {{name}} se nepodařilo exportovat. Zkuste to znovu.",
    import: "Přidat Bota ze souboru",
  },
  owner: {
    title: "Vlastníci",
    you: "V této instalaci máte roli vlastníka: zvete lidi, měníte provozní zásady a rozpočty a odpovídáte Botům, když se ptají vlastníků.",
    member:
      "Vlastníci zvou lidi, mění provozní zásady a rozpočty a odpovídají Botům, když se ptají vlastníků.",
    unknown: "Vlastníky teď nejde načíst.",
    nobody: "Nejdřív někoho pozvěte: vlastníkem se může stát jen člověk s účtem.",
    switch: "{{name}} má roli vlastníka",
    last: "Instalace potřebuje aspoň jednoho vlastníka.",
    made: "{{name}} má teď roli vlastníka.",
    removed: "{{name}} má teď roli člena.",
    failed: "Změnu se nepodařilo uložit. Zkuste to znovu.",
  },
  webhooks: {
    title: "Webhooky, které potřebují nový tajný klíč",
    explain:
      "Někdo, kdo už není vlastníkem, zná tajné klíče těchto webhooků a pořád může spouštět jejich rutiny. Každý webhook otevřete, vytvořte nový tajný klíč a vložte ho do služby, která ho volá.",
    unknown: "Teď nejde zjistit, které webhooky potřebují nový tajný klíč.",
  },
};
