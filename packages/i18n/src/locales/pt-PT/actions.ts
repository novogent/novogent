import type { Translated } from "../../translation";

export const actions: Translated = {
  open: "O que {{name}} fez",
  openNote_one: "No último dia",
  openNote_many: "Nos últimos {{count}} de dias",
  openNote_other: "Nos últimos {{count}} dias",
  title: "O que {{name}} fez",
  intro_one:
    "As ferramentas que {{name}} usou e quando, das mais recentes para as mais antigas. O Novogent guarda só um breve resumo, durante {{count}} dia.",
  intro_many:
    "As ferramentas que {{name}} usou e quando, das mais recentes para as mais antigas. O Novogent guarda só um breve resumo, durante {{count}} de dias.",
  intro_other:
    "As ferramentas que {{name}} usou e quando, das mais recentes para as mais antigas. O Novogent guarda só um breve resumo, durante {{count}} dias.",
  empty_one: "{{name}} não usou ferramentas no último dia.",
  empty_many: "{{name}} não usou ferramentas nos últimos {{count}} de dias.",
  empty_other: "{{name}} não usou ferramentas nos últimos {{count}} dias.",
  loadFailed: "Não foi possível carregar o que {{name}} fez.",
  error: "Falhou",
  blocked: "Bloqueado antes de ser executado",
  private: "Na conversa de outra pessoa",
  earlier: "Mostrar anteriores",
};
