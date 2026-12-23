import type { Translated } from "../../translation";

export const onboarding: Translated = {
  skip: "Passer",
  welcome: {
    title: "Découvrez Novogent",
    body: "Des Bots qui travaillent pour vous, sur votre propre ordinateur.",
    start: "Commencer",
  },
  look: {
    title: "À votre goût",
    body: "Choisissez une langue et une apparence. Vous pourrez en changer à tout moment dans Paramètres.",
    detected: "Langue détectée sur cet appareil.",
    fallback:
      "Novogent ne parle pas encore la langue de cet appareil et s’affiche donc en anglais.",
    continue: "Continuer",
  },
  ready: {
    title: "Préparation",
    body: "Novogent se connecte à Hermes.",
    slow: "Toujours en cours. Le premier démarrage peut prendre une minute ou deux.",
    failedTitle: "Hermes est injoignable",
    failedBody:
      "Le serveur Novogent n’arrive pas à joindre Hermes. Vérifiez qu’Hermes fonctionne, puis réessayez.",
    retry: "Réessayer",
    later: "Passer pour l’instant",
  },
  connect: {
    title: "Connecter un modèle",
    body: "Vos Bots ont besoin d’un modèle pour réfléchir. Vous pourrez en changer à tout moment dans Paramètres.",
    checking: "Vérification qu’Hermes peut l’utiliser…",
    unusable:
      "Le service {{name}} est connecté, mais Hermes ne peut pas encore s’en servir. Essayez autre chose, ou passez cette étape et réglez cela dans Paramètres.",
    unusableUnnamed:
      "Ce service est connecté, mais Hermes ne peut pas encore s’en servir. Essayez autre chose, ou passez cette étape et réglez cela dans Paramètres.",
    unreachable:
      "Hermes est injoignable : impossible de vérifier le modèle. Vérifiez qu’il fonctionne, puis réessayez.",
    localUnsupported:
      "Cette version d’Hermes ne peut pas faire tourner de modèles sur ce serveur. Choisissez une autre solution.",
    localEmpty: "Hermes n’a aucun modèle adapté à ce serveur. Choisissez une autre solution.",
    localStarting: "Lancement du téléchargement…",
  },
  name: {
    title: "Comment voulez-vous appeler votre Bot ?",
    body: "C’est avec ce Bot que vous discuterez en premier. Vous pourrez modifier son nom à tout moment.",
  },
  purpose: {
    title: "À quoi va vous servir Novogent ?",
    body: "Votre choix façonne le menu et la première discussion avec votre Bot. Toutes les fonctions restent disponibles.",
    personal: {
      title: "Assistant personnel",
      body: "Planifier ma journée et garder le fil de mes démarches.",
    },
    study: {
      title: "Études et recherche",
      body: "Organiser mes lectures et suivre ce que j’apprends.",
    },
    freelance: {
      title: "Freelance et projets",
      body: "Gérer mes missions et mes échéances.",
    },
    company: {
      title: "Entreprise et équipe",
      body: "Répartir le travail entre mon équipe et les Bots.",
    },
    custom: {
      title: "Autre chose",
      body: "Expliquer à mon Bot ce que j’ai en tête.",
    },
  },
  done: {
    title: "{{name}} peut commencer",
    body: "Dites à votre Bot par quoi vous aimeriez commencer.",
    meet: "Faire connaissance avec {{name}}",
    needsModel: "Connectez un modèle dans Paramètres pour que votre Bot puisse répondre.",
    start: "Commencer à discuter",
    lookFailed:
      "Impossible de donner au Bot principal son nom et son apparence. Vous pouvez les modifier sur sa page.",
    setupFailed:
      "{{name}} n’a pas pu lancer la conversation. Réessayez, ou passez cette étape pour ouvrir la discussion.",
  },
  arrived: {
    title_one: "Votre Bot est là",
    title_many: "Vos Bots sont là",
    title_other: "Vos Bots sont là",
    withChats: "{{who}}, avec toutes les discussions.",
    ready_one: "{{who}} n’attend plus que votre message.",
    ready_many: "{{who}} n’attendent plus que votre message.",
    ready_other: "{{who}} n’attendent plus que votre message.",
    more_one: "{{count}} autre",
    more_many: "{{count}} d’autres",
    more_other: "{{count}} autres",
    faces: "+{{count}}",
    counts: "{{bots}} · {{chats}}",
    bots_one: "{{count}} Bot",
    bots_many: "{{count}} de Bots",
    bots_other: "{{count}} Bots",
    chats_one: "{{count}} discussion",
    chats_many: "{{count}} de discussions",
    chats_other: "{{count}} discussions",
    chatsCapped: "Plus de 100 discussions",
    openChat: "Commencer à discuter",
    openRoster: "Voir vos Bots",
  },
  waiting: {
    title: "Votre espace de travail est en cours de configuration",
    body: "La personne qui a installé Novogent n’a pas encore terminé. Cette page passera à la suite toute seule dès que ce sera fait.",
    model: "Prochaine étape : un modèle pour que les Bots puissent réfléchir.",
    bot: "Le Bot principal se prépare encore.",
    lookAround: "Jeter un œil quand même",
  },
};
