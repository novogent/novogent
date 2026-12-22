import type { Translated } from "../../translation";

export const views: Translated = {
  title: "Vues",
  intro:
    "Des pages créées par vos Bots pour présenter un type de résultat toujours de la même façon. Une réponse ne garde que ses chiffres : elle conserve son aspect d’origine même si la vue change ensuite.",
  rowDetail: "Comment les Bots présentent les résultats récurrents",
  count_one: "{{count}} vue",
  count_many: "{{count}} de vues",
  count_other: "{{count}} vues",
  empty:
    "Aucune vue pour le moment. Demandez à un Bot de toujours présenter un résultat de la même façon, par exemple les résultats publicitaires par campagne : il enregistrera la vue ici.",
  loadError: "Impossible de charger les vues.",
  sample: "Avec des données d’exemple",
  name: "Nom dans les réponses",
  fields: "Données utilisées",
  by: "Enregistrée par {{name}}",
  changed: "Modification : {{when}}",
  someone: "quelqu’un",
  remove: "Supprimer",
  removed: "Vue supprimée : {{view}}. Les réponses qui l’utilisent déjà la gardent.",
  removeFailed: "Impossible de supprimer la vue.",
  recentChanges: "Dernières modifications des vues",
  ready: {
    title: "Vues prêtes à l’emploi",
    note: "Ajoutez-en une et tous les Bots pourront présenter leurs résultats avec.",
    add: "Ajouter",
    added: "Vue ajoutée : {{view}}. Tous les Bots peuvent maintenant l’utiliser.",
    addFailed: "Impossible d’ajouter la vue {{view}}. Réessayez.",
  },
};
