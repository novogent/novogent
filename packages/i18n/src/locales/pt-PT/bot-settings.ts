import type { Translated } from "../../translation";

export const botSettings: Translated = {
  row: "Como {{name}} trabalha",
  rowNote: "Limites, rapidez e muito mais",
  title: "Como {{name}} trabalha",
  intro:
    "O Hermes escolhe um bom valor para cada uma destas definições. Altera-as só se sentires falta de alguma coisa. As alterações aplicam-se numa nova conversa ou quando o Hermes reabrir esta.",
  loadError:
    "Não foi possível ler as definições. Confirma que o Hermes está a funcionar e tenta novamente.",
  groups: {
    work: "Quanto tempo trabalha",
    summary: "Resumo de conversas longas",
    helpers: "Ajudantes",
    time: "Limites de tempo",
    speed: "Rapidez",
    channels: "Nas apps de mensagens",
  },
  summaryNote: "Aqui, as alterações aplicam-se a partir da próxima mensagem.",
  helpersNote:
    "Os ajudantes são cópias do Bot que tratam ao mesmo tempo de partes de uma tarefa grande.",
  known: {
    maxTurns: "Passos por mensagem",
    maxTurnsNote:
      "Cada ferramenta que o Bot usa conta como um passo. Quando atinge o limite, para.",
    runBudget: "Tempo por mensagem",
    runBudgetNote: "Quando este tempo está quase a acabar, o Bot recebe indicação para concluir.",
    summarize: "Resumir conversas longas",
    summarizeNote:
      "As mensagens mais antigas dão lugar a um resumo, para a conversa nunca ficar demasiado longa para o modelo.",
    summarizeAt: "Resumir quando a memória do modelo estiver",
    summarizeAtNote: "Os modelos com pouca memória esperam até estar pelo menos 75% cheia.",
    helpersAtOnce: "Ajudantes em simultâneo",
    helpersAtOnceNote: "Com mais ajudantes, o trabalho acaba mais cedo e custa mais.",
    helperSteps: "Passos por ajudante",
    helperStepsNote: "Ao atingir o limite, o ajudante para.",
    questionWait: "Espera pela tua resposta",
    questionWaitNote: "Quando o Bot faz uma pergunta, avança sem ti ao fim deste tempo.",
    helperIdle: "Espera por um ajudante parado",
    helperIdleNote: "Um ajudante que não avance durante este tempo é interrompido.",
    fast: "Respostas rápidas",
    fastNote: "Só alguns modelos conseguem responder mais depressa e, em geral, isso custa mais.",
    streaming: "Mostrar as respostas à medida que são escritas",
    streamingNote:
      "Aplica-se quando as apps de mensagens reiniciarem. Só algumas o conseguem mostrar.",
    interim: "Dizer o que está a fazer",
    interimNote:
      "Mensagens curtas enquanto o Bot trabalha, antes da resposta final. Também no Novogent.",
    footer: "Adicionar detalhes por baixo das respostas",
    footerNote: "Uma linha com o modelo e quão cheia está a sua memória.",
  },
  fast: {
    off: "Desativadas",
    fast: "Sempre",
    auto: "No início de cada resposta",
    cold: "Na primeira resposta da conversa",
  },
  noLimit: "Sem limite",
  steps_one: "{{count}} passo",
  steps_many: "{{count}} de passos",
  steps_other: "{{count}} passos",
  helpers_one: "{{count}} ajudante",
  helpers_many: "{{count}} de ajudantes",
  helpers_other: "{{count}} ajudantes",
  full: "{{percent}} cheia",
  standard: "Predefinição do Hermes: {{value}}",
  reset: "Repor predefinição",
  resetNamed: "Repor predefinição de “{{setting}}”",
  saved: "Definição “{{setting}}” guardada.",
  applies: {
    now: "Aplica-se a partir da próxima mensagem.",
    nextSession: "Aplica-se numa nova conversa ou quando o Hermes reabrir esta.",
    messagingRestart: "Aplica-se quando as apps de mensagens reiniciarem.",
  },
  undo: "Anular",
  undone: "Alteração anulada. A definição voltou a ficar como estava.",
  failed: "Não foi possível guardar a definição. Tenta novamente.",
  refused: "O Hermes não aceitou este valor.",
  changes: "Histórico de alterações",
  advanced: {
    title: "Avançadas",
    note: "Todas as outras definições do Hermes, nas palavras do próprio Hermes. Um valor errado pode impedir o Bot de trabalhar.",
    search: "Pesquisar em todas as definições",
    none: "Nenhuma definição corresponde a estas palavras.",
    more_one: "Há {{count}} resultado. Acrescenta uma palavra para veres menos.",
    more_many: "Há {{count}} de resultados. Acrescenta uma palavra para veres menos.",
    more_other: "Há {{count}} resultados. Acrescenta uma palavra para veres menos.",
    failed: "Não foi possível pesquisar nas definições. Tenta novamente.",
    elsewhere: "Noutra página",
    locked: "Bloqueada",
    secret: "Confidencial",
    parts: "Vários valores",
    on: "Ativada",
    off: "Desativada",
    empty: "Em branco",
    value: "Valor",
    listHint: "Um por linha.",
    anyHint: "Texto, um número, true ou false. Deixa em branco para não definir nada.",
    notNumber: "Escreve um número.",
    save: "Guardar",
    openPage: "Abrir essa página",
    held: {
      action: "Esta definição tem um lugar próprio no Novogent e é lá que se altera.",
      secret:
        "Aqui está uma palavra-passe ou uma chave, por isso nunca é mostrada. As palavras-passe adicionam-se na página Palavras-passe do Bot.",
      shape: "Esta definição é composta por vários valores, por isso não pode ser alterada aqui.",
      bot: "Um Bot não pode alterar isto.",
    },
    guard: {
      approvals:
        "Isto determina o que um Bot executa sem perguntar. É a política da tua empresa que o define.",
      allowedCommands:
        "Um comando desta lista é executado sem perguntar. Podes adicionar um quando respondes ao pedido do Bot.",
      container: "Isto deixaria os comandos do Bot sair do espaço fechado em que são executados.",
      suggestions:
        "O Novogent não mostra sugestões de mensagens, por isso cada uma só gastaria dinheiro.",
      apiHost: "O próprio Novogent usa esta parte do Hermes.",
      remoteAccess:
        "Isto abriria outra entrada no computador. Quem pode entrar define-se em Acesso remoto, nas Definições.",
      skillWords:
        "O Novogent mantém isto com folga suficiente para o Bot saber quando usar cada competência.",
    },
  },
};
