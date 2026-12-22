import type { Translated } from "../../translation";

export const transfer: Translated = {
  title: "Déplacer ou transmettre",
  intro:
    "Déplacez cet espace de travail vers une autre installation de Novogent, ou transmettez-le à quelqu’un.",
  settings: {
    title: "Paramètres de l’espace de travail",
    explain:
      "Un seul fichier réunit les règles d’autonomie, les objectifs et les projets, le rattachement et les responsabilités de chaque Bot, ainsi que les budgets. Dans l’autre Novogent, ils arrivent comme des modifications de son propriétaire, chacune inscrite dans l’historique et annulable. Les personnes, les fonctions et le passé restent ici.",
    export: "Exporter les paramètres",
    exporting: "Exportation…",
    exportFailed: "Impossible d’exporter les paramètres. Réessayez.",
    import: "Importer des paramètres",
    importing: "Importation…",
    ownerOnly: "Seul un propriétaire peut importer des paramètres.",
    notSettings: "Ce n’est pas un fichier de paramètres Novogent.",
    tooLong:
      "Les règles d’autonomie de ce fichier sont trop longues pour les instructions des Bots.",
    unreachable:
      "Impossible de lire les Bots pour le moment : rien n’a été importé. Réessayez dans un instant.",
    importFailed: "Impossible d’importer les paramètres. Réessayez.",
    done: "Paramètres importés.",
    broughtIn: "Importé : {{list}}.",
    nothing: "Cet espace de travail a déjà ces paramètres.",
    match:
      "Rien n’a encore changé. Pour chaque Bot du fichier, choisissez un Bot différent ici. Les Bots dont l’ID correspond gardent leurs paramètres du fichier.",
    choose: "Choisir un Bot",
    notEnough:
      "Il n’y a pas assez de Bots disponibles. Connectez leurs ordinateurs ou importez les fichiers des Bots manquants, puis choisissez à nouveau le fichier de paramètres.",
    cycle:
      "Avec ces choix, les rattachements tourneraient en boucle. Vérifiez les Bots choisis et l’organigramme.",
    summary: {
      policy: "les règles d’autonomie",
      goals_one: "{{count}} objectif",
      goals_many: "{{count}} d’objectifs",
      goals_other: "{{count}} objectifs",
      projects_one: "{{count}} projet",
      projects_many: "{{count}} de projets",
      projects_other: "{{count}} projets",
      bots_one: "le rattachement et les responsabilités de {{count}} Bot",
      bots_many: "les rattachements et les responsabilités de {{count}} de Bots",
      bots_other: "les rattachements et les responsabilités de {{count}} Bots",
      budgets_one: "{{count}} budget",
      budgets_many: "{{count}} de budgets",
      budgets_other: "{{count}} budgets",
    },
  },
  bots: {
    title: "Bots",
    explain:
      "Chaque Bot voyage dans son propre fichier, avec ses instructions, sa mémoire, ses compétences et ses routines. Les clés et les connexions aux comptes restent ici.",
    export: "Exporter",
    exportFailed: "Impossible d’exporter {{name}}. Réessayez.",
    import: "Importer un fichier de Bot",
  },
  owner: {
    title: "Propriétaires",
    you: "Vous êtes propriétaire de cette installation : vous invitez des personnes, modifiez les règles d’autonomie et les budgets, et répondez aux questions que les Bots posent aux propriétaires.",
    member:
      "Les propriétaires invitent des personnes, modifient les règles d’autonomie et les budgets, et répondent aux questions que les Bots leur posent.",
    unknown: "Impossible de lire la liste des propriétaires pour le moment.",
    nobody: "Invitez d’abord quelqu’un : il faut un compte pour devenir propriétaire.",
    switch: "{{name}} a le rôle de propriétaire",
    last: "L’installation doit garder au moins un propriétaire.",
    made: "{{name}} a maintenant le rôle de propriétaire.",
    removed: "{{name}} a maintenant le rôle de membre.",
    failed: "Impossible de changer ce rôle. Réessayez.",
  },
  webhooks: {
    title: "Webhooks à renouveler",
    explain:
      "Une personne qui n’est plus propriétaire connaît les secrets de ces webhooks et peut encore lancer les routines. Ouvrez chaque webhook, créez un nouveau secret et collez-le dans le service qui appelle ce webhook.",
    unknown: "Impossible de vérifier pour le moment quels webhooks ont besoin d’un nouveau secret.",
  },
};
