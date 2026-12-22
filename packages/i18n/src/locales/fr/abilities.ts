import type { Translated } from "../../translation";

export const abilities: Translated = {
  title: "Ce que sait faire {{name}}",
  subtitle:
    "Les compétences apprises ou reçues par {{name}}, et les outils à sa disposition. Désactivez ce qui ne doit pas servir.",
  tile: "Capacités",
  tileOn_one: "{{count}} activée",
  tileOn_many: "{{count}} activées",
  tileOn_other: "{{count}} activées",
  tileNone: "Aucune pour le moment",
  on_one: "{{count}} en service",
  on_many: "{{count}} en service",
  on_other: "{{count}} en service",
  skills: {
    title: "Compétences",
    find: "Rechercher une compétence",
    noMatch: "Aucun résultat pour « {{query}} ».",
    empty:
      "{{name}} n’a pas encore de compétences. Ce Bot en note au fur et à mesure qu’il apprend comment vous aimez que les choses soient faites.",
    loadFailed: "Impossible de charger les compétences pour le moment.",
    changeFailed: "Impossible de modifier la compétence {{title}}. Réessayez.",
    sections: {
      learned: "Apprises ici",
      company: "Compétences partagées",
      installed: "Installées",
      builtIn: "Fournies avec Hermes",
    },
    origins: {
      learned: "{{name}} l’a apprise de sa propre initiative",
      taught: "Une personne l’a apprise à {{name}}",
      made: "Ajoutée pour {{name}}",
      installed: "Installée depuis l’extérieur",
      company: "Vient des compétences partagées",
      builtIn: "Fournie avec Hermes",
    },
  },
  changes: {
    title: "Dernières modifications",
    footer: "Annuler remet la compétence dans l’état où elle était avant la modification.",
    created: {
      bot: "{{name}} l’a notée",
      review: "{{name}} l’a notée en relisant son travail",
      person: "Ajoutée par une personne",
    },
    changed: {
      bot: "{{name}} l’a modifiée",
      review: "{{name}} l’a modifiée en relisant son travail",
      person: "Modifiée par une personne",
    },
    removed: {
      bot: "{{name}} l’a supprimée",
      review: "{{name}} l’a mise de côté en relisant son travail",
      person: "Supprimée par une personne",
    },
    restored: {
      bot: "Remise dans son état précédent",
      review: "Remise dans son état précédent",
      person: "Rétablie par une personne",
    },
    undo: "Annuler",
    undoLabel: "Annuler la modification : {{title}}",
    undone: "La compétence {{title}} a retrouvé son état précédent.",
    undoFailed: "Impossible d’annuler la modification de la compétence {{title}}. Réessayez.",
    loadFailed: "Impossible de charger les dernières modifications pour le moment.",
  },
  hub: {
    open: "Trouver d’autres compétences",
    title: "Trouver des compétences",
    subtitle:
      "Des compétences écrites par d’autres et vérifiées par Hermes avant d’être données à {{name}}.",
    search: "Rechercher une compétence",
    hint: "Cherchez ce que vous voulez faire faire, par exemple « factures » ou « réseaux sociaux ».",
    searching: "Recherche…",
    searchFailed: "Recherche impossible pour le moment. Réessayez.",
    noMatch: "Aucun résultat pour « {{query}} ».",
    installed: "Déjà installée",
    back: "Résultats",
    scanning: "Hermes vérifie sa sécurité…",
    scanFailed: "Vérification impossible pour le moment. Réessayez plus tard.",
    install: "Installer",
    installing: "Installation…",
    installedFor: "Compétence installée. {{name}} pourra s’en servir dès son prochain message.",
    installFailed: "Impossible de l’installer. Réessayez.",
    blocked: "Hermes y a trouvé quelque chose de dangereux : elle ne peut pas être installée.",
    ownerOnly:
      "Seule la personne qui a installé Novogent peut installer des compétences, car elles ajoutent des fichiers écrits par d’autres.",
    trust: {
      builtin: "Fournie avec Hermes",
      trusted: "D’une source fiable",
      community: "Écrite par la communauté",
    },
    policy: {
      allow: "Aucun risque trouvé.",
      ask: "Un point à regarder, mais l’installation est possible.",
      block: "Un danger a été trouvé. L’installation est impossible.",
    },
    severity: {
      critical: "Critique",
      high: "Élevé",
      medium: "Moyen",
      low: "Faible",
    },
  },
  plugins: {
    title: "Plugins",
    loadFailed: "Impossible de charger les plugins pour le moment.",
    empty:
      "Aucun plugin pour le moment. Ceux du catalogue d’Hermes donnent de nouveaux outils à {{name}}.",
    open: "Trouver des plugins",
    ownerOnly:
      "Seule la personne qui a installé Novogent peut activer ou désactiver des plugins, car ils exécutent leur propre code sur le serveur.",
    changeFailed: "Impossible de modifier le plugin {{plugin}}. Réessayez.",
    removed: "Retiré du catalogue d’Hermes depuis son installation",
    fromGit: "Installé depuis sa propre adresse, hors du catalogue",
    store: {
      title: "Trouver des plugins",
      subtitle:
        "Les plugins du catalogue d’Hermes. Chacun exécute son propre code sur le serveur, avec les mêmes accès que ceux du Bot {{name}}.",
      search: "Rechercher un plugin",
      hint: "Cherchez ce que vous voulez faire faire, par exemple « calendrier » ou « factures ».",
      searching: "Recherche…",
      searchFailed: "Recherche impossible pour le moment. Réessayez.",
      noMatch: "Aucun résultat pour « {{query}} ».",
      installed: "Déjà installé",
      back: "Résultats",
      by: "Par {{maintainer}}",
      version: "Version {{version}}",
      adds: "Ce qu’il ajoute",
      tools_one: "{{count}} outil : {{tools}}",
      tools_many: "{{count}} d’outils : {{tools}}",
      tools_other: "{{count}} outils : {{tools}}",
      hooks_one: "Intervient à {{count}} étape quand {{name}} travaille",
      hooks_many: "Intervient à {{count}} d’étapes quand {{name}} travaille",
      hooks_other: "Intervient à {{count}} étapes quand {{name}} travaille",
      keys: "Nécessite sa propre clé ({{keys}}), que Novogent ne peut pas encore ajouter.",
      knownIssues_one: "Hermes lui connaît {{count}} problème.",
      knownIssues_many: "Hermes lui connaît {{count}} de problèmes.",
      knownIssues_other: "Hermes lui connaît {{count}} problèmes.",
      docs: "Lire ce qu’il fait",
      consent:
        "L’installation télécharge son code, ajoute à Hermes les paquets nécessaires et l’active pour {{name}}. Hermes le vérifie d’abord et refuse un plugin à risque.",
      install: "Installer",
      installing: "Installation… Cela peut prendre quelques minutes.",
      installedFor: "Plugin installé. {{name}} pourra s’en servir dès son prochain message.",
      installFailed:
        "Impossible de l’installer. Hermes l’a peut-être refusé après vérification, ou le téléchargement a échoué.",
      tooNew: "Il demande une version d’Hermes plus récente que celle de ce serveur.",
      ownerOnly:
        "Seule la personne qui a installé Novogent peut installer des plugins, car ils exécutent du code écrit par d’autres.",
      tier: {
        official: "Créé par Hermes",
        verified: "Vérifié par Hermes",
        community: "Écrit par la communauté",
      },
    },
  },
  use: {
    title: "Quand {{name}} s’en sert",
    off: "Désactivée",
    needed: "Au besoin",
    always: "Toujours",
    offNote: "{{name}} ne la voit pas.",
    neededNote: "{{name}} sait quand s’en servir et lit le reste quand le travail le demande.",
    alwaysNote:
      "{{name}} l’a entièrement en tête dans chaque conversation. À réserver à ce qui vaut pour tout son travail : un texte long augmente le coût de chaque réponse.",
  },
  form: {
    new: "Écrire une compétence",
    edit: "Modifier : {{title}}",
    forOne: "{{name}} s’en servira dès son prochain message.",
    forAll: "Tous les Bots qui utilisent cette compétence lisent ce que vous écrivez ici.",
    name: "Nom",
    nameHint: "Quelques mots sur le travail concerné.",
    namePlaceholder: "Devis",
    savedAs: "Enregistrée sous {{value}}",
    taken: "Il existe déjà une compétence nommée {{title}}. Choisissez un autre nom.",
    when: "Quand s’en servir",
    whenHint:
      "{{name}} ne lit que cette ligne tant que le reste n’est pas nécessaire : nommez donc le travail concerné.",
    whenPlaceholder: "Pour chaque devis demandé par un client.",
    whenLong:
      "{{used}} caractères, pour {{max}} au maximum. Déplacez le reste dans les étapes ci-dessous.",
    how: "Ce qu’il faut faire",
    howHint:
      "Écrivez comme si vous l’expliquiez à une personne qui vient d’arriver : les étapes, les règles et un exemple.",
    howPlaceholder: "1. Pars de la grille tarifaire dans Fichiers…",
    add: "Ajouter",
    save: "Enregistrer",
    discard: "Abandonner",
    added: "{{name}} pourra se servir de la compétence {{title}} dès son prochain message.",
    addedForAll:
      "Tous les Bots pourront se servir de la compétence {{title}} dès leur prochain message.",
    saved: "Compétence enregistrée : {{title}}.",
    overtaken:
      "Quelqu’un a modifié ce texte après son ouverture. Enregistrez à nouveau pour le remplacer par le vôtre, ou abandonnez le vôtre pour voir l’autre.",
    refused: "Hermes ne l’a pas acceptée : {{reason}}",
    failed: "Impossible de l’enregistrer. Réessayez.",
  },
  readers: {
    pending: "En attente de l’application du changement sur cet ordinateur",
    localOnly: "Disponible uniquement sur l’ordinateur d’origine",
    title: "Autres Bots qui l’utilisent",
    loadFailed: "Impossible de savoir quels Bots l’utilisent pour le moment.",
    uses: "{{name}} utilise la compétence {{title}}",
    other: "A la sienne sous ce nom",
    taken:
      "Ce Bot a déjà sa propre compétence nommée {{title}} : celle-ci ne peut pas être activée pour lui.",
    newBots: "Bots ajoutés plus tard",
    own: "Activez-la pour un autre Bot pour la partager. Tous les Bots qui l’utilisent voient le même texte et ses modifications.",
    shared:
      "C’est un seul et même texte : une modification vaut pour tous les Bots qui l’utilisent.",
    sharedByOwner:
      "C’est un seul et même texte pour tous les Bots qui l’utilisent : seul un propriétaire de cet espace de travail peut le modifier. Vous pouvez quand même l’activer ou la désactiver pour vos Bots.",
    ownerOnly:
      "Seule la personne qui a installé Novogent peut l’activer pour d’autres Bots, car elle a été écrite par d’autres.",
  },
  skill: {
    content: "Son contenu",
    files: "Ses fichiers",
    filesNote:
      "Ils suivent la compétence quand un autre Bot l’utilise, et un Bot peut exécuter les scripts. Ouvrez-en un pour le lire.",
    fileFailed:
      "Impossible d’afficher ce fichier pour le moment. Il a peut-être changé : rouvrez cette page.",
    edit: "Modifier",
    remove: "Retirer à {{name}}",
    removeForAll: "Retirer à tous les Bots",
    removeForAllNote: "Pour qu’un seul Bot cesse de l’utiliser, désactivez-la plutôt pour ce Bot.",
    removed: "{{name}} n’a plus la compétence {{title}}.",
    removedForAll: "Plus aucun Bot n’a la compétence {{title}}.",
    removeFailed: "Impossible de retirer la compétence {{title}}. Réessayez.",
    loadFailed: "Impossible de l’ouvrir pour le moment.",
    gone: "Cette compétence n’existe plus.",
    used_one: "Utilisée {{count}} fois",
    used_many: "Utilisée {{count}} de fois",
    used_other: "Utilisée {{count}} fois",
    neverUsed: "Pas encore utilisée",
    locked: "{{name}} la garde telle quelle et ne la modifie pas.",
    technical: "Nom technique : {{value}}",
    category: "Catégorie : {{value}}",
    version: "Version {{value}}",
    author: "Par {{value}}",
    license: "Licence : {{value}}",
  },
  tools: {
    title: "Outils",
    loadFailed: "Impossible de charger les outils pour le moment.",
    empty: "Aucun outil à afficher.",
    needsSetup: "Un service doit d’abord être configuré",
    setUp: "Configurer",
    setUpInModels: "Configurer dans Modèles",
    ownerOnly:
      "Seule la personne qui a installé Novogent peut l’activer, car cela installe un programme sur le serveur.",
    settingUp: "{{name}} prépare l’outil {{tool}}. Cela peut prendre quelques minutes.",
    changeFailed: "Impossible de modifier l’outil {{tool}}. Réessayez.",
    detail: "{{tool}} : {{toolset}} ({{tools}})",
    groups: {
      work: "Travail",
      media: "Image et son",
      thinking: "Réflexion et planification",
      company: "Espace de travail",
      outside: "Services extérieurs",
    },
  },
  setup: {
    title: "Configurer : {{tool}}",
    description: "Choisissez le service qu’utilisera {{name}} et ajoutez ce qu’il faut.",
    service: "Service",
    loadFailed: "Impossible de charger les services pour le moment.",
    none: "Aucun service à choisir pour cet outil.",
    onlyElsewhere:
      "Tous les services possibles demandent une connexion que Novogent ne peut pas faire ici : {{services}}.",
    elsewhere:
      "Aussi possible, avec une connexion que Novogent ne peut pas faire ici : {{services}}.",
    state: {
      ready: "Prêt à l’emploi.",
      values: "Il lui faut ses clés.",
      install: "S’installe sur le serveur une fois enregistré. Cela peut prendre quelques minutes.",
    },
    savedPlaceholder: "Enregistré",
    savedNote: "Déjà enregistré. Saisissez une nouvelle valeur pour remplacer l’ancienne.",
    whereToGet: "Où l’obtenir",
    privacy:
      "Les clés vont directement dans les paramètres du Bot {{name}} sur le serveur et ne sont plus jamais affichées.",
    turnOn: "Activer l’outil {{tool}} pour {{name}}",
    save: "Enregistrer",
    saving: "Enregistrement…",
    ownerOnly:
      "Seule la personne qui a installé Novogent peut connecter un service, car l’utilisation de ses clés peut être payante.",
    refused: "Hermes n’a pas accepté l’une des valeurs. Vérifiez-la, puis réessayez.",
    failed: "Impossible de le configurer. Réessayez.",
    stillNeeds: "Il manque encore des clés à {{service}}.",
    ready: "{{name}} peut utiliser l’outil {{tool}}.",
  },
  families: {
    web: {
      name: "Web",
      description: "Cherche sur le web et lit des pages",
    },
    browser: {
      name: "Navigateur",
      description: "Ouvre des sites et y navigue",
    },
    terminal: {
      name: "Commandes",
      description: "Exécute des commandes sur le serveur",
    },
    file: {
      name: "Fichiers",
      description: "Lit et écrit des fichiers",
    },
    code_execution: {
      name: "Code",
      description: "Exécute le code qu’il écrit",
    },
    computer_use: {
      name: "Ordinateur",
      description: "Utilise l’écran, la souris et le clavier du serveur",
    },
    vision: {
      name: "Lecture d’images",
      description: "Regarde des images et des captures d’écran",
    },
    video: {
      name: "Lecture de vidéos",
      description: "Regarde des vidéos et dit ce qu’elles montrent",
    },
    image_gen: {
      name: "Création d’images",
      description: "Dessine des images à partir d’une description",
    },
    video_gen: {
      name: "Création de vidéos",
      description: "Crée de courtes vidéos",
    },
    tts: {
      name: "Voix",
      description: "Lit ses réponses à voix haute",
    },
    stt: {
      name: "Écoute",
      description: "Comprend les messages vocaux",
    },
    skills: {
      name: "Compétences",
      description: "Utilise ses compétences et en note de nouvelles",
    },
    todo: {
      name: "Plans",
      description: "Suit un plan étape par étape pour les longs travaux",
    },
    memory: {
      name: "Mémoire",
      description: "Se souvient d’une discussion à l’autre",
    },
    session_search: {
      name: "Anciennes discussions",
      description: "Recherche dans les conversations passées",
    },
    context_engine: {
      name: "Longues conversations",
      description: "Aide à garder le fil des longues conversations",
    },
    clarify: {
      name: "Questions",
      description: "Vous interroge quand quelque chose n’est pas clair",
    },
    delegation: {
      name: "Assistants",
      description: "Confie des parties du travail à des assistants",
    },
    kanban: {
      name: "Tableau",
      description: "Prend des tâches sur le tableau et les met à jour",
    },
    cronjob: {
      name: "Routines",
      description: "Crée et exécute des routines",
    },
    connections: {
      name: "Connecteurs",
      description: "Utilise les services et les comptes que vous connectez",
    },
    x_search: {
      name: "Recherche sur X",
      description: "Cherche des posts sur X",
    },
    discord: {
      name: "Discord",
      description: "Lit des salons Discord et y participe",
    },
    discord_admin: {
      name: "Gestion de Discord",
      description: "Gère un serveur Discord",
    },
    a2a: {
      name: "Autres agents",
      description: "Discute avec des agents IA extérieurs à cet espace de travail",
    },
    spotify: {
      name: "Spotify",
      description: "Trouve et joue de la musique sur Spotify",
    },
  },
};
