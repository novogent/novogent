import type { Translated } from "../../translation";

export const views: Translated = {
  title: "Vistas",
  intro:
    "Páginas que os teus Bots registaram para mostrar um tipo de resultado sempre da mesma forma. Cada resposta guarda só os seus dados e mantém o aspeto com que foi escrita, mesmo que a vista mude depois.",
  rowDetail: "Como os Bots mostram resultados que se repetem",
  count_one: "{{count}} vista",
  count_many: "{{count}} de vistas",
  count_other: "{{count}} vistas",
  empty:
    "Ainda não há vistas. Pede a um Bot que mostre um resultado sempre da mesma forma, como os resultados dos anúncios por campanha, e a vista fica registada aqui.",
  loadError: "Não foi possível carregar as vistas.",
  sample: "Com dados de exemplo",
  name: "Nome nas respostas",
  fields: "Dados que lê",
  by: "Registada por {{name}}",
  changed: "Alterada: {{when}}",
  someone: "alguém",
  remove: "Remover",
  removed: "Vista {{view}} removida. As respostas que já a usavam ficam como estão.",
  removeFailed: "Não foi possível remover a vista.",
  recentChanges: "Alterações recentes nas vistas",
  ready: {
    title: "Vistas prontas a usar",
    note: "Adiciona uma e todos os Bots podem usá-la para mostrar os seus resultados.",
    add: "Adicionar",
    added: "Vista {{view}} adicionada. Todos os Bots já a podem usar.",
    addFailed: "Não foi possível adicionar a vista {{view}}. Tenta novamente.",
  },
};
