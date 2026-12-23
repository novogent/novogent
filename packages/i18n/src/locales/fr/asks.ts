import type { Translated } from "../../translation";

export const asks: Translated = {
  approval: {
    command: "{{name}} veut exécuter une commande",
    folder: "{{name}} veut consulter un dossier",
    folderWrite: "{{name}} veut modifier des fichiers dans un dossier",
    site: "{{name}} veut accéder à {{host}}",
    screen: "{{name}} veut utiliser son ordinateur",
    reason: "Raison : {{reason}}",
    once: "Autoriser",
    session: "Autoriser dans cette discussion",
    always: "Toujours autoriser",
    deny: "Refuser",
    denyWithReason: "Refuser et dire pourquoi",
    reasonLabel: "Que doit faire {{name}} à la place ?",
    reasonPlaceholder: "Facultatif",
    sendDeny: "Refuser",
    showMore: "Afficher plus",
    showLess: "Afficher moins",
    more: "Autres choix",
  },
  question: {
    from: "{{name}} vous pose une question",
    several: "Quelques questions",
    step: "Question {{current}} sur {{total}}",
    suggests: "{{name}} suggère",
    write: "Écrire une autre réponse",
    typeAnswer: "Votre réponse",
    send: "Envoyer",
    skip: "Passer",
  },
  secret: {
    title: "{{name}} a besoin d’une clé",
    field: "Clé",
    note: "Conservée dans les paramètres du Bot {{name}}, jamais dans cette discussion.",
    save: "Enregistrer",
    waitsForManager:
      "Seule une personne qui gère {{name}} peut lui confier une clé ou des identifiants à conserver. Demandez-lui de les ajouter, ou choisissez « Pas maintenant » pour continuer sans.",
  },
  request: {
    title: "{{name}} demande une clé ou un mot de passe",
    note: "Votre saisie va directement là où elle sera conservée. {{name}} ne la voit jamais et elle n’apparaît pas dans cette discussion.",
    goesTo: "Destination : {{hosts}}",
    says: "{{name}} précise : {{reason}}",
    for: {
      abilities: {
        savePluginKey: "Enregistre une clé dont a besoin le plugin d’un Bot",
        setUpTool: "Configure le service qu’utilise un outil du Bot",
      },
      accounts: {
        addKey: "Ajoute une clé à un service de modèles",
        probeServer: "Vérifie un serveur de modèles à son adresse",
        saveServer: "Enregistre un serveur de modèles pour tous les Bots",
      },
      backups: {
        restore:
          "Remplace tout le contenu de cette installation de Novogent par une sauvegarde, puis la redémarre",
        setS3: "Configure le stockage où les sauvegardes sont envoyées",
      },
      computer: {
        answerSetup: "Donne le mot de passe du serveur à la configuration de l’ordinateur",
      },
      connections: {
        addByAddress: "Ajoute un connecteur à un Bot à partir de son adresse",
      },
      memory: {
        addLinkedSpace: "Associe la mémoire d’un autre ordinateur",
        connect: "Connecte la mémoire à un service",
      },
      messaging: {
        savePlatform: "Configure une appli de messagerie pour un Bot",
        telegramLink: "Associe un bot Telegram à un Bot",
      },
      passwords: {
        add: "Enregistre des identifiants ou une carte bancaire dans le coffre-fort d’un Bot",
        addKey: "Enregistre une clé que les commandes d’un Bot peuvent lire",
        replaceKey: "Remplace une clé que détient un Bot",
        unlock: "Déverrouille un gestionnaire de mots de passe",
      },
      remoteAccess: {
        change: "Modifie l’accès à distance à Novogent",
      },
      routines: {
        saveHook: "Configure le webhook d’une routine et son secret",
      },
      voice: {
        choose: "Définit le service vocal de tous les Bots",
      },
    },
    refused: "Refusé. {{name}} vous dira pourquoi.",
    saved: "Enregistré",
    savedLine: "{{name}} sait que c’est en place, sans voir le contenu.",
    answered: "Déjà fourni",
    answeredLine: "{{name}} a reçu ce qu’il fallait.",
    forbidden: "Seul un propriétaire peut fournir cette information",
    forbiddenLine:
      "Elle modifie un paramètre de toute l’installation. Demandez à un propriétaire d’ouvrir cette discussion.",
    failed: "L’envoi a échoué. Réessayez.",
  },
  scan: {
    title: "{{name}} vous demande de scanner un code",
    for: {
      messaging: {
        telegramStart: "Crée un bot Telegram propre à {{bot}}",
        whatsAppStart: "Associe WhatsApp à {{bot}}",
      },
    },
    show: "Afficher le code",
    note: "Le code ne s’affiche que sur votre écran. {{name}} ne le voit jamais.",
    forbidden: "Seul un propriétaire peut scanner ce code",
    forbiddenLine:
      "Il associe une appli de messagerie à un Bot. Demandez à un propriétaire d’ouvrir cette discussion.",
    ownerAtIt: "Un propriétaire est en train de le scanner.",
    failed: "Impossible de commencer. Réessayez.",
  },
  sudo: {
    title: "{{name}} a besoin du mot de passe de l’ordinateur",
    field: "Mot de passe",
    note: "Il sert uniquement à cette commande et n’apparaît jamais dans la discussion.",
  },
  unlock: {
    title: "{{name}} a besoin d’un mot de passe : {{what}}",
    field: "Mot de passe",
    note: "Déverrouille l’accès pour cette fois. Jamais conservé dans la discussion.",
  },
  code: {
    title: "Saisissez le code pour {{site}}",
    titlePlain: "Saisissez le code",
    field: "Code",
    hint: "Il vient de votre appli d’authentification, d’un SMS ou d’un e-mail.",
    note: "Il va directement au site, jamais dans cette discussion.",
    enter: "Valider",
  },
  login: {
    title: "Enregistrer des identifiants pour {{site}}",
    identifier: "Adresse e-mail ou nom d’utilisateur",
    password: "Mot de passe",
    note: "Conservés dans le coffre-fort du Bot {{name}}, jamais dans cette discussion.",
    save: "Enregistrer",
  },
  notNow: "Pas maintenant",
  sending: "Envoi…",
  failed: "Votre réponse n’est pas parvenue à {{name}}. Réessayez.",
  receipt: {
    once: "Autorisé",
    session: "Autorisé dans cette discussion",
    always: "Toujours autorisé",
    deny: "Refusé",
    answered: "Répondu",
    missed: "Question restée sans réponse",
    instead: "Vous avez préféré écrire",
    declined: "Vous avez choisi de passer",
    value: "Envoyé",
    expired: "Demande expirée",
  },
  done: {
    undo: "Annuler",
    sent: "Votre réponse est envoyée.",
    sentWith: "Votre réponse est envoyée : {{answer}}",
    back: "Réponse retirée",
    ran: "L’action a déjà été exécutée, il est trop tard pour revenir dessus.",
    askAgain: "{{name}} le saura et vous redemandera.",
    mayRun: "{{name}} saura que c’est autorisé.",
    forgot: "{{name}} vous redemandera la prochaine fois.",
    failed: "Impossible de retirer la réponse. Réessayez.",
    gone: "Cette réponse ne peut plus être retirée.",
  },
  stopAsking: {
    action: "Ne plus demander dans cette discussion",
    done: "{{name}} ne demandera plus avant d’agir dans cette discussion.",
    chip: "Agit sans demander",
    everywhereBody:
      "{{name}} ne demande jamais avant d’agir : ce paramètre vaut pour le Bot entier, pas seulement pour cette discussion.",
    resume: "Redemander avant d’agir",
    failed: "Rien n’a changé. Réessayez.",
  },
};
