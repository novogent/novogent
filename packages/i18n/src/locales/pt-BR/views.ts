import type { Translated } from "../../translation";

export const views: Translated = {
  title: "Visualizações",
  intro:
    "Páginas que seus Bots registraram para mostrar um tipo de resultado sempre do mesmo jeito. Uma resposta guarda só os próprios números, então continua como era quando foi escrita, mesmo que a visualização mude depois.",
  rowDetail: "Como os Bots mostram resultados que se repetem",
  count_one: "{{count}} visualização",
  count_many: "{{count}} de visualizações",
  count_other: "{{count}} visualizações",
  empty:
    "Nenhuma visualização ainda. Peça a um Bot para mostrar um resultado sempre do mesmo jeito, como os resultados de anúncios por campanha, e ele registra a visualização aqui.",
  loadError: "Não foi possível carregar as visualizações.",
  sample: "Com dados de exemplo",
  name: "Nome nas respostas",
  fields: "Dados que lê",
  by: "Registro de {{name}}",
  changed: "Alteração: {{when}}",
  someone: "alguém",
  remove: "Remover",
  removed:
    "Visualização removida: {{view}}. As respostas que já usam essa visualização continuam iguais.",
  removeFailed: "Não foi possível remover a visualização.",
  recentChanges: "Alterações recentes nas visualizações",
  ready: {
    title: "Visualizações prontas",
    note: "Adicione uma e todos os Bots podem usar para mostrar resultados.",
    add: "Adicionar",
    added: "Visualização adicionada: {{view}}. Todos os Bots já podem usar.",
    addFailed: "Não foi possível adicionar a visualização {{view}}. Tente de novo.",
  },
};
