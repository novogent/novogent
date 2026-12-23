import type { Translated } from "../../translation";

export const botSettings: Translated = {
  row: "Comment travaille {{name}}",
  rowNote: "Limites, vitesse et plus encore",
  title: "Comment travaille {{name}}",
  intro:
    "Hermes choisit une bonne valeur pour chacun de ces paramètres. N’en modifiez un que si quelque chose vous manque. Les modifications prennent effet dans la prochaine nouvelle discussion, ou quand Hermes rouvre celle-ci.",
  loadError: "Impossible de lire les paramètres. Vérifiez qu’Hermes fonctionne, puis réessayez.",
  groups: {
    work: "Durée du travail",
    summary: "Résumé des longues discussions",
    helpers: "Assistants",
    time: "Limites de temps",
    speed: "Vitesse",
    channels: "Dans les applis de messagerie",
  },
  summaryNote: "Ces modifications prennent effet dès le prochain message.",
  helpersNote:
    "Les assistants sont des copies du Bot qui travaillent en même temps sur les différentes parties d’une grande tâche.",
  known: {
    maxTurns: "Étapes par message",
    maxTurnsNote:
      "Chaque outil utilisé par le Bot compte pour une étape. Il s’arrête quand il atteint la limite.",
    runBudget: "Temps par message",
    runBudgetNote: "Vers la fin de ce délai, le Bot est invité à conclure.",
    summarize: "Résumer les longues discussions",
    summarizeNote:
      "Les anciens messages sont remplacés par un résumé : la discussion ne devient jamais trop longue pour le modèle.",
    summarizeAt: "Résumer quand la mémoire du modèle atteint",
    summarizeAtNote:
      "Les modèles dont la mémoire est petite attendent qu’elle soit remplie à 75 % au moins.",
    helpersAtOnce: "Assistants en même temps",
    helpersAtOnceNote: "Plus il y a d’assistants, plus le travail va vite et plus il coûte cher.",
    helperSteps: "Étapes par assistant",
    helperStepsNote: "Un assistant s’arrête quand il atteint la limite.",
    questionWait: "Attente de votre réponse",
    questionWaitNote:
      "Quand le Bot pose une question, il continue sans vous une fois ce délai passé.",
    helperIdle: "Attente d’un assistant bloqué",
    helperIdleNote: "Un assistant qui n’avance pas pendant tout ce temps est arrêté.",
    fast: "Réponses rapides",
    fastNote:
      "Seuls certains modèles peuvent répondre plus vite, et cela coûte généralement plus cher.",
    streaming: "Afficher les réponses au fil de l’écriture",
    streamingNote:
      "Prend effet au redémarrage de la messagerie. Seules certaines applis le permettent.",
    interim: "Annoncer ce que fait le Bot",
    interimNote:
      "De courts messages pendant que le Bot travaille, avant sa réponse finale. Vaut aussi dans Novogent.",
    footer: "Ajouter des détails sous les réponses",
    footerNote: "Une ligne qui indique le modèle et le remplissage de sa mémoire.",
  },
  fast: {
    off: "Désactivées",
    fast: "Toujours",
    auto: "Au début de chaque réponse",
    cold: "À la première réponse d’une discussion",
  },
  noLimit: "Aucune limite",
  steps_one: "{{count}} étape",
  steps_many: "{{count}} d’étapes",
  steps_other: "{{count}} étapes",
  helpers_one: "{{count}} assistant",
  helpers_many: "{{count}} d’assistants",
  helpers_other: "{{count}} assistants",
  full: "{{percent}} de remplissage",
  standard: "Valeur par défaut d’Hermes : {{value}}",
  reset: "Rétablir la valeur par défaut",
  resetNamed: "Rétablir la valeur par défaut : « {{setting}} »",
  saved: "Paramètre enregistré : « {{setting}} ».",
  applies: {
    now: "Prend effet dès le prochain message.",
    nextSession:
      "Prend effet dans la prochaine nouvelle discussion, ou quand Hermes rouvre celle-ci.",
    messagingRestart: "Prend effet au redémarrage de la messagerie.",
  },
  undo: "Annuler",
  undone: "Modification annulée. Le paramètre est comme avant.",
  failed: "Impossible d’enregistrer le paramètre. Réessayez.",
  refused: "Hermes n’a pas accepté cette valeur.",
  changes: "Historique des modifications",
  advanced: {
    title: "Avancé",
    note: "Tous les autres paramètres d’Hermes, tels qu’Hermes les décrit. Une mauvaise valeur peut empêcher le Bot de fonctionner.",
    search: "Rechercher dans tous les paramètres",
    none: "Aucun paramètre ne correspond à ces mots.",
    more_one: "{{count}} résultat. Ajoutez un mot pour affiner la recherche.",
    more_many: "{{count}} de résultats. Ajoutez un mot pour affiner la recherche.",
    more_other: "{{count}} résultats. Ajoutez un mot pour affiner la recherche.",
    failed: "Impossible de rechercher dans les paramètres. Réessayez.",
    elsewhere: "Sur une autre page",
    locked: "Verrouillé",
    secret: "Secret",
    parts: "Plusieurs valeurs",
    on: "Activé",
    off: "Désactivé",
    empty: "Vide",
    value: "Valeur",
    listHint: "Une par ligne.",
    anyHint: "Du texte, un nombre, true ou false. Laissez vide pour ne rien définir.",
    notNumber: "Saisissez un nombre.",
    save: "Enregistrer",
    openPage: "Ouvrir cette page",
    held: {
      action: "Ce paramètre a sa propre place dans Novogent : c’est là qu’il se modifie.",
      secret:
        "Ce paramètre contient un mot de passe ou une clé et ne s’affiche donc jamais. Les mots de passe s’ajoutent sur la page Mots de passe du Bot.",
      shape: "Ce paramètre réunit plusieurs valeurs et ne peut donc pas être modifié ici.",
      bot: "Un Bot ne peut pas modifier ce paramètre.",
    },
    guard: {
      approvals:
        "Ce paramètre détermine ce qu’un Bot exécute sans demander. Il dépend des règles d’autonomie de votre entreprise.",
      allowedCommands:
        "Une commande qui figure ici s’exécute sans demander. Vous en ajoutez une en répondant à la demande du Bot.",
      container:
        "Les commandes du Bot pourraient alors sortir de l’espace fermé où elles s’exécutent.",
      suggestions:
        "Novogent n’affiche pas les messages suggérés : ils ne feraient que coûter de l’argent.",
      apiHost: "Novogent utilise lui-même cette partie d’Hermes.",
      remoteAccess:
        "Cela ouvrirait un autre accès à l’ordinateur. C’est l’accès à distance, dans Paramètres, qui détermine qui peut entrer.",
      skillWords:
        "Novogent garde cette valeur assez large pour que le Bot sache quand utiliser chaque compétence.",
    },
  },
};
