import type { Translated } from "../../translation";

export const actions: Translated = {
  open: "Ce qu’a fait {{name}}",
  openNote_one: "Les dernières 24 heures",
  openNote_many: "Les derniers {{count}} de jours",
  openNote_other: "Les {{count}} derniers jours",
  title: "Ce qu’a fait {{name}}",
  intro_one:
    "Les outils utilisés par {{name}} et le moment de chaque utilisation, du plus récent au plus ancien. Novogent n’en garde qu’un court résumé, pendant {{count}} jour.",
  intro_many:
    "Les outils utilisés par {{name}} et le moment de chaque utilisation, du plus récent au plus ancien. Novogent n’en garde qu’un court résumé, pendant {{count}} de jours.",
  intro_other:
    "Les outils utilisés par {{name}} et le moment de chaque utilisation, du plus récent au plus ancien. Novogent n’en garde qu’un court résumé, pendant {{count}} jours.",
  empty_one: "{{name}} n’a utilisé aucun outil ces dernières 24 heures.",
  empty_many: "{{name}} n’a utilisé aucun outil ces derniers {{count}} de jours.",
  empty_other: "{{name}} n’a utilisé aucun outil ces {{count}} derniers jours.",
  loadFailed: "Impossible de charger les actions du Bot {{name}} pour le moment.",
  error: "Échec",
  blocked: "Bloqué avant l’exécution",
  private: "Dans la conversation d’une autre personne",
  earlier: "Afficher les actions précédentes",
};
