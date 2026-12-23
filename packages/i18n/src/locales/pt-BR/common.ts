import type { Translated } from "../../translation";

export const common: Translated = {
  retry: "Tentar de novo",
  loadFailed: "Parte desta página não carregou.",
  loading: "Carregando…",
  refreshing: "Recarregando a página…",
  back: "Voltar",
  close: "Fechar",
  fullScreen: "Tela cheia",
  search: "Buscar",
  noMatch: "Nenhum resultado para “{{query}}”",
  serverDays: "Aqui, os dias seguem o horário do servidor ({{zone}}).",
  colour: {
    system: "Abrir o seletor de cores",
    label: "Cor personalizada, em hex ou rgb",
    placeholder: "Outra, como #0ea5e9",
    invalid: "Escreva uma cor como #0ea5e9 ou rgb(14, 165, 233).",
  },
  time: {
    hour: "Hora",
    minute: "Minuto",
    half: "AM ou PM",
  },
  date: {
    previousMonth: "Mês anterior",
    nextMonth: "Próximo mês",
  },
};
