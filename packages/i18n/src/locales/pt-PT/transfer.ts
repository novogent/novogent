import type { Translated } from "../../translation";

export const transfer: Translated = {
  title: "Mover e passar a outra pessoa",
  intro:
    "Move este espaço de trabalho para outra instalação do Novogent ou passa-o a outra pessoa.",
  settings: {
    title: "Definições do espaço de trabalho",
    explain:
      "Um só ficheiro com a política operacional, os objetivos e projetos, a linha hierárquica de cada Bot, o que tem a seu cargo e os orçamentos. Noutro Novogent, entram como alterações do proprietário, cada uma no histórico de alterações e com opção de anular. As pessoas, as funções e o histórico ficam aqui.",
    export: "Exportar definições",
    exporting: "A exportar…",
    exportFailed: "Não foi possível exportar as definições. Tenta novamente.",
    import: "Importar definições",
    importing: "A importar…",
    ownerOnly: "Só o proprietário pode importar definições.",
    notSettings: "Este não é um ficheiro de definições do Novogent.",
    tooLong: "A política operacional desse ficheiro é demasiado longa para as instruções dos Bots.",
    unreachable:
      "De momento não é possível aceder aos Bots, por isso nada foi importado. Tenta novamente daqui a pouco.",
    importFailed: "Não foi possível importar as definições. Tenta novamente.",
    done: "Definições importadas.",
    broughtIn: "Importado: {{list}}.",
    nothing: "Este espaço de trabalho já tem estas definições.",
    match:
      "Ainda nada mudou. Escolhe aqui um Bot diferente para cada Bot do ficheiro. Os Bots com o mesmo ID ficam com as definições do ficheiro.",
    choose: "Escolher um Bot",
    notEnough:
      "Não há Bots disponíveis suficientes. Liga os computadores deles ou importa os ficheiros dos Bots em falta e volta a escolher o ficheiro de definições.",
    cycle:
      "Estas linhas hierárquicas iam criar um ciclo. Verifica os Bots escolhidos e o organigrama.",
    summary: {
      policy: "a política operacional",
      goals_one: "{{count}} objetivo",
      goals_many: "{{count}} de objetivos",
      goals_other: "{{count}} objetivos",
      projects_one: "{{count}} projeto",
      projects_many: "{{count}} de projetos",
      projects_other: "{{count}} projetos",
      bots_one: "linha hierárquica e responsabilidades de {{count}} Bot",
      bots_many: "linhas hierárquicas e responsabilidades de {{count}} de Bots",
      bots_other: "linhas hierárquicas e responsabilidades de {{count}} Bots",
      budgets_one: "{{count}} orçamento",
      budgets_many: "{{count}} de orçamentos",
      budgets_other: "{{count}} orçamentos",
    },
  },
  bots: {
    title: "Bots",
    explain:
      "Cada Bot vai no seu próprio ficheiro, com as instruções, a memória, as competências e as rotinas. As chaves e as sessões iniciadas ficam aqui.",
    export: "Exportar",
    exportFailed: "Não foi possível exportar {{name}}. Tenta novamente.",
    import: "Importar ficheiro de Bot",
  },
  owner: {
    title: "Proprietários",
    you: "Tens a função de proprietário nesta instalação: convidas pessoas, alteras a política e os orçamentos e respondes ao que os Bots perguntam aos proprietários.",
    member:
      "Os proprietários convidam pessoas, alteram a política e os orçamentos e respondem ao que os Bots lhes perguntam.",
    unknown: "De momento não é possível ver quem são os proprietários.",
    nobody: "Convida primeiro alguém: só uma pessoa com conta pode passar a proprietário.",
    switch: "{{name}} tem a função de proprietário",
    last: "A instalação precisa de um proprietário.",
    made: "{{name}} tem agora a função de proprietário.",
    removed: "{{name}} tem agora a função de membro.",
    failed: "Não foi possível fazer a alteração. Tenta novamente.",
  },
  webhooks: {
    title: "Webhooks a renovar",
    explain:
      "Alguém que já não é proprietário conhece os segredos destes webhooks e ainda pode iniciar as rotinas. Abre cada um, cria um novo segredo e cola-o no serviço que o chama.",
    unknown: "De momento não é possível verificar que webhooks precisam de um novo segredo.",
  },
};
