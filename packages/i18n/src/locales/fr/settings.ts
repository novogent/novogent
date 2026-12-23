import type { Translated } from "../../translation";

export const settings: Translated = {
  title: "Paramètres",
  loadError:
    "Le serveur est injoignable pour le moment. Vérifiez qu’il fonctionne, puis réessayez.",
  hermesOffline:
    "Hermes est injoignable pour le moment. Vérifiez qu’il fonctionne, puis réessayez.",
  repair: {
    intro:
      "La réparation retrouve Hermes, met à jour son service de passerelle et vérifie la connexion. Les données de votre espace de travail ne changent pas.",
    start: "Réparer la connexion",
    running: "Réparation…",
    reason: "Réponse d’Hermes",
    done: "Réparation terminée. Novogent communique de nouveau avec Hermes.",
    restarting: "Réparation terminée. Novogent redémarre pour en tenir compte…",
    notDone: "Hermes reste injoignable. Les dernières étapes ci-dessus expliquent pourquoi.",
    failed: "La réparation s’est arrêtée avant la fin. Relancez-la.",
    notInstalled: "Ce serveur ne vient pas d’une installation que Novogent peut réparer.",
  },
  readOnly: "Seule la personne qui a installé Novogent peut modifier ces paramètres.",
  mainBot: {
    fallback: "Votre Bot principal",
  },
  sections: {
    label: "Sections des paramètres",
    setup: "Configuration",
    account: "Compte",
    company: "Espace",
    models: "Modèles",
    notifications: "Notifications",
    security: "Sécurité",
    remoteAccess: "Accès à distance",
    backups: "Sauvegardes",
    memory: "Mémoire",
    server: "Serveur",
    about: "À propos",
  },
  frame: {
    person: "{{name}}, {{title}}",
    line: "{{company}} · {{person}}",
  },
  index: {
    titleEmail: "{{title}} · {{email}}",
    companyAndBots: "Espace de travail et Bots",
    access: "Accès et sécurité",
    services_one: "{{count}} service",
    services_many: "{{count}} de services",
    services_other: "{{count}} services",
    quiet: "Calme de {{start}} à {{end}}",
    devices_one: "{{count}} appareil",
    devices_many: "{{count}} d’appareils",
    devices_other: "{{count}} appareils",
    version: "Version {{version}}",
    serverHealthy: "Tout fonctionne",
    serverDegraded: "À vérifier",
    serverUnreachable: "Hermes est injoignable",
  },
  account: {
    title: "Compte",
    intro: "Les personnes de cet espace de travail voient votre nom et votre photo.",
  },
  company: {
    title: "Espace de travail",
    intro:
      "Tout le monde dans cet espace de travail voit le même nom, la même couleur et le même logo.",
    name: "Nom",
    nameHint:
      "Affiché à côté de l’icône de l’espace de travail, dans les menus et sur la page Espace de travail.",
    nameFailed: "Nom non enregistré. Réessayez.",
    saveName: "Enregistrer le nom",
    timeZone: "Fuseau horaire",
    timeZoneNote:
      "Les nouvelles routines et les rapports de la semaine suivent cette heure. Les routines existantes gardent la leur.",
    timeZoneFailed: "Fuseau horaire non enregistré. Réessayez.",
    contents: "Dans cet espace de travail",
    teams: "Équipes",
    budget: "Budget",
    monthlyLimit: "Plafond mensuel",
    noLimit: "Aucun",
    spent: "Dépenses ce mois-ci",
    spentShare: "{{spent}} · {{share}} %",
  },
  rows: {
    models: "Modèles",
    modelsNone: "Aucun pour le moment",
    bots: "Bots",
    people: "Personnes",
    transfer: "Déplacer ou transmettre",
    server: "Serveur",
    remoteAccess: "Accès à distance",
    backups: "Sauvegardes",
    backupsOn: "Activées",
    backupsOff: "Désactivées",
    security: "Connexion et sécurité",
    changes: "Historique des modifications",
    about: "À propos",
  },
  chat: {
    title: "Discussion",
    steps: "Afficher les étapes pendant qu’un Bot travaille",
    stepsNote:
      "Si l’option est désactivée, seule la dernière étape s’affiche. Appuyez dessus pour les voir toutes.",
    lookout: "Notes en marge pendant qu’un Bot travaille",
    lookoutNote:
      "Quand un Bot termine un long travail pour vous, une brève relecture de la discussion peut vous signaler une chose qu’il serait dommage de manquer. Elle utilise le modèle du Bot.",
  },
  appearance: {
    title: "Apparence",
    theme: "Thème",
    system: "Système",
    light: "Clair",
    dark: "Sombre",
    sample: "A",
    textSize: "Taille du texte",
    small: "Petit texte",
    default: "Taille de texte par défaut",
    large: "Grand texte",
    larger: "Très grand texte",
    largest: "Texte le plus grand",
    note: "Lié à votre compte : tous les appareils où vous vous connectez ont la même apparence.",
    companyColour: "Couleur de l’espace de travail",
    companyColourNote:
      "L’icône en haut du menu prend cette couleur pour tout le monde. Choisissez-en une qui vous aide à distinguer vos espaces de travail.",
    companyColourFailed: "La couleur n’a pas changé. Réessayez.",
    companyLogo: "Logo de l’espace de travail",
    companyLogoNote:
      "Tout le monde voit ce logo à gauche sur un grand écran, dans l’onglet du navigateur et dans la liste des espaces de travail de l’appli de bureau.",
    companyLogoFailed: "Le logo n’a pas changé. Réessayez.",
  },
  picture: {
    choose: "Choisir une image",
    change: "Changer",
    remove: "Retirer",
    unreadable:
      "Novogent ne parvient pas à lire ce fichier comme une image. Choisissez un PNG, JPEG, WebP ou SVG.",
  },
  profile: {
    title: "Profil",
    picture: "Votre photo",
    pictureNote: "Tout le monde dans cet espace de travail la voit à côté de votre nom.",
    pictureFailed: "La photo n’a pas changé. Réessayez.",
    name: "Nom",
    nameHint: "Le nom que voient les personnes de cet espace de travail.",
    nameEmpty: "Saisissez un nom.",
    nameFailed: "Le nom n’a pas changé. Réessayez.",
    save: "Enregistrer",
    email: "Adresse e-mail",
  },
  language: {
    title: "Langue",
    beta: "{{name}} (bêta)",
  },
  timeZone: {
    title: "Fuseau horaire",
    note: "Les heures s’affichent et se règlent dans ce fuseau.",
    device: "Automatique ({{zone}})",
    server: "Heure du serveur",
    company: "Heure de l’espace de travail",
  },
  signOut: "Se déconnecter",
  signingOut: "Déconnexion…",
  signOutFailed: "Impossible de se déconnecter. Vérifiez votre connexion, puis réessayez.",
  backups: {
    title: "Sauvegardes",
    intro:
      "Aux heures que vous choisissez, Novogent sauvegarde les données, les comptes, le dossier de travail et la mémoire de l’espace de travail, ainsi que les Bots, les conversations et les routines de chaque ordinateur connecté.",
    unavailable:
      "Ce serveur fonctionne sans dossier d’installation et ne fait donc pas de sauvegardes. Sauvegardez le dossier de données là où il est hébergé.",
    unavailableRestore:
      "Pour revenir à un état antérieur, arrêtez le conteneur, restaurez son volume de données à partir de la sauvegarde que garde sa plateforme (Docker, Coolify), puis redémarrez-le.",
    off: {
      title: "Sauvegarder régulièrement l’espace de travail",
      body: "Chaque sauvegarde est chiffrée avec une clé de récupération que personne d’autre n’a. Sans elle, personne ne peut ouvrir une sauvegarde, pas même Novogent.",
      start: "Activer les sauvegardes",
    },
    key: {
      title: "Votre clé de récupération",
      body: "Gardez-la dans un gestionnaire de mots de passe, ou imprimez-la et rangez-la en lieu sûr. Elle ouvre toutes les sauvegardes faites à partir de maintenant. Novogent ne la conserve pas et ne pourra plus l’afficher.",
      replacing:
        "Les sauvegardes déjà faites ne s’ouvrent qu’avec l’ancienne clé. Gardez-la tant qu’elles existent.",
      copy: "Copier",
      copied: "Copié",
      save: "Enregistrer dans un fichier",
      fileName: "novogent-cle-de-recuperation.txt",
      fileText:
        "# Clé de récupération Novogent\n# Elle ouvre les sauvegardes faites avec elle : novogent restore --key-file <ce fichier>, ou age -d -i <ce fichier>.\n{{key}}\n",
      saved: "J’ai enregistré la clé de récupération",
      turnOn: "Activer les sauvegardes",
      useNew: "Utiliser la nouvelle clé",
      failed: "Impossible de créer une clé. Réessayez.",
    },
    status: {
      title: "État",
      last: "Dernière sauvegarde",
      never: "Aucune pour le moment",
      next: "Prochaine sauvegarde",
      soon: "Dans quelques minutes",
      running: "Sauvegarde en cours",
      now: "Sauvegarder maintenant",
      failed: "La dernière sauvegarde a échoué",
    },
    steps: {
      hermes: "Sauvegarde des Bots",
      database: "Sauvegarde des données de Novogent",
      memory: "Sauvegarde de la mémoire",
      archive: "Chiffrement de la sauvegarde",
      folder: "Copie dans le dossier",
      s3: "Envoi vers le stockage",
    },
    problems: {
      off: "Les sauvegardes n’ont pas encore de clé de récupération.",
      notInstalled: "Ce serveur ne fait pas de sauvegardes.",
      busy: "Une autre sauvegarde ou restauration est en cours. Réessayez quand elle sera terminée.",
      hermes: "Hermes n’a pas pu se sauvegarder. Vérifiez qu’il fonctionne, puis réessayez.",
      database: "Impossible de lire les données de Novogent.",
      archive:
        "Impossible d’écrire la sauvegarde. Vérifiez l’espace disque disponible sur le serveur.",
    },
    missingMachines:
      "Il manque à la dernière sauvegarde les données d’un ou plusieurs ordinateurs associés. Reconnectez-les et refaites une sauvegarde avant de restaurer l’espace de travail.",
    missingMemory:
      "La base de données de la mémoire manque à la dernière sauvegarde, car son service ne fonctionnait pas. Voyez son état dans Paramètres > Mémoire.",
    missingHermesFiles:
      "Hermes a laissé quelques fichiers hors de la dernière sauvegarde ; tout le reste y est.",
    folderFailed: "La dernière sauvegarde n’a pas pu être copiée dans le dossier.",
    s3Failed: "La dernière sauvegarde n’a pas pu être envoyée vers le stockage.",
    kept: {
      title: "Sur le serveur",
      footer_one:
        "Sur le serveur : {{location}}. Chaque emplacement garde {{count}} sauvegarde, la plus récente.",
      footer_many:
        "Sur le serveur : {{location}}. Chaque emplacement garde les {{count}} de sauvegardes les plus récentes.",
      footer_other:
        "Sur le serveur : {{location}}. Chaque emplacement garde les {{count}} sauvegardes les plus récentes.",
      incomplete: "Sauvegarde incomplète",
      memory: "avec la mémoire",
      beforeRestore: "faite avant une restauration",
      download: "Télécharger la sauvegarde : {{date}}",
      none: "La première sauvegarde apparaîtra ici dès qu’elle sera terminée.",
    },
    schedule: {
      title: "Quand",
      shortcuts: "Raccourcis",
      nightly: "Chaque nuit à 04:00",
      sixHours: "Toutes les 6 heures",
      hourly: "Toutes les heures",
      weekly: "Le dimanche à 04:00",
      label: "Expression cron",
      hint: "Minute, heure, jour du mois, mois et jour de la semaine, à l’heure du serveur ({{zone}}).",
      next: "À venir : {{runs}}.",
      invalid:
        "Cette planification ne peut pas s’exécuter. Saisissez cinq champs, par exemple 0 4 * * * pour chaque nuit à 04:00.",
      save: "Enregistrer",
      footer:
        "Une sauvegarde manquée pendant l’arrêt du serveur se fait dès qu’il redémarre. « Sauvegarder maintenant » en lance une à tout moment.",
    },
    keep: {
      title: "Conservation",
      label: "Sauvegardes gardées à chaque emplacement",
      roomLabel: "Espace maximal par emplacement, en Go",
      roomHint:
        "Laissez vide pour ne pas fixer de limite. Les plus anciennes sont supprimées en premier, et la plus récente est toujours gardée, même si elle dépasse la limite.",
      roomInvalid: "Saisissez un nombre entier de Go, ou laissez vide.",
      hint: "La plus ancienne est supprimée quand une nouvelle est faite.",
      invalid: "Saisissez un nombre entier de 1 à {{max}}.",
      save: "Enregistrer",
    },
    folder: {
      title: "Copier dans un dossier",
      footer:
        "Un dossier sur l’ordinateur du serveur, par exemple sur un autre disque ou dans une appli de synchronisation. Chaque sauvegarde y est aussi copiée.",
      label: "Dossier",
      hint: "Le chemin complet d’un dossier existant, par exemple /mnt/backup/novogent",
      none: "Aucun",
      save: "Enregistrer",
      remove: "Arrêter la copie",
      unwritable:
        "Novogent ne peut pas écrire dans ce dossier. Vérifiez qu’il existe et que le serveur a le droit d’y écrire.",
    },
    s3: {
      title: "Copier vers un stockage S3",
      footer:
        "Amazon S3, Cloudflare R2, Backblaze B2 ou tout stockage doté de l’API S3. Chaque sauvegarde y est aussi envoyée, chiffrée.",
      endpoint: "Point de terminaison",
      endpointHint:
        "Par exemple https://<account>.r2.cloudflarestorage.com ou https://s3.eu-central-1.amazonaws.com",
      region: "Région",
      regionHint: "auto pour Cloudflare R2",
      bucket: "Bucket",
      prefix: "Dossier dans le bucket",
      prefixHint: "Facultatif, se termine par /, par exemple novogent/",
      accessKeyId: "ID de la clé d’accès S3",
      secretAccessKey: "Clé d’accès S3 secrète",
      secretKept: "Laissez vide pour garder celle déjà enregistrée",
      save: "Vérifier et enregistrer",
      remove: "Arrêter l’envoi",
      refused:
        "Le stockage a refusé les clés ({{code}}). Vérifiez le bucket et les autorisations de la clé.",
      unreachable: "Le stockage est injoignable. Vérifiez le point de terminaison.",
      needsSecret: "Saisissez la clé d’accès S3 secrète.",
    },
    recovery: {
      title: "Clé de récupération",
      newKey: "Créer une nouvelle clé de récupération",
      newKeyHint: "Si quelqu’un d’autre a pu voir la clé actuelle",
    },
    turnOff: "Désactiver les sauvegardes",
    restore: {
      title: "Restauration",
      footer:
        "Novogent sauvegarde d’abord ce serveur pour que vous puissiez annuler la restauration. Celle-ci remplace les données de l’espace de travail et déconnecte tout le monde. Un Bot retiré à quelqu’un après la sauvegarde ne lui est pas rendu. Sur un nouvel ordinateur, seuls les propriétaires gardent leurs Bots au début. Pour rendre les siens à chacun en une fois, ouvrez Organigramme et choisissez Annuler sous « Dernières modifications de l’organigramme ».",
      pairing:
        "Sur chaque ordinateur associé, ouvrez l’appli de bureau Novogent. Utilisez l’archive de cet ordinateur, tirée de la sauvegarde restaurée, et un nouveau code d’association de l’espace de travail.",
      start: "Restaurer une sauvegarde",
      startHint: "Depuis le serveur, le dossier, le stockage ou un fichier de cet appareil",
      noService: {
        title: "Ce serveur ne peut pas redémarrer tout seul",
        body: "Novogent s’arrête pour mettre une sauvegarde en place, et aucun service ne le relance ici. Exécutez novogent restore avec le fichier de la sauvegarde sur l’ordinateur du serveur.",
      },
      last: "Dernière restauration",
      stages: {
        fetching: "Téléchargement de la sauvegarde depuis le stockage",
        opening: "Ouverture de la sauvegarde",
        undoPoint: "Sauvegarde de l’état actuel, pour pouvoir annuler la restauration",
        stopping: "Arrêt de Novogent et de ses Bots",
        hermes: "Restauration des Bots",
        database: "Restauration des données de Novogent",
        workspace: "Restauration du dossier de travail",
        memory: "Restauration de la mémoire",
        starting: "Redémarrage de Novogent",
      },
      restarting:
        "Novogent est à l’arrêt pendant la mise en place de la sauvegarde. Cette page reprendra toute seule à son retour.",
      done: "Ce serveur a été restauré. Sauvegarde utilisée : {{date}}.",
      undo: "Pour annuler, restaurez la sauvegarde faite juste avant ({{backup}}) avec la même clé de récupération.",
      changedUndo:
        "Une partie de la sauvegarde est en place. Pour revenir en arrière, restaurez celle faite juste avant ({{backup}}) avec la même clé de récupération.",
      hermesNote: "Hermes a laissé certains fichiers de côté.",
      hermesSays: "Réponse d’Hermes",
      workspaceAside:
        "Le dossier de travail précédent se trouve maintenant ici sur le serveur : {{folder}}.",
      memoryFailed:
        "Impossible de restaurer la mémoire. Paramètres > Mémoire indique ce qu’il lui faut.",
      signIn:
        "Novogent est de retour avec les comptes de la sauvegarde. Connectez-vous avec l’un d’eux, tel qu’il était alors, pour voir comment la restauration s’est terminée.",
      signInAction: "Se connecter",
      notBack:
        "Novogent n’est pas encore revenu. Rechargez cette page dans quelques minutes. S’il ne revient pas, démarrez-le sur l’ordinateur du serveur.",
      problems: {
        notInstalled: "Ce serveur n’a aucune installation à restaurer.",
        noService:
          "Aucun service ne relance ce serveur après une restauration. Exécutez novogent restore sur l’ordinateur du serveur.",
        busy: "Une sauvegarde ou une autre restauration est en cours. Réessayez quand elle sera terminée.",
        updating:
          "Hermes est en cours de mise à jour. Lancez la restauration quand elle sera terminée.",
        noFile: "La sauvegarde n’est plus à sa place. Choisissez-la de nouveau.",
        fetch:
          "Impossible de télécharger la sauvegarde depuis le stockage. Vérifiez « Copier vers un stockage S3 », puis réessayez.",
        wrongKey: "Cette clé de récupération n’ouvre pas la sauvegarde.",
        notABackup:
          "Novogent n’a pas pu vérifier cette sauvegarde. Choisissez-en une autre, complète.",
        undoPoint: "L’état actuel n’a pas pu être sauvegardé au préalable : rien n’a été restauré.",
        hermesRefused:
          "Hermes a refusé la sauvegarde et n’a rien restauré. Votre Novogent n’a pas changé.",
        failed: "La restauration s’est arrêtée avant la fin.",
        lost: "La restauration a pris fin sans indiquer son résultat.",
      },
      sheet: {
        title: "Restaurer une sauvegarde",
        description:
          "La sauvegarde choisie remplace les données de l’espace de travail sur ce serveur.",
        backup: "Sauvegarde",
        choose: "Choisissez une sauvegarde",
        loadFailed: "Impossible d’afficher la liste des sauvegardes pour le moment.",
        none: "Aucune sauvegarde ici pour le moment. Importez-en une depuis cet appareil.",
        incomplete:
          "Il faut une sauvegarde complète pour restaurer l’espace de travail. Choisissez-en une autre ou importez un fichier.",
        unverified: "Non vérifiée",
        checkOnOpen:
          "Ce fichier n’a pas été vérifié. Novogent le contrôle avec votre clé de récupération avant de remplacer des données.",
        places: {
          here: "Sur le serveur",
          folder: "Dans le dossier",
          s3: "Dans le stockage",
        },
        unread: {
          folder:
            "Le dossier où sont copiées les sauvegardes est illisible : celles qu’il contient ne figurent pas dans la liste.",
          s3: "Le stockage est injoignable : les sauvegardes qu’il contient ne figurent pas dans la liste.",
        },
        upload: "Importer un fichier de sauvegarde",
        uploading: "Importation de « {{name}} » : {{percent}}",
        uploaded: "Depuis cet appareil : {{name}}",
        uploadFailed: "L’importation s’est arrêtée. Réessayez.",
        uploadNoRoom:
          "Il n’y a pas assez de place sur le disque du serveur pour cette sauvegarde. Libérez de l’espace et réessayez.",
        cancelUpload: "Annuler l’importation",
        key: "Clé de récupération",
        keyHint:
          "La clé enregistrée à l’activation des sauvegardes. Elle commence par AGE-SECRET-KEY-PQ-1.",
        warning:
          "Novogent sauvegarde les données actuelles, les remplace et déconnecte tout le monde. Après le redémarrage, connectez-vous avec un compte de la sauvegarde.",
        run: "Restaurer",
      },
    },
    moving: {
      title: "Changer d’ordinateur",
      steps:
        "Faites une sauvegarde complète et éteignez l’ancien serveur, pour que les Bots ne fonctionnent qu’à un seul endroit. Installez Novogent sur le nouvel ordinateur. Dans Paramètres, ouvrez Sauvegardes, puis importez le fichier ou choisissez son dossier ou son stockage. Restaurez-le avec votre clé de récupération.",
    },
  },
  remoteAccess: {
    title: "Accès à distance",
    intro:
      "Comment les téléphones et les autres ordinateurs accèdent à ce Novogent, à la maison, au bureau ou ailleurs.",
    now: "Actuellement",
    alsoAt: "Répond aussi à ces adresses : {{addresses}}.",
    choose: "Changer pour",
    kinds: {
      local: "Cet ordinateur uniquement",
      lan: "Réseau local",
      cloudflare: "Cloudflare Tunnel",
      cloudflareToken: "Cloudflare Tunnel avec un token",
      tailscale: "Tailscale",
      proxy: "Votre domaine et un proxy inverse",
    },
    hints: {
      local: "S’ouvre uniquement sur cet ordinateur, à l’adresse {{address}}.",
      lan: "Les appareils du même réseau ouvrent {{address}}. Les clés d’accès et les notifications nécessitent HTTPS : connectez-vous là avec votre mot de passe.",
      lanNone: "Cet ordinateur n’a pas d’adresse sur un réseau local.",
      cloudflare:
        "Recommandé pour un accès de partout : une adresse https fixe sur votre propre domaine, sans aucun port ouvert. Il faut un compte Cloudflare qui gère le domaine.",
      cloudflareToken:
        "Pour un tunnel créé dans le tableau de bord Cloudflare : collez son token ici.",
      tailscaleReady:
        "Les appareils de votre tailnet ouvrent https://{{name}} quand Tailscale est activé.",
      tailscaleStopped: "Tailscale est installé sur cet ordinateur, mais pas connecté.",
      tailscaleMissing: "Tailscale n’est pas installé sur cet ordinateur.",
      proxy: "Caddy, nginx ou un autre proxy inverse que vous placez devant cet ordinateur.",
    },
    hostname: "Adresse sur votre domaine",
    hostnameHint:
      "Par exemple novogent.example.com, sans https://. Le domaine doit se trouver dans votre compte Cloudflare.",
    signedIn: "Cet ordinateur est connecté à Cloudflare.",
    signInFirst:
      "Cloudflare demande d’abord de se connecter : un lien apparaît ici, vous choisissez le domaine et vous autorisez l’accès.",
    tokenSteps:
      "Dans le tableau de bord Cloudflare, ouvrez Zero Trust > Networks > Tunnels et créez un tunnel (Cloudflared). Ajoutez un public hostname dont le service est http://127.0.0.1:{{port}}, puis copiez le token dans la commande d’installation affichée : c’est le long texte après --token.",
    tokenStepsSocket:
      "Dans le tableau de bord Cloudflare, ouvrez Zero Trust > Networks > Tunnels et créez un tunnel (Cloudflared). Ajoutez un public hostname dont le service est unix:{{socket}}, puis copiez le token dans la commande d’installation affichée : c’est le long texte après --token.",
    token: "Token du tunnel",
    tokenHint: "Il reste sur cet ordinateur, et seul Novogent peut le lire.",
    proxyUrl: "L’adresse que tout le monde ouvrira",
    proxyUrlHint: "Par exemple https://novogent.example.com.",
    remoteProxy: "Le proxy fonctionne sur un autre ordinateur",
    remoteProxyHint: "Novogent écoute alors sur le réseau, et pas seulement sur cet ordinateur.",
    proxyAddress: "Adresse IP de l’ordinateur du proxy",
    proxyAddressHint:
      "Par exemple 192.168.1.10. Novogent limite les tentatives de connexion par visiteur et ne se fie qu’à cette adresse pour savoir qui se présente.",
    leaving:
      "L’adresse de cette page, {{address}}, ne fonctionnera plus après le changement. Ouvrez ensuite {{next}} ; sur cet ordinateur, http://localhost:{{port}} s’ouvre toujours.",
    passkeys:
      "Une clé d’accès ne fonctionne qu’à l’adresse où elle a été créée. À la nouvelle adresse, connectez-vous une fois avec votre mot de passe et ajoutez-y une clé d’accès.",
    apply: "Appliquer",
    applying: "Application…",
    stop: "Arrêter",
    stopped: "Opération arrêtée. Rien n’a changé.",
    steps: {
      download: "Téléchargement de cloudflared",
      signIn: "En attente de la connexion à Cloudflare",
      tunnel: "Configuration du tunnel",
      route: "Association de l’adresse au tunnel",
      serve: "Activation de l’adresse du tailnet",
    },
    starting: "Démarrage",
    signInTitle: "Connectez-vous à Cloudflare",
    signInBody:
      "Ouvrez la page de connexion, choisissez le domaine et autorisez l’accès. La suite se fait ici toute seule ; le lien fonctionne sur n’importe quel appareil.",
    signInOpen: "Ouvrir la connexion Cloudflare",
    restarting: "Enregistré. Novogent redémarre avec la nouvelle adresse…",
    back: "Accès à distance modifié. Novogent répond à l’adresse {{address}}.",
    elsewhere:
      "Enregistré. Cette adresse ne fonctionne plus : ouvrez Novogent à sa nouvelle adresse.",
    openNew: "Ouvrir {{address}}",
    later: "Enregistré. Le changement s’appliquera au prochain démarrage de Novogent.",
    timeout: "Novogent n’est pas encore revenu. Attendez un instant, puis rechargez cette page.",
    proxySettings:
      "Ajoutez ces paramètres à votre proxy. Ils sont aussi enregistrés dans {{folder}}.",
    done: "Terminé",
    tryAgain: "Réessayer",
    replaceRecord: "Diriger vers ce tunnel",
    notInstalled:
      "Ce Novogent fonctionne sans le programme d’installation, par exemple dans un conteneur. Son adresse se règle donc là où il est hébergé.",
    answersAt: "Il répond à ces adresses : {{addresses}}.",
    problems: {
      busy: "Une autre modification est en cours. Réessayez quand elle sera terminée.",
      notInstalled:
        "Ce Novogent fonctionne sans le programme d’installation. Son adresse se règle donc là où il est hébergé.",
      hostname: "Saisissez une adresse comme novogent.example.com, sans https://.",
      token: "Cela ne ressemble pas à un token de tunnel.",
      proxyUrl: "Saisissez une adresse complète, comme https://novogent.example.com.",
      proxyAddress: "Saisissez une adresse IP, comme 192.168.1.10.",
      noLanAddress: "Cet ordinateur n’a pas d’adresse sur un réseau local.",
      download:
        "Impossible de télécharger cloudflared. Vérifiez la connexion internet de cet ordinateur et réessayez.",
      signIn:
        "La connexion à Cloudflare n’a pas abouti. Réessayez et autorisez l’accès sur la page qui s’ouvre.",
      tunnel: "Cloudflare n’a pas créé le tunnel. Réessayez dans un instant.",
      recordExists: "L’adresse {{host}} pointe déjà ailleurs. La diriger plutôt vers ce tunnel ?",
      route:
        "Cloudflare n’a pas créé l’adresse. Vérifiez que le domaine se trouve dans le compte Cloudflare utilisé pour la connexion.",
      tailscaleMissing:
        "Tailscale n’est pas installé sur cet ordinateur. Installez-le depuis tailscale.com et connectez-le, puis réessayez.",
      tailscaleStopped: "Tailscale est installé, mais pas connecté. Connectez-le, puis réessayez.",
      addressUsed: "Un autre espace de travail utilise cette adresse. Choisissez-en une autre.",
      tailscaleServe:
        "Tailscale n’a pas ouvert l’adresse. Il faut peut-être activer HTTPS pour le tailnet dans la console d’administration Tailscale.",
      failed: "Impossible de modifier l’accès à distance. Réessayez.",
    },
  },
  keepAwake: {
    title: "Empêcher la mise en veille de cet ordinateur",
    off: "Désactivé",
    offHint:
      "L’ordinateur se met en veille selon ses propres réglages, même quand des Bots travaillent.",
    working: "Quand des Bots travaillent",
    workingHint: "L’ordinateur reste actif tant qu’au moins un de ses Bots travaille.",
    always: "Toujours",
    alwaysHint: "L’ordinateur reste actif tant que Novogent fonctionne.",
    holding: "Mise en veille bloquée en ce moment.",
    resting: "Mise en veille possible en ce moment.",
    lid: "Fermer l’écran d’un ordinateur portable le met quand même en veille.",
    notHere:
      "Ici, Novogent fonctionne dans un conteneur et ne peut pas empêcher la mise en veille. Réglez-la sur l’ordinateur qui héberge le conteneur.",
    failed: "Impossible de modifier ce paramètre. Réessayez.",
  },
  health: {
    title: "État de santé",
    logs: "Journaux",
    logsLine: "Ce qu’Hermes et ce serveur ont noté en travaillant",
    hermesLogs: "Ce qu’Hermes a noté sur cet ordinateur",
    issues: "Problèmes de paramètres",
    issuesNone: "Sur cet ordinateur, Hermes ne trouve aucun problème dans les paramètres des Bots.",
    issuesCount_one: "{{count}} problème",
    issuesCount_many: "{{count}} de problèmes",
    issuesCount_other: "{{count}} problèmes",
    issuesFailed: "Impossible de lire les problèmes de paramètres.",
    codex:
      "Avec les modèles OpenAI, c’est Codex qui répond pour ce Bot, et non Hermes. Novogent ne prend pas cela en charge : le Bot ne peut alors utiliser ni sa mémoire ni les outils de Novogent.",
    codexLeave: "Utiliser Hermes",
    codexLeaveFor: "Utiliser Hermes pour {{name}}",
    codexLeft: "Dès son prochain message, {{name}} répondra avec Hermes",
    codexFailed: "Impossible de modifier ce paramètre. Réessayez.",
    error: "Erreur",
    warning: "Avertissement",
    audit: "Contrôle de sécurité",
    auditRun: "Vérifier maintenant",
    auditRunning: "Vérification des paquets dont Hermes a besoin…",
    auditNever: "Pas encore vérifié",
    auditClean_one: "Aucune vulnérabilité connue dans {{count}} paquet",
    auditClean_many: "Aucune vulnérabilité connue dans {{count}} de paquets",
    auditClean_other: "Aucune vulnérabilité connue dans {{count}} paquets",
    auditFound_one: "{{count}} vulnérabilité connue · paquets vérifiés : {{components}}",
    auditFound_many: "{{count}} de vulnérabilités connues · paquets vérifiés : {{components}}",
    auditFound_other: "{{count}} vulnérabilités connues · paquets vérifiés : {{components}}",
    auditAt: "Dernier contrôle : {{day}}, {{time}}",
    auditFailed: "Le contrôle n’est pas allé au bout. Réponse d’Hermes :",
    auditStartFailed: "Impossible de lancer le contrôle. Réessayez.",
    auditPrivacy:
      "Hermes vérifie les paquets qu’utilisent, sur cet ordinateur, Hermes lui-même, ses plugins et les connecteurs du Bot par défaut. Il n’envoie que les noms et les versions des paquets à OSV.dev, une base publique de vulnérabilités.",
    fixedIn: "Corrigée dans : {{versions}}",
    noFix: "Aucune version corrigée pour le moment",
    severity: {
      critical: "Critique",
      high: "Élevée",
      moderate: "Modérée",
      low: "Faible",
      unknown: "Non évaluée",
    },
  },
  logs: {
    title: "Journaux",
    intro:
      "Les lignes les plus récentes, la dernière à la fin. Elles peuvent contenir ce qu’un Bot a lu ou écrit : elles ne sont donc visibles que par vous.",
    source: "Journal",
    bot: "Bot",
    level: "Niveau",
    search: "Rechercher",
    searchHint: "N’affiche que les lignes contenant ces mots.",
    refresh: "Actualiser",
    sources: {
      errors: "Erreurs",
      agent: "Travail des Bots",
      gateway: "Passerelle",
      mcp: "Connecteurs",
      update: "Mises à jour d’Hermes",
      server: "Serveur Novogent",
    },
    levels: {
      all: "Tous",
      info: "Infos",
      warning: "Avertissements",
      error: "Erreurs",
    },
    lines: "Lignes du journal",
    empty: "Aucune ligne ne correspond.",
    noServerLog:
      "Ce serveur n’est pas installé ici comme service : son journal se trouve là où Novogent a été lancé.",
    failed: "Impossible de lire le journal.",
  },
  server: {
    title: "Serveur",
    intro: "Comment fonctionne Hermes sur cet ordinateur.",
    status: "État",
    healthy: "Tout fonctionne",
    degraded: "À vérifier",
    hermes: "Hermes",
    plugin: "Plugin Novogent",
    pluginOff: "Non activé",
    pluginStopped:
      "Les fonctions de l’espace de travail restent masquées tant que le plugin n’est pas activé. Dans la discussion, demandez à {{name}} d’activer le plugin novogent dans Hermes.",
    background: "Messagerie et routines",
    running: "En marche",
    stopped: "À l’arrêt",
    backgroundStopped:
      "Les routines et les applis de messagerie sont en attente jusqu’au redémarrage. Dans la discussion, demandez à {{name}} de les relancer.",
    storage: "Stockage",
    storageOk: "En bon état",
    storageDegraded: "À vérifier",
    unknown: "Inconnu",
    apps: "Applis de messagerie",
    appsCount: "Connectées : {{connected}} sur {{configured}}",
    memory: "Mémoire vive",
    disk: "Disque",
    free: "{{free}} disponibles sur {{total}}",
    memoryElevated: "La mémoire vive commence à manquer. Les Bots risquent de ralentir.",
    memoryCritical:
      "La mémoire vive est presque pleine. Hermes risque de s’arrêter tant qu’elle n’est pas libérée.",
    diskElevated: "L’espace disque commence à manquer.",
    diskCritical:
      "Le disque est presque plein. Le nouveau travail risque de ne pas être enregistré tant que de l’espace n’est pas libéré.",
    data: "Où Hermes garde ses données",
    dataLine:
      "Hermes garde ici les discussions, la mémoire, les routines et le tableau des tâches de cet ordinateur.",
    update: "Mises à jour d’Hermes",
    checking: "Vérification…",
    upToDate: "À jour",
    updateAvailable: "Une nouvelle version d’Hermes est disponible",
    behind_one: "En retard de {{count}} modification",
    behind_many: "En retard de {{count}} de modifications",
    behind_other: "En retard de {{count}} modifications",
    updateUnknown: "Impossible de rechercher des mises à jour pour le moment.",
  },
  workspaces: {
    title: "Autres espaces de travail sur ce serveur",
    refresh: "Actualiser les espaces de travail",
    loadFailed: "Impossible de charger la liste des espaces de travail. Essayez de l’actualiser.",
    empty: "C’est le seul espace de travail sur ce serveur.",
    name: "Nom du nouvel espace de travail",
    hint: "Chaque espace de travail a ses propres comptes, Bots et fichiers.",
    invalid: "Saisissez un nom de 1 à 80 caractères.",
    create: "Créer un espace de travail",
    making:
      "Cela peut prendre environ une minute, puis il s’ouvre tout seul. Si vous quittez cette page, la préparation continue et vous pouvez ouvrir l’espace de travail depuis les Réglages.",
    steps: {
      hermes: "Sa propre place dans Hermes",
      plugin: "La connexion entre Hermes et Novogent",
      start: "Sa base de données et le premier démarrage",
    },
    createFailed:
      "Impossible de confirmer la création de l’espace de travail. Vérifiez la liste avant de réessayer.",
    open: "Ouvrir",
    openNamed: "Ouvrir {{name}}",
    openFailed: "Impossible d’ouvrir cet espace de travail. Réessayez.",
    unavailable: "Indisponible. Actualisez la liste pour vérifier à nouveau.",
  },
  machines: {
    title: "Ordinateurs Hermes",
    primary: "Ce serveur",
    unnamed: "Ordinateur {{id}}",
    add: "Associer un autre ordinateur",
    empty: "Aucun ordinateur associé pour le moment.",
    refresh: "Actualiser les ordinateurs",
    loadFailed: "Impossible de charger les ordinateurs associés à cet espace de travail.",
    state: {
      online: "En ligne",
      pending: "Vérifications en attente",
      offline: "Hors ligne",
      paused: "En pause",
      unpaired: "À associer",
    },
    pending:
      "Aucun travail ne démarre tant que Novogent n’a pas vérifié les règles de l’espace de travail, les budgets, les plugins et l’accès aux fichiers.",
    paused: "Reconnectez cet ordinateur pour qu’il accède de nouveau à l’espace de travail.",
    unpaired: "Créez un nouveau code d’association pour reconnecter cet ordinateur.",
    address: "Adresse de l’ordinateur",
    version: "Version d’Hermes",
    identity: "ID d’installation d’Hermes",
    seen: "Dernière connexion",
    never: "Jamais",
    capabilities: "Fonctions signalées",
    pluginFailed: "Impossible de vérifier le plugin Novogent.",
    noModules: "Aucun module",
    roster: "Liste des Bots",
    busyInput: "Messages pendant qu’un Bot travaille",
    none: "Aucune",
    name: "Nom de l’ordinateur",
    invalid:
      "Saisissez de 1 à 64 caractères : lettres, chiffres, espaces, points, tirets bas, traits d’union et parenthèses.",
    create: "Obtenir un code d’association",
    pairHelp:
      "Ouvrez le programme d’installation de l’appli compagnon sur l’autre ordinateur. Saisissez l’adresse HTTPS de votre espace de travail et ce code à usage unique.",
    expires: "Ce code expire à {{time}} et disparaît quand vous fermez cette fenêtre.",
    expired: "Le code a expiré. Fermez cette fenêtre et demandez-en un nouveau.",
    pairFailed:
      "Impossible d’obtenir un code. Vérifiez la liste des ordinateurs avant de réessayer.",
    rename: "Renommer",
    save: "Enregistrer le nom",
    test: "Tester la connexion",
    testing: "Test de la connexion…",
    testOk: "L’ordinateur a répondu.",
    testFailed: "Aucune réponse. Vérifiez que l’appli compagnon fonctionne et réessayez.",
    disconnect: "Mettre la connexion en pause",
    reconnect: "Reconnecter",
    rotate: "Remplacer la clé d’association",
    recoveryId: "ID de l’ordinateur pour restaurer une sauvegarde",
    rotateWarning:
      "Créer un code désactive aussitôt la clé actuelle. Il faudra associer de nouveau cet ordinateur pour qu’il puisse se reconnecter.",
    revoke: "Révoquer l’accès",
    revokeWarning:
      "Cet ordinateur perdra définitivement l’accès à cet espace de travail. Cette action est irréversible. Les données de l’autre ordinateur y restent.",
    saving: "Enregistrement des modifications…",
    failed:
      "Impossible de confirmer la modification. Actualisez la liste des ordinateurs avant de réessayer.",
  },
  maintenanceRisk:
    "La maintenance peut aussi interrompre le travail sur d’autres ordinateurs : {{names}}. Reconnectez ceux qui sont hors ligne et coordonnez la mise à jour ou la réparation sur ceux qui partagent Hermes.",
  unknownMachine: "ordinateur non identifié",
  updates: {
    title: "Mises à jour de Novogent",
    notSetUp:
      "Les mises à jour automatiques ne sont pas configurées dans cette version. Elle ne recherche pas toute seule les nouvelles versions.",
    neverChecked: "Pas encore vérifié",
    checked: "À jour. Dernière vérification : {{time}}.",
    checkedWaiting: "Dernière vérification : {{time}}",
    check: "Vérifier maintenant",
    checking: "Recherche de mises à jour…",
    checkFailed: "Impossible de rechercher les mises à jour. Réessayez.",
    loadFailed: "Impossible de charger les mises à jour de Novogent.",
    problem: {
      unreachable:
        "La dernière vérification est restée sans réponse. Novogent réessaiera d’ici une heure environ.",
      refused:
        "La dernière vérification a trouvé un élément que les créateurs de Novogent n’ont pas signé. Il n’a pas été utilisé, et cette version continue de fonctionner.",
      tooNew:
        "Il existe une nouvelle version que celle-ci ne peut pas lire. Exécutez novogent update sur le serveur ou installez la dernière appli de bureau.",
      older:
        "La dernière vérification a trouvé une version plus ancienne qu’une autre déjà vue. Elle n’a pas été utilisée.",
    },
    quiet: {
      unreached:
        "Novogent ne parvient pas à joindre son adresse de mise à jour depuis deux semaines : il lui manque peut-être des mises à jour de sécurité. Vérifiez la connexion Internet du serveur.",
      old: "Novogent n’a rien vu de nouveau depuis des mois. Si vous savez qu’il existe une version plus récente, ce serveur n’arrive peut-être pas à y accéder.",
    },
    waitingTitle: "Novogent {{version}}",
    urgency: {
      urgent: "Mise à jour de sécurité urgente",
      security: "Mise à jour de sécurité",
      ordinary: "Nouvelle version",
    },
    when: "S’installe automatiquement à partir du {{from}}, dès que vos Bots ont fini leur travail en cours, et au plus tard le {{latest}}.",
    postponed:
      "Installation reportée au {{from}}. Elle se fera ensuite automatiquement, au plus tard le {{latest}}.",
    hold: {
      ordinary: "Elle s’installe quand vous le décidez.",
      hermes:
        "Elle nécessite Hermes {{hermes}} ou une version plus récente. Mettez d’abord Hermes à jour ci-dessous. Une mise à jour d’Hermes est irréversible : Novogent ne la lance donc pas tout seul.",
      shared:
        "Un autre Novogent sur cet ordinateur utilise la même installation d’Hermes : cette version ne s’installe donc pas toute seule. Installez-la ici au moment qui vous convient.",
      off: "L’installation automatique est désactivée : cette version attend votre décision.",
      takenBack:
        "Cette version ne s’installe pas toute seule, car quelqu’un est revenu à la précédente.",
      failed: "L’installation a échoué plusieurs fois : Novogent ne réessaie plus tout seul.",
    },
    way: {
      container:
        "Ce Novogent fonctionne à partir d’une image Docker. Pour obtenir les nouvelles versions, mettez l’image à jour là où vous l’hébergez.",
      noService:
        "Ce serveur n’a pas de service en arrière-plan et ne peut donc pas redémarrer tout seul. Pour obtenir les nouvelles versions, exécutez novogent update sur le serveur.",
      development:
        "Ceci est une copie de développement. Ses nouvelles versions arrivent avec son code.",
      workspace:
        "Le premier espace de travail de ce serveur gère les mises à jour pour tous les autres. Ouvrez ses paramètres pour les voir.",
    },
    notes: "Ce qui change",
    install: "Installer maintenant",
    postpone: "Reporter d’un jour",
    installHint:
      "Novogent est indisponible une minute ou deux pendant l’installation. Vos Bots continuent de travailler.",
    failedAction: "L’action n’a pas abouti. La page affiche maintenant l’état actuel.",
    running: {
      starting: "Installation de Novogent {{version}}. Préparation…",
      downloading: "Installation de Novogent {{version}}. Téléchargement…",
      checking: "Installation de Novogent {{version}}. Vérification du téléchargement…",
      installing:
        "Installation de Novogent {{version}}. Novogent va être indisponible une minute ou deux…",
    },
    lastDone: "Novogent {{version}} a été installé le {{time}}.",
    lastFailed: "L’installation de Novogent {{version}} a échoué le {{time}}. {{why}}",
    why: {
      busy: "Une sauvegarde ou une autre modification était en cours. Novogent va réessayer.",
      download: "Le téléchargement n’est pas allé au bout.",
      refused: "Le fichier téléchargé n’était pas la version signée : il n’a pas été utilisé.",
      hermes: "La version d’Hermes est trop ancienne.",
      update: "La version précédente fonctionne toujours.",
      interrupted: "Elle a été interrompue, et la version précédente fonctionne toujours.",
    },
    automatic: "Installer automatiquement les mises à jour de sécurité",
    automaticHint:
      "Vous recevez un message avant et après chacune. Les autres mises à jour attendent que vous les installiez.",
    automaticFailed: "Impossible de modifier ce paramètre. Réessayez.",
    tell: {
      willTitle: "Novogent {{version}} corrige un problème de sécurité",
      willBody:
        "Cette version s’installe automatiquement à partir du {{from}}, dès que vos Bots ont fini leur travail en cours, et au plus tard le {{latest}}. Vous pouvez la reporter dans Paramètres > Serveur.\n\n{{notes}}",
      newTitle: "Novogent {{version}} est sorti",
      newBody:
        "Installez cette version dans Paramètres > Serveur quand cela vous convient.\n\n{{notes}}",
      needsTitle: "Novogent {{version}} corrige un problème de sécurité et a besoin de vous",
      needs: {
        hermes:
          "Cette version nécessite Hermes {{hermes}} ou une version plus récente. Une mise à jour d’Hermes est irréversible : mettez d’abord Hermes à jour dans Paramètres > Serveur, puis installez-y Novogent.",
        shared:
          "Un autre Novogent sur cet ordinateur utilise la même installation d’Hermes : cette version ne s’installe donc pas toute seule. Installez-la dans Paramètres > Serveur au moment qui vous convient.",
        off: "L’installation automatique est désactivée. Installez cette version dans Paramètres > Serveur.",
        container:
          "Ce Novogent fonctionne à partir d’une image Docker. Mettez l’image à jour là où vous l’hébergez.",
        noService: "Pour installer cette version, exécutez novogent update sur le serveur.",
      },
      doneTitle: "Novogent {{version}} est installé",
      doneBody: "La version {{from}} a été remplacée. Tout fonctionne à nouveau.",
      failedTitle: "Impossible d’installer Novogent {{version}}",
      failedBody:
        "La version {{from}} fonctionne toujours, et Novogent ne réessaiera pas tout seul. Paramètres > Serveur indique ce qui s’est passé.",
      failedAgain:
        "La version {{from}} fonctionne toujours. Novogent va réessayer tout seul. Paramètres > Serveur indique ce qui s’est passé.",
      quietTitle: "Il manque peut-être des mises à jour à Novogent",
      quietBody:
        "Ce serveur n’a pas vu de nouvelle annonce de mise à jour depuis longtemps. Paramètres > Serveur indique pourquoi.",
    },
  },
  hermesUpdate: {
    start: "Mettre à jour",
    startUntested: "Mettre à jour quand même",
    untested:
      "Hermes {{version}} est sorti, mais n’a pas encore été testé avec cette version de Novogent",
    untestedAny:
      "Une nouvelle version d’Hermes est sortie, mais n’a pas encore été testée avec cette version de Novogent",
    untestedHint:
      "Une mise à jour de Novogent apportera la version testée. Si vous mettez Hermes à jour maintenant, certaines parties de Novogent risquent de ne plus fonctionner, et Novogent ne pourra pas revenir à l’ancienne version d’Hermes.",
    ahead: "Hermes {{version}} est plus récent que les versions testées avec ce Novogent",
    aheadFine:
      "Tout ce que Novogent appelle est toujours là. Un changement dans le comportement d’Hermes ne se verrait pas ici.",
    aheadUnknown: "Novogent n’a pas pu vérifier que tout ce qu’il appelle est toujours là.",
    aheadAffected:
      "Tant que Novogent n’est pas mis à jour, ces parties risquent de ne pas fonctionner : {{parts}}. Hermes ne propose plus une fonction dont elles se servent.",
    part: {
      connection: "la connexion à Hermes",
      plugin: "le plugin Novogent dans Hermes",
      chat: "les discussions",
      bots: "les Bots",
      groups: "les groupes",
      models: "les modèles et les comptes",
      connections: "les connecteurs",
      passwords: "les mots de passe et les clés",
      abilities: "les capacités",
      tasks: "les tâches",
      routines: "les routines",
      memory: "la mémoire",
      files: "les fichiers",
      messaging: "les applis de messagerie",
      computer: "l’ordinateur des Bots",
      voice: "la voix",
      apps: "les applis",
      settings: "les paramètres du serveur",
    },
    starting: "Lancement de la mise à jour…",
    waiting:
      "En attente de la fin du travail en cours : {{names}}. Hermes ne change rien d’ici là.",
    waitingAnyone: "En attente de la fin du travail en cours. Hermes ne change rien d’ici là.",
    waitLeft_one:
      "Si le travail dure encore plus de {{count}} minute, la mise à jour s’arrête sans rien changer.",
    waitLeft_many:
      "Si le travail dure encore plus de {{count}} de minutes, la mise à jour s’arrête sans rien changer.",
    waitLeft_other:
      "Si le travail dure encore plus de {{count}} minutes, la mise à jour s’arrête sans rien changer.",
    stopWork: "Arrêter leur travail et mettre à jour",
    cancel: "Annuler la mise à jour",
    cancelling: "Annulation de la mise à jour…",
    updating: "Mise à jour d’Hermes…",
    fitting: "Hermes est à jour. Novogent se prépare à l’utiliser…",
    steps: "Étapes d’Hermes",
    passed: "Ce choix n’est plus possible.",
    restarting: "Le nouvel Hermes est installé. Novogent redémarre pour l’utiliser…",
    restartingVersion: "Hermes {{version}} est installé. Novogent redémarre pour l’utiliser…",
    done: "Le nouvel Hermes est prêt, et vos Bots sont de nouveau joignables.",
    doneVersion: "Hermes {{version}} est prêt, et vos Bots sont de nouveau joignables.",
    note: "Hermes vous laisse une chose à faire :",
    notReached:
      "Hermes est à jour, mais encore injoignable. Réparez la connexion pour le retrouver.",
    failed:
      "La mise à jour n’est pas allée au bout. Si un Bot ne répond pas, réparez la connexion.",
    refused: "Hermes n’a pas lancé la mise à jour.",
    lost: "Novogent a perdu le fil de la mise à jour. Revérifiez dans un instant, et réparez la connexion si un Bot ne répond pas.",
    cancelled: "Mise à jour annulée. Rien n’a changé.",
    notInstalled:
      "Ce serveur ne vient pas d’une installation que Novogent peut mettre à jour. Hermes se met donc à jour là où il a été installé.",
    elsewhere:
      "Cette installation d’Hermes se met à jour avec ce qui l’héberge, par exemple son image de conteneur, et non depuis cette page.",
    hermesSays: "Réponse d’Hermes",
  },
  whatsNew: {
    title: "Nouveautés",
    heading: "Nouveautés de Novogent {{version}}",
    intro: "Novogent a été mis à jour. Voici ce qui change.",
    row: "Nouveautés",
    rowHint: "Ce qu’apporte cette version de Novogent",
    done: "Compris",
    open: "Ouvrir",
    notes: {
      makingBot: {
        title: "Suivez la préparation d’un nouveau Bot",
        body: "Pendant qu’Hermes configure un nouveau Bot, sa page affiche chaque étape une fois terminée. Vous pouvez partir : le Bot sera créé quand même.",
      },
      languageLook: {
        title: "Votre langue et votre apparence dès le départ",
        body: "Chaque nouvelle personne choisit d’abord la langue et l’apparence sur son appareil. La langue proposée est celle de l’appareil, sinon l’anglais.",
      },
      securityUpdates: {
        title: "Les mises à jour de sécurité s’installent toutes seules",
        body: "Novogent installe désormais lui-même ses mises à jour de sécurité et prévient le propriétaire. Là où c’est impossible, par exemple avec Docker, un message lui indique quoi faire. Le propriétaire peut désactiver l’installation automatique dans Paramètres > Serveur.",
      },
      botsCall: {
        title: "Les Bots peuvent vous appeler",
        body: "Un Bot peut vous appeler dans Novogent si vous le lui avez demandé ou pour quelque chose d’important. Vous choisissez quels Bots peuvent le faire, et quand.",
      },
      setupInChat: {
        title: "Configurez Novogent en discutant avec un Bot",
        body: "Dans la discussion, le Bot principal guide le propriétaire à chaque étape de la configuration. Dès qu’il a son accord, le Bot se charge de presque tout.",
      },
      designedCards: {
        title: "Des cartes plus belles dans les réponses",
        body: "Ce qu’un Bot dessine dans une réponse s’affiche désormais sur une carte aux marges confortables, avec ses propres polices et icônes. Les Bots partent de quinze cartes toutes prêtes et sont avertis quand un texte est difficile à lire ou déborde.",
      },
      cardsEverywhere: {
        title: "Des cartes qui n’attendent rien de l’extérieur",
        body: "Une carte dessinée par un Bot n’attend plus de polices ni de styles venus d’un autre site. Elle s’affiche aussi quand vous ouvrez Novogent à une adresse sans https.",
      },
      repliesStay: {
        title: "Les réponses restent en place",
        body: "Une réponse, ou une page que vous en avez ouverte en plein écran, ne se ferme plus et ne disparaît plus un instant quand le Bot enchaîne avec la réponse suivante.",
      },
      onAMac: {
        title: "Testé sur Mac",
        body: "Novogent a maintenant fonctionné sur un Mac à puce Apple : l’appli de bureau, le serveur en arrière-plan, ses mises à jour et Cloudflare Tunnel.",
      },
      pullToRefresh: {
        title: "Tirer pour actualiser sur téléphone",
        body: "Dans l’appli ajoutée à l’écran d’accueil d’un téléphone, tirez vers le bas depuis le haut d’une page pour la recharger dans sa dernière version.",
      },
      pagesAfterUpdate: {
        title: "Les pages s’ouvrent après une mise à jour",
        body: "Une page restée ouverte pendant une mise à jour charge toute seule la nouvelle version, au lieu de s’arrêter sur une erreur.",
      },
      memoryCap: {
        title: "La mémoire fonctionne avec plus de modèles",
        body: "La mémoire demande maintenant sa réponse à chaque modèle comme il l’attend. Des modèles comme DeepSeek peuvent ainsi tirer des conversations ce qu’il faut retenir.",
      },
      notePlaces: {
        title: "Chaque notification ouvre le bon endroit",
        body: "La réponse d’un Bot ouvre sa discussion à cette réponse, y compris dans l’appli ajoutée à l’écran d’accueil d’un téléphone. Une demande de prendre la main sur un ordinateur ouvre cette demande.",
      },
      memoryFormat: {
        title: "La mémoire apprend avec plus de modèles",
        body: "Un modèle de mémoire qui refuse le format de réponse demandé répond désormais sans lui. La mémoire garde ainsi ce que les conversations lui apprennent.",
      },
      liveChat: {
        title: "Des réponses à suivre en direct",
        body: "Une réponse s’affiche à mesure que le Bot l’écrit, sur téléphone aussi. Un message modifié apparaît aussitôt, et le texte des étapes d’un Bot peut être copié.",
      },
      pauseAll: {
        title: "Tout mettre en pause",
        body: "Un seul bouton retient tous les Bots : les routines et les nouvelles demandes attendent que quelqu’un les relance, et le travail en cours se termine.",
      },
      forYou: {
        title: "Pour vous, sous forme de liste",
        body: "Ce qui vous attend tient dans une seule liste, le plus récent en haut. Chaque élément s’ouvre à côté : vous y répondez et pouvez annuler.",
      },
      views: {
        title: "Des vues pour les données d’un Bot",
        body: "Les Bots peuvent réutiliser une vue enregistrée pour présenter des résultats dans leurs réponses. Ouvrez Vues pour voir ou supprimer celles de votre espace de travail.",
      },
      calls: {
        title: "Des appels qui vous écoutent en direct",
        body: "Pendant un appel, le Bot vous entend à mesure que vous parlez, répond dans votre langue et commence à parler avant même que tout le son soit prêt.",
      },
      planBudget: {
        title: "Ce qu’il reste d’un forfait",
        body: "Pour un Bot lié à un forfait, la page Budget affiche ce qu’il en reste.",
      },
      restoreBackup: {
        title: "Restaurer une sauvegarde dans l’appli",
        body: "Depuis la page Sauvegardes, vous ou un Bot pouvez restaurer l’espace de travail à partir d’une sauvegarde.",
      },
      usageHistory: {
        title: "Historique d’utilisation",
        body: "Ce que les Bots ont coûté et les tokens qu’ils ont utilisés, par service, modèle et Bot, sur 7, 30 ou 90 jours.",
      },
      pageLinks: {
        title: "Des liens vers la bonne page",
        body: "Quand un Bot vous indique un paramètre, son lien ouvre la page dans l’appli. Seul dans un message, il s’affiche comme une carte.",
      },
      reviews: {
        title: "Examinez les options d’un Bot une par une",
        body: "Approuvez chaque option qu’un Bot vous soumet, demandez un changement avec une note ou passez-la, puis envoyez le tout.",
      },
      tasksLine: {
        title: "Les tâches en cours au-dessus de la discussion",
        body: "Une ligne au-dessus du champ de message liste ce qu’il reste à faire au Bot. Chaque tâche s’ouvre de là.",
      },
      learning: {
        title: "Choisissez comment un Bot apprend",
        body: "Sur la page de mémoire d’un Bot, laissez-le ou non apprendre de lui-même, ou faites-lui demander votre accord avant de retenir quelque chose.",
      },
      filePanel: {
        title: "Les fichiers s’ouvrent à côté de la discussion",
        body: "Un fichier remis par un Bot s’ouvre dans le panneau latéral : vous le lisez sans quitter la conversation.",
      },
    },
  },
  about: {
    title: "À propos",
    versionRow: "Version",
    hermes: "Hermes",
    connection: "Connexion",
    connected: "Connecté",
    notConnected: "Non connecté",
    chats: "Où se trouvent vos discussions",
    chatsLine: "Dans Hermes, sur ce serveur.",
    license: "Licence",
    licenseLine:
      "PolyForm Noncommercial 1.0.0. L’usage commercial nécessite une licence commerciale de Novogent.",
    diagnostics: "Télécharger un fichier de diagnostic",
    diagnosticsPreparing: "Préparation…",
    diagnosticsFooter:
      "Versions et paramètres pour l’assistance. Les clés y figurent seulement comme définies ou non, sans aucun message, souvenir ni fichier. Rien n’est envoyé nulle part.",
    diagnosticsFailed: "Impossible de préparer le fichier de diagnostic. Réessayez.",
  },
};
