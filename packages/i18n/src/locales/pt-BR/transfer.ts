import type { Translated } from "../../translation";

export const transfer: Translated = {
  title: "Mudança e transferência",
  intro:
    "Leve este espaço de trabalho para outra instalação do Novogent ou transfira para outra pessoa.",
  settings: {
    title: "Configurações do espaço de trabalho",
    explain:
      "Um só arquivo com a política operacional, os objetivos e projetos, a quem cada Bot responde e do que cuida, além dos orçamentos. Outro Novogent importa tudo como alterações do proprietário, cada uma no histórico de alterações e com opção de desfazer. Pessoas, funções e histórico ficam aqui.",
    export: "Exportar configurações",
    exporting: "Exportando…",
    exportFailed: "Não foi possível exportar as configurações. Tente de novo.",
    import: "Importar configurações",
    importing: "Importando…",
    ownerOnly: "Só um proprietário pode importar configurações.",
    notSettings: "Este não é um arquivo de configurações do Novogent.",
    tooLong: "A política operacional desse arquivo é longa demais para as instruções dos Bots.",
    unreachable:
      "Não é possível ler os Bots agora, por isso nada foi importado. Tente de novo daqui a pouco.",
    importFailed: "Não foi possível importar as configurações. Tente de novo.",
    done: "Configurações importadas.",
    broughtIn: "Importado: {{list}}.",
    nothing: "Este espaço de trabalho já tem essas configurações.",
    match:
      "Nada mudou ainda. Associe cada Bot do arquivo a um Bot daqui, sem repetir. Bots com o mesmo ID recebem as configurações que estão no arquivo.",
    choose: "Escolher um Bot",
    notEnough:
      "Não há Bots disponíveis em número suficiente. Conecte os computadores deles ou importe os arquivos dos Bots que faltam e escolha o arquivo de configurações de novo.",
    cycle:
      "Esses vínculos formariam um ciclo no organograma. Confira os Bots escolhidos e o organograma.",
    summary: {
      policy: "a política operacional",
      goals_one: "{{count}} objetivo",
      goals_many: "{{count}} de objetivos",
      goals_other: "{{count}} objetivos",
      projects_one: "{{count}} projeto",
      projects_many: "{{count}} de projetos",
      projects_other: "{{count}} projetos",
      bots_one: "vínculo e responsabilidades de {{count}} Bot",
      bots_many: "vínculos e responsabilidades de {{count}} de Bots",
      bots_other: "vínculos e responsabilidades de {{count}} Bots",
      budgets_one: "{{count}} orçamento",
      budgets_many: "{{count}} de orçamentos",
      budgets_other: "{{count}} orçamentos",
    },
  },
  bots: {
    title: "Bots",
    explain:
      "Cada Bot vai em um arquivo próprio, com instruções, memória, habilidades e rotinas. Chaves e logins ficam aqui.",
    export: "Exportar",
    exportFailed: "Não foi possível exportar {{name}}. Tente de novo.",
    import: "Importar arquivo de Bot",
  },
  owner: {
    title: "Proprietários",
    you: "Você tem o papel de proprietário nesta instalação: convida pessoas, altera a política e os orçamentos e responde ao que os Bots perguntam aos proprietários.",
    member:
      "Os proprietários convidam pessoas, alteram a política e os orçamentos e respondem ao que os Bots perguntam a eles.",
    unknown: "Não é possível ver os proprietários agora.",
    nobody: "Convide alguém primeiro: só quem tem conta pode ter o papel de proprietário.",
    switch: "{{name}} tem o papel de proprietário",
    last: "A instalação precisa de pelo menos um proprietário.",
    made: "{{name}} agora tem o papel de proprietário.",
    removed: "{{name}} agora é membro.",
    failed: "Não foi possível alterar. Tente de novo.",
  },
  webhooks: {
    title: "Webhooks a renovar",
    explain:
      "Alguém que não tem mais o papel de proprietário conhece os segredos destes webhooks e ainda pode iniciar as rotinas. Abra cada um, crie um novo segredo e cole no serviço que faz a chamada.",
    unknown: "Não é possível verificar agora quais webhooks precisam de um novo segredo.",
  },
};
