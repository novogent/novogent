import type { Translated } from "../../translation";

export const common: Translated = {
  retry: "Tentar novamente",
  loadFailed: "Parte desta página não carregou.",
  loading: "A carregar…",
  refreshing: "A recarregar a página…",
  back: "Voltar",
  close: "Fechar",
  fullScreen: "Ecrã inteiro",
  search: "Pesquisar",
  noMatch: "Nenhum resultado para “{{query}}”",
  serverDays: "Os dias nesta página seguem o relógio do servidor ({{zone}}).",
  colour: {
    system: "Abrir seletor de cores",
    label: "Cor personalizada, em hex ou rgb",
    placeholder: "Personalizada, como #0ea5e9",
    invalid: "Escreve uma cor como #0ea5e9 ou rgb(14, 165, 233).",
  },
  time: {
    hour: "Hora",
    minute: "Minuto",
    half: "AM ou PM",
  },
  date: {
    previousMonth: "Mês anterior",
    nextMonth: "Mês seguinte",
  },
};
