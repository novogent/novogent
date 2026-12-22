import type { Translated } from "../../translation";

export const actions: Translated = {
  open: "O que {{name}} fez",
  openNote_one: "Último dia",
  openNote_many: "Últimos {{count}} de dias",
  openNote_other: "Últimos {{count}} dias",
  title: "O que {{name}} fez",
  intro_one:
    "As ferramentas que {{name}} usou e quando, da mais recente à mais antiga. O Novogent mantém só um breve resumo, por {{count}} dia.",
  intro_many:
    "As ferramentas que {{name}} usou e quando, da mais recente à mais antiga. O Novogent mantém só um breve resumo, por {{count}} de dias.",
  intro_other:
    "As ferramentas que {{name}} usou e quando, da mais recente à mais antiga. O Novogent mantém só um breve resumo, por {{count}} dias.",
  empty_one: "{{name}} não usou nenhuma ferramenta no último dia.",
  empty_many: "{{name}} não usou nenhuma ferramenta nos últimos {{count}} de dias.",
  empty_other: "{{name}} não usou nenhuma ferramenta nos últimos {{count}} dias.",
  loadFailed: "Não é possível carregar agora o que {{name}} fez.",
  error: "Falhou",
  blocked: "Bloqueado antes da execução",
  private: "Na conversa de outra pessoa",
  earlier: "Mostrar anteriores",
};
