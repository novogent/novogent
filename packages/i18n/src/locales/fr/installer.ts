import type { Translated } from "../../translation";

export const installer: Translated = {
  common: {
    yes: "oui",
    no: "non",
    cancelled:
      "Arrêté. Les étapes déjà terminées restent en l’état ; relancez la commande pour continuer.",
    needsAnswer:
      "Pas de réponse à « {{question}} ». Lancez la commande dans un terminal, ou donnez la réponse en option (novogent help).",
  },
  companion: {
    title: "Connecter Hermes à un espace de travail existant",
    origin:
      "Saisissez l’adresse HTTPS de l’espace de travail. Sur le serveur lui-même, vous pouvez utiliser http://127.0.0.1 avec le port du serveur.",
    name: "Donnez un nom à l’installation d’Hermes de cet ordinateur. Reprenez le même nom pour la reconnecter.",
    invalidName:
      "Utilisez de 1 à 32 lettres minuscules de a à z, chiffres ou traits d’union. Commencez par une lettre ou un chiffre.",
    invalidOrigin:
      "Saisissez uniquement l’adresse de l’espace de travail. Une connexion à distance nécessite HTTPS.",
    secret:
      "Saisissez le code d’association à usage unique affiché dans Paramètres > Serveur de votre espace de travail.",
    code: "Saisissez le code d’association en entier.",
    restore:
      "Restaurer sur cet ordinateur une installation d’Hermes perdue, à partir d’une sauvegarde de l’espace de travail ?",
    renewCode:
      "Dans Paramètres > Serveur, renouvelez le code de l’installation perdue et saisissez-le ici. Ce code identifie l’espace de travail.",
    backupFile:
      "Saisissez le chemin complet de la sauvegarde .age du propriétaire sur cet ordinateur.",
    invalidFile: "Saisissez le chemin complet d’un fichier .age existant.",
    installation:
      "Copiez l’ID de l’installation perdue depuis Paramètres > Serveur et saisissez-le ici.",
    invalidInstallation: "Saisissez l’ID complet de l’installation, traits d’union compris.",
    restoring: "Restauration de l’installation d’Hermes choisie",
    restoreFailed:
      "Impossible de restaurer cette installation. Vérifiez la sauvegarde, l’espace de travail et l’ID de l’installation. Pour changer de destination, utilisez un nouveau nom.",
    incomplete:
      "Ce dossier contient déjà des données. Pour restaurer la sauvegarde, recommencez avec un nom inutilisé.",
    retry:
      "Cette installation attend d’être associée. Ouvrez le programme d’installation, reprenez le même nom et la même adresse d’espace de travail, puis renouvelez le code de cette installation dans Paramètres > Serveur.",
    foreign: "Ce nom appartient à un autre espace de travail. Choisissez-en un nouveau.",
    busy: "Une association ou une opération de maintenance est déjà en cours sur cette installation d’Hermes. Attendez qu’elle se termine.",
    protected:
      "Ce dossier contient des installations d’Hermes distinctes. Désinstallez Novogent sans supprimer ses données.",
    options:
      "La maintenance de cette connexion ne nécessite ni de mettre à jour Hermes ni de supprimer ses données. Retirez --hermes et --purge.",
    missing:
      "Aucune installation associée ne porte ce nom. Vérifiez le nom ou associez à nouveau Hermes.",
    incompatible:
      "Cette installation nécessite Hermes {{min}} ou une version ultérieure, avec son client de passerelle. Vérifiez la version installée sur cet ordinateur.",
    working:
      "Impossible de confirmer que les Bots sont disponibles. Vérifiez Hermes et attendez la fin du travail en cours.",
    older:
      "Ce paquet est plus ancien que la version installée. Utilisez rollback avec le même nom d’installation.",
    affected: "Bots concernés par ce changement sur {{name}} : {{bots}}.",
    maintained:
      "{{name}} fonctionne avec Novogent {{version}} et a retrouvé la connexion à l’espace de travail.",
    removed:
      "Le service de connexion et les versions installées ont été supprimés. Le dossier Hermes, l’association et l’espace de travail sont intacts.",
    maintenanceFailed:
      "La maintenance a échoué. Vérifiez les fichiers de cette installation et sa connexion à l’espace de travail avant de réessayer.",
    recovered: "La version précédente a été rétablie. Relancez la commande pour réessayer.",
    recoveryFailed:
      "La récupération n’a pas pu aboutir. Vérifiez Hermes et la connexion à l’espace de travail, puis lancez repair avec le même nom.",
    unavailable: "Cet ordinateur ne peut pas faire fonctionner de service en arrière-plan.",
    pairing: "Vérification de l’espace de travail et de l’installation d’Hermes",
    failed:
      "Impossible de vérifier la connexion. Vérifiez l’adresse et demandez un nouveau code au propriétaire de l’espace de travail.",
    done: "Hermes est associé. Suivez les vérifications d’accès dans Paramètres > Serveur.",
  },
  help: {
    companion: "Connecter une installation d’Hermes distincte à un espace de travail existant",
    usage: "Utilisation : novogent <command> [options]",
    onboard: "Installer Novogent sur cet ordinateur, ou relancer l’installation",
    doctor: "Vérifier cet ordinateur, Hermes et l’installation sans rien modifier",
    repair: "Retrouver Hermes et corriger ce qui empêche Novogent de le joindre",
    status: "Afficher l’installation et indiquer si elle répond",
    control: "Démarrer, arrêter ou redémarrer le serveur (et son tunnel)",
    logs: "Afficher le journal du serveur ; -f le suit en continu, --tunnel affiche celui du tunnel",
    update:
      "Installer cette version et redémarrer ; met d’abord Hermes à jour si cette version l’exige, ou avec --hermes",
    updateCheck:
      "Essayer la mise à jour sur une copie des données et dire ce qu’elle ferait ; la version en service reste telle quelle",
    rollback: "Revenir à la version installée avant celle-ci",
    connect: "Changer la façon d’accéder à Novogent",
    quick: "Ouvrir une adresse publique temporaire sans compte Cloudflare, jusqu’à Ctrl+C",
    serve: "Lancer le serveur dans ce terminal (c’est ce que fait le service)",
    uninstall:
      "Supprimer les services et les versions installées ; --purge supprime aussi les données",
    backup: "Sauvegarder toute l’installation maintenant, comme le fait une sauvegarde planifiée",
    restore:
      "Remplacer les données de cette installation par une sauvegarde ; demande sa clé de récupération",
    options: "Options :",
    home: "Le dossier de l’installation (~/.novogent par défaut)",
    lang: "La langue de ces messages",
    yes: "Ne rien demander et garder la réponse par défaut à chaque question",
    access: "La façon d’accéder à Novogent, sans poser la question",
    memory: "Préparer ou non le service Honcho de la mémoire dans Docker, sans poser la question",
  },
  system: {
    title: "Cet ordinateur",
    checking: "Vérification de cet ordinateur",
    checked: "Ordinateur vérifié",
    lowMemory:
      "Cet ordinateur a moins de 2 Go de mémoire vive. Les Bots peuvent être lents ou s’arrêter.",
    lowDisk: "Il reste moins de 5 Go libres sur le disque.",
    inContainer:
      "Il semble s’agir d’un conteneur. Dans un conteneur, l’image Novogent (deploy/docker) est plus simple.",
  },
  node: {
    looking: "Recherche du Node qui fera fonctionner le serveur de Novogent",
    hermes: "Node {{version}} fourni par Hermes",
    system: "Node {{version}} sur cet ordinateur ({{path}})",
    installing: "Installation de Node par Hermes",
    installFailed: "Hermes n’a pas pu installer son Node (code de sortie {{code}}).",
    missing:
      "Ni Hermes ni cet ordinateur n’ont Node {{min}} ou une version plus récente, et Hermes n’a pas pu l’installer.",
  },
  report: {
    os: "{{name}} ({{arch}})",
    memory: "Mémoire vive : {{free}} Go libres sur {{total}} Go",
    disk: "Disque : {{free}} Go libres",
    service: "Services en arrière-plan : {{manager}}",
    serviceNone:
      "Aucun gestionnaire de services en arrière-plan ; Novogent ne fonctionne que tant qu’un terminal le garde ouvert",
    linger:
      "Les services du compte {{user}} s’arrêtent à la déconnexion. Pour que Novogent continue de fonctionner, exécutez une fois : sudo loginctl enable-linger {{user}}",
    container: "Fonctionne dans un conteneur",
    root: "Fonctionne avec le compte root. Un compte utilisateur ordinaire est plus sûr pour les Bots.",
    tools: "Outils trouvés : {{tools}}",
    hermesNone: "Hermes n’est pas installé sur cet ordinateur",
    hermesBroken: "ne fonctionne pas : {{error}}",
    hermesMethod: "installé avec {{method}} dans {{dir}}",
    hermesOld: "plus ancien que {{min}}, la première version d’Hermes compatible avec Novogent",
    hermesNoClient:
      "cette installation d’Hermes n’a pas de client de passerelle pour Node ; mettez-la à jour",
    hermesDesktop: "L’appli de bureau d’Hermes est installée : {{path}}",
    hermesContainer: "Un conteneur Hermes est en cours d’exécution : {{name}}",
    homeMissing: "{{path}} n’existe pas encore",
    home: "{{path}}",
    homeProfiles_one: "{{count}} agent : {{names}}",
    homeProfiles_many: "{{count}} d’agents : {{names}}",
    homeProfiles_other: "{{count}} agents : {{names}}",
    homeModel: "Modèle : {{model}} ({{provider}})",
    homeNoModel: "Aucun modèle choisi pour le moment",
    homeGatewayUp: "La passerelle fonctionne (v{{version}})",
    homeGatewayDown: "La passerelle ne fonctionne pas",
    homePluginOn: "Le plugin de Novogent est activé ({{target}})",
    homePluginOff: "Le plugin de Novogent est relié mais désactivé ({{target}})",
    homeBotMode: "Contient déjà les Bots de Novogent",
  },
  hermes: {
    title: "Hermes",
    looking: "Recherche d’Hermes",
    shared:
      "Arrêt : modifier Hermes pourrait interrompre le travail en cours ici : {{names}}. Vérifiez quelles installations partagent Hermes avant de le mettre à jour ou de le réparer.",
    unknown: "une installation locale non identifiée",
    found_one: "{{count}} installation d’Hermes trouvée",
    found_many: "{{count}} d’installations d’Hermes trouvées",
    found_other: "{{count}} installations d’Hermes trouvées",
    oldQuestion:
      "Hermes {{version}} est plus ancien que la version {{min}}. Que voulez-vous faire ?",
    update: "Mettre à jour cette installation d’Hermes",
    install: "Installer une nouvelle copie d’Hermes avec son programme d’installation officiel",
    stop: "S’arrêter là",
    stopHint: "Installez Hermes vous-même, puis relancez l’installation",
    missingQuestion:
      "Cet ordinateur n’a aucune installation d’Hermes utilisable par Novogent. Installer Hermes maintenant ?",
    namedBroken:
      "L’installation d’Hermes choisie pour Novogent ne fonctionne pas ({{bin}} : {{problem}}). Rien n’a été modifié. Réparez-la ou choisissez-en une autre, puis recommencez.",
    namedNoClient:
      "L’installation d’Hermes choisie pour Novogent ({{bin}}) n’a pas de client de passerelle pour Novogent. Rien n’a été modifié. Mettez-la à jour ou choisissez-en une autre, puis recommencez.",
    stopped: "Arrêté. Installez Hermes ({{url}}), puis relancez novogent onboard.",
    stopped_app:
      "Arrêté. Installez Hermes ({{url}}), puis relancez l’installation de Novogent sur cet ordinateur.",
    updating: "Mise à jour d’Hermes avec son propre outil",
    updateFailed: "La mise à jour d’Hermes s’est terminée avec le code {{code}}.",
    installing: "Lancement du programme d’installation d’Hermes ({{url}})",
    installFailed: "Le programme d’installation d’Hermes s’est terminé avec le code {{code}}.",
    installed: "Hermes est installé",
    notSettled:
      "Même après l’installation et la mise à jour, Novogent ne trouve aucune installation d’Hermes utilisable. Consultez novogent doctor.",
    notSettled_app:
      "Même après l’installation et la mise à jour, Novogent ne trouve aucune installation d’Hermes utilisable. Dans le menu, ouvrez Novogent sur cet ordinateur > Vérifier cet ordinateur.",
    preparing: "Préparation d’Hermes pour l’espace de travail",
    prepared: "Hermes est prêt",
  },
  home: {
    title: "Dossiers Hermes",
    question: "Où installer les Bots de l’espace de travail ?",
    separate: "Dans leur propre dossier Hermes (recommandé)",
    separateHint: "{{path}} ; votre propre Hermes ne change pas",
    existing: "Dans votre Hermes",
    existingHint_one: "{{path}} ; {{count}} agent deviendra un Bot",
    existingHint_many: "{{path}} ; {{count}} d’agents deviendront des Bots",
    existingHint_other: "{{path}} ; {{count}} agents deviendront des Bots",
    existingNew: "{{path}}, créé maintenant",
    sharedGateway: "La passerelle de votre Hermes fonctionne ; Novogent l’utilise aussi.",
  },
  workspace: {
    question: "Dossier pour les fichiers et les projets des Bots",
    absolute:
      "Indiquez un chemin complet : il commence par /, ou par une lettre de lecteur sous Windows.",
    inRepository:
      "{{repository}} est un dépôt git. Les Bots qui y travaillent le prendraient pour leur projet.",
  },
  port: {
    invalid: "{{port}} n’est pas un numéro de port (de 1 à 65535).",
    moved: "Le port {{from}} est occupé ; Novogent utilise le port {{to}}.",
    busy: "Un autre programme utilise le port {{port}}.",
  },
  access: {
    question: "Comment accéder à Novogent ?",
    addressUsed:
      "Un autre espace de travail utilise cette adresse. Choisissez un autre nom d’hôte.",
    invalidHostname: "Indiquez un nom d’hôte, par exemple novogent.example.com, sans https://.",
    local: {
      label: "Uniquement depuis cet ordinateur",
      hint: "http://localhost ; vous pourrez ajouter un accès depuis l’extérieur à tout moment dans Paramètres > Accès à distance, ou avec novogent connect",
      hint_app:
        "http://localhost ; vous pourrez ajouter un accès depuis l’extérieur à tout moment dans le menu Novogent sur cet ordinateur",
    },
    lan: {
      label: "Réseau local",
      hint: "Les téléphones du même réseau ouvrent {{address}}",
      none: "Cet ordinateur n’a pas d’adresse sur le réseau local.",
      passkeys:
        "Les navigateurs n’autorisent les clés d’accès et les notifications qu’en HTTPS ou sur localhost. Avec une adresse du réseau local, connectez-vous avec un mot de passe.",
    },
    cloudflare: {
      label: "Cloudflare Tunnel (recommandé pour un accès extérieur)",
      hint: "Une adresse https fixe sur votre domaine, sans port ouvert ; nécessite un compte Cloudflare qui gère ce domaine",
      hostname: "Adresse sur votre domaine",
      downloading: "Téléchargement de cloudflared",
      downloaded: "cloudflared est téléchargé",
      needsLogin:
        "La connexion à Cloudflare nécessite un navigateur. Lancez novogent connect dans un terminal, ou choisissez la méthode avec token (cloudflare-token).",
      loginNote:
        "Une page Cloudflare s’ouvre dans le navigateur : connectez-vous, choisissez le domaine et approuvez. Si aucun navigateur ne s’ouvre, suivez le lien affiché par cloudflared.",
      loginFailed: "La connexion à Cloudflare n’a pas abouti.",
      downloadFailed: "Impossible de télécharger cloudflared.",
      creating: "Configuration du tunnel",
      tunnelFailed: "Impossible de configurer le tunnel.",
      routing: "Redirection de l’adresse vers le tunnel",
      recordExists: "{{host}} pointe déjà ailleurs. Le faire pointer vers ce tunnel ?",
      routeFailed: "Impossible de créer l’enregistrement DNS.",
    },
    cloudflareToken: {
      label: "Cloudflare Tunnel avec un token",
      hint: "Créez le tunnel dans le tableau de bord Cloudflare et collez son token ; aucun navigateur requis ici",
      steps:
        "1. Dans le tableau de bord Cloudflare : Zero Trust > Networks > Tunnels > Create a tunnel (Cloudflared).\n2. Ajoutez un nom d’hôte public (public hostname) et donnez-lui pour service {{service}}\n3. Copiez le token de la commande d’installation affichée (le long texte après --token).",
      token: "Token du tunnel",
      invalid: "Cela ne ressemble pas à un token de tunnel.",
    },
    tailscale: {
      label: "Tailscale (réseau privé)",
      ready: "Vos appareils du tailnet ouvrent https://{{name}}",
      stopped: "Tailscale est installé mais pas connecté. Lancez d’abord tailscale up.",
      missing: "Tailscale n’est pas installé (tailscale.com/download).",
      serving: "Activation de l’adresse du tailnet",
      serveFailed:
        "tailscale serve a échoué. Il faut peut-être activer HTTPS pour le tailnet dans la console d’administration de Tailscale. Sans sudo, Tailscale demande aussi d’exécuter une fois : sudo tailscale set --operator=$USER",
    },
    proxy: {
      address:
        "Adresse IP de l’ordinateur du proxy (Novogent ne se fie qu’à lui pour savoir qui se connecte)",
      invalidAddress: "Indiquez une adresse IP, par exemple 192.168.1.10.",
      label: "Mon propre domaine et proxy inverse",
      hint: "Caddy, nginx, Traefik ou un autre proxy placé devant cet ordinateur",
      url: "Adresse à laquelle on accède à Novogent",
      invalid: "Indiquez une adresse complète, par exemple https://novogent.example.com.",
      remote:
        "Le proxy fonctionne-t-il sur un autre ordinateur ? Dans ce cas, Novogent écoute sur le réseau, et pas seulement sur cet ordinateur.",
      snippet: "Paramètres du proxy (également enregistrés dans {{folder}})",
    },
  },
  app: {
    installing: "Installation de Novogent",
    installed: "Novogent {{folder}} est installé",
  },
  plugin: {
    enabling: "Activation du plugin Hermes de Novogent",
    enabled: "Plugin activé",
    keptFolder: "Dossier du plugin laissé tel quel",
    keptFolderNote:
      "Hermes a déjà son propre dossier plugins/novogent, qui a été laissé tel quel. Supprimez-le, puis recommencez pour utiliser le plugin de cette version.",
    reloading: "Chargement du nouveau plugin dans Hermes",
    reloaded_one: "Hermes utilise le nouveau plugin pour {{count}} Bot",
    reloaded_many: "Hermes utilise le nouveau plugin pour {{count}} de Bots",
    reloaded_other: "Hermes utilise le nouveau plugin pour {{count}} Bots",
    noGateway:
      "La passerelle d’Hermes ne fonctionne pas ; elle chargera le nouveau plugin à son démarrage",
    notReloaded: "Hermes a gardé l’ancien plugin",
    reloadFailed:
      "Hermes garde l’ancien plugin jusqu’au redémarrage de sa passerelle (hermes gateway restart). Bots concernés : {{bots}}.",
    reloadFailed_app:
      "Hermes garde l’ancien plugin jusqu’au redémarrage de sa passerelle, par exemple quand cet ordinateur redémarre. Bots concernés : {{bots}}.",
  },
  gateway: {
    installing: "Configuration de la passerelle d’Hermes comme service",
    installed: "Le service de la passerelle d’Hermes est prêt",
    failed:
      "Impossible de configurer le service de la passerelle d’Hermes ; le serveur de Novogent démarre la passerelle quand il en a besoin",
    stopping: "Arrêt de la passerelle d’Hermes pour les Bots de Novogent",
    stopped: "La passerelle d’Hermes est arrêtée",
    notStopped:
      "La passerelle d’Hermes ne s’est pas arrêtée ; ses Bots continuent de travailler jusqu’à ce qu’elle se termine",
    checking: "Vérification de la connexion entre Novogent et Hermes",
    reachable: "Novogent communique avec Hermes",
    unreachable: "Novogent n’arrive pas à joindre Hermes",
    reasonTitle: "Réponse d’Hermes",
    repairLater:
      "Les Bots ne peuvent pas répondre tant que Novogent n’arrive pas à joindre Hermes. Une fois la cause ci-dessus réglée, novogent repair vérifie et répare la connexion.",
    repairLater_app:
      "Les Bots ne peuvent pas répondre tant que Novogent n’arrive pas à joindre Hermes. Une fois la cause ci-dessus réglée, choisissez dans le menu Novogent sur cet ordinateur > Réparer la connexion à Hermes.",
  },
  service: {
    installing: "Configuration du service en arrière-plan",
    installed: "Service prêt ({{manager}})",
    starting: "Démarrage de Novogent",
    started: "Novogent a démarré",
    unavailable:
      "Cet ordinateur n’a pas de gestionnaire de services en arrière-plan ; démarrez Novogent vous-même.",
    linger:
      "Les services du compte {{user}} s’arrêtent à la déconnexion. Pour que Novogent continue de fonctionner, exécutez une fois : sudo loginctl enable-linger {{user}}",
    lingerOn: "Novogent continue de fonctionner après votre déconnexion",
    runYourself: "Pour démarrer Novogent",
  },
  health: {
    waiting: "En attente de la réponse du serveur",
    up: "Le serveur répond (v{{version}})",
    timeout: "Le serveur n’a pas répondu en 90 secondes",
    failed: "Novogent n’a pas démarré.",
    logsTitle: "Pour en connaître la cause",
  },
  done: {
    title: "Novogent est prêt",
    open: "Ouvrez {{url}}",
    addresses: "Il répond aussi à ces adresses :",
    ownerLink:
      "Créez le compte du propriétaire de l’espace de travail avec ce lien, qui contient le code de configuration :",
    ownerCode: "Code de configuration, si vous saisissez l’adresse vous-même : {{code}}",
    model:
      "L’appli vous demande ensuite de connecter un service de modèles, puis le premier Bot vous attend dans sa discussion.",
    connectLater: "Pour y accéder depuis un téléphone ou de l’extérieur : novogent connect",
    outro: "Terminé.",
  },
  onboard: {
    title: "Novogent {{version}}",
    again:
      "Novogent {{version}} est déjà installé dans {{home}}. Les données de l’espace de travail sont conservées ; seuls vos choix changeront.",
    applying: "Installation",
    stopped: "Installation interrompue.",
  },
  doctor: {
    title: "Vérification de Novogent",
    noInstall: "Novogent n’est pas encore installé dans {{home}} (novogent onboard).",
    noInstall_app: "Novogent n’est pas encore installé dans {{home}}.",
    done: "Vérification terminée ; rien n’a été modifié.",
  },
  status: {
    title: "Installation",
    version: "Version {{version}} ({{root}})",
    address: "Adresse : {{url}}",
    access: "Mode d’accès : {{kind}}",
    workspace: "Dossier de travail : {{path}}",
    hermes: "Hermes : {{bin}}, dossier {{home}}",
    server: "Service du serveur : {{state}}",
    tunnel: "Service du tunnel : {{state}}",
    noService: "Aucun service en arrière-plan ; démarrage manuel",
    up: "Répond (v{{version}})",
    down: "Ne répond pas",
    ownerLink: "Création du compte propriétaire (jusqu’au premier compte) : {{link}}",
    memory: "Mémoire (Honcho) : {{url}}, {{state}}",
    memoryUp: "en service",
    memoryDown: "à l’arrêt",
    memoryUnknown: "Docker ne répond pas",
    kinds: {
      local: "cet ordinateur uniquement",
      lan: "réseau local",
      cloudflare: "Cloudflare Tunnel",
      "cloudflare-token": "Cloudflare Tunnel avec un token",
      tailscale: "Tailscale",
      proxy: "domaine personnel et proxy inverse",
    },
  },
  manage: {
    notInstalled: "Novogent n’est pas installé dans {{home}} (novogent onboard).",
    notInstalled_app: "Novogent n’est pas installé dans {{home}}.",
    noService:
      "Cette installation n’a pas de service en arrière-plan ; lancez-la avec novogent serve.",
    noService_app:
      "Cette installation fonctionne sans service en arrière-plan : l’appli ne peut ni la démarrer ni l’arrêter.",
    started: "Novogent a démarré",
    stopped: "Novogent est arrêté",
    restarted: "Novogent a redémarré",
    restartYourself: "Arrêtez novogent serve, puis relancez-le pour utiliser la nouvelle version.",
    restartYourself_app:
      "Redémarrez Novogent là où il fonctionne pour utiliser la nouvelle version.",
  },
  memory: {
    ask: "Configurer la mémoire sur cet ordinateur ? Novogent télécharge maintenant Honcho, le service de mémoire, dans Docker, et le démarre dès que vous choisissez les modèles de la mémoire dans l’appli.",
    preparing: "Téléchargement du service Honcho de la mémoire (quelques minutes la première fois)",
    prepared: "Le service Honcho de la mémoire est téléchargé",
    turnOn:
      "Pour activer la mémoire, choisissez ses modèles dans l’appli, dans Paramètres > Mémoire, puis Configurer la mémoire.",
    elsewhere:
      "La mémoire repose sur Honcho. Novogent l’installe lui-même sous Linux et macOS ; ici, connectez votre propre serveur Honcho dans l’appli, dans Paramètres > Mémoire.",
    docker: {
      missing:
        "La mémoire repose sur Honcho dans Docker, qui n’est pas installé sur cet ordinateur. Installez Docker avec Compose, puis configurez la mémoire dans l’appli, dans Paramètres > Mémoire.",
      stopped:
        "La mémoire repose sur Honcho dans Docker, qui n’est pas démarré. Démarrez Docker, puis configurez la mémoire dans l’appli, dans Paramètres > Mémoire.",
      denied:
        "La mémoire repose sur Honcho dans Docker, qui refuse ce compte. Ajoutez le compte au groupe docker, puis configurez la mémoire dans l’appli, dans Paramètres > Mémoire.",
    },
    problems: {
      unsupported:
        "Novogent n’installe lui-même le service Honcho de la mémoire que sous Linux et macOS.",
      noDocker: "Docker avec Compose n’est pas installé.",
      dockerStopped: "Docker n’est pas démarré.",
      dockerDenied: "Docker refuse ce compte.",
      portsBusy: "Un autre programme occupe les ports du service Honcho de la mémoire.",
      download:
        "Impossible de télécharger le service Honcho de la mémoire ; réessayez dans l’appli, dans Paramètres > Mémoire.",
      start: "Le service Honcho de la mémoire n’a pas démarré.",
      timeout: "Le service Honcho de la mémoire n’a pas répondu à temps.",
      database: "Impossible de lire la base de données de la mémoire ou d’y écrire.",
    },
    failed:
      "Impossible de préparer le service Honcho de la mémoire ; réessayez dans l’appli, dans Paramètres > Mémoire.",
    updating: "Mise à jour du service Honcho de la mémoire",
    updated: "Le service Honcho de la mémoire est à jour",
    updateFailed: "Le service Honcho de la mémoire n’a pas été mis à jour",
    updateFailedNote:
      "Le service Honcho de la mémoire garde sa version précédente et continue de fonctionner. Vérifiez que Docker est démarré, puis relancez la mise à jour.",
  },
  update: {
    title: "Mise à jour de Novogent",
    done: "Mise à jour terminée.",
    same: "Cette version de Novogent ({{version}}) est déjà installée.",
    older:
      "Ce paquet contient la version {{version}}, plus ancienne que la version installée {{installed}}. Pour revenir en arrière, utilisez novogent rollback.",
    older_app:
      "Cette appli contient la version {{version}}, plus ancienne que la version installée {{installed}}. Pour revenir en arrière, choisissez dans le menu Novogent sur cet ordinateur > Revenir à la version précédente.",
    busy: "Une sauvegarde ou une restauration est en cours. Faites la mise à jour ensuite.",
    checkTitle: "Essai de la mise à jour vers Novogent {{version}}",
    checkInstalled: "Les paquets de la nouvelle version s’installent sans erreur",
    checkBefore: "Avant la mise à jour",
    checkOneWay:
      "Cette mise à jour donne de nouvelles identités aux Bots, et novogent rollback ne peut plus l’annuler une fois qu’elle a réussi. Faites d’abord une copie du disque de cet ordinateur.",
    checkHermes:
      "La mise à jour installe aussi la dernière version d’Hermes, sans retour en arrière possible.",
    checkUntried:
      "L’essai ne permet pas de tester le démarrage de la nouvelle version. Si elle ne démarre pas, la mise à jour rétablit la version actuelle.",
    checkDone:
      "La mise à jour réussit sur une copie de vos données. Rien n’a changé : Novogent {{version}} a continué de fonctionner. Pour l’installer, lancez novogent update.",
    checkFailed:
      "La mise à jour s’arrêterait ici. Rien n’a changé : Novogent {{version}} a continué de fonctionner.",
    diskFilled:
      "Le disque s’est rempli pendant l’enregistrement de la base de données de la mémoire. Libérez de l’espace, puis relancez la mise à jour.",
    noRoom:
      "La mise à jour nécessite {{needed}} d’espace libre sur ce disque, qui n’en a que {{free}}.",
    hermesNeeded:
      "Cette version nécessite Hermes {{min}} ou une version plus récente, et la version {{version}} est installée. Hermes sera mis à jour une fois la nouvelle version essayée sur une copie de vos données.",
    hermesOld:
      "Hermes est toujours en version {{version}}, alors que cette version de Novogent nécessite {{min}} ou une version plus récente. Novogent n’a pas été modifié. Mettez Hermes à jour, puis relancez la mise à jour de Novogent.",
    hermesUntested:
      "Cette version de Novogent n’a pas encore été testée avec Hermes {{version}} ; la plus récente testée est {{tested}}. Paramètres > Serveur indique si une partie de Novogent est touchée.",
    stopping: "Arrêt du serveur",
    stopped: "Serveur arrêté",
    saving: "Enregistrement de la base de données en l’état",
    saved: "Base de données enregistrée dans {{file}}",
    savingMemory: "Enregistrement de la base de données de la mémoire",
    memorySaved: "Base de données de la mémoire enregistrée dans {{file}}",
    memoryNotSaved:
      "Impossible d’enregistrer la base de données de la mémoire : elle garde sa version actuelle pour cette fois.",
    memoryKept:
      "La mémoire garde sa version actuelle, car sa base de données n’a pas pu être enregistrée au préalable.",
    trying: "Essai des modifications de la base de données sur une copie",
    tried_one: "{{count}} modification de la base de données s’applique sans erreur",
    tried_many: "{{count}} de modifications de la base de données s’appliquent sans erreur",
    tried_other: "{{count}} modifications de la base de données s’appliquent sans erreur",
    noChanges: "Cette version ne change rien à la base de données",
    transferring: "Vérification des identités des Bots et des données de l’espace de travail",
    transferred: "Données de l’espace de travail et identités des Bots vérifiées",
    incompatible:
      "Cette version ne peut pas ouvrir tous les espaces de travail. Choisissez-en une qui les prend en charge.",
    protected:
      "Cette installation contient d’autres espaces de travail. Désinstallez-la sans supprimer leurs données.",
    savedTransfer:
      "Il existe déjà une ancienne base de données pour cette version. Ses fichiers de récupération ont été conservés.",
    uncertain:
      "Certaines données n’ont pas pu être vérifiées. Utilisez l’installation d’Hermes, l’historique des Bots et l’espace de travail d’origine.",
    unverified: {
      home: "{{subject}} ne correspond pas à la configuration d’origine de cette installation. Remettez en place le dossier Hermes, le lien du plugin et le dossier de travail d’origine, puis relancez la mise à jour.",
      renamed:
        "Le Bot {{subject}} portait un autre nom auparavant : impossible de distinguer ses anciennes données de celles d’un autre Bot.",
      older:
        "{{subject}} est plus ancien que le Bot de ce nom et appartient peut-être à un Bot précédent. Un dossier Hermes copié ou restauré paraît lui aussi plus récent que ses données.",
      history:
        "Les actions enregistrées pour le Bot {{subject}} se trouvent dans l’historique d’un autre Bot et appartiennent peut-être à celui-ci.",
      folder:
        "{{subject}} est un lien. Mettez le dossier lui-même à cet endroit, puis relancez la mise à jour.",
      database: "La base de données ne provient pas d’une version publiée ({{subject}}).",
      record: "Impossible de lire cet enregistrement : {{subject}}.",
      changed: "{{subject}} a changé pendant la mise à jour. Relancez-la.",
    },
    deletedBots:
      "Les données et les fichiers des Bots supprimés ont été conservés sous leur propre identité : {{names}}.",
    severalPeople:
      "Chaque personne a maintenant ses propres discussions. Le premier propriétaire garde celles qui existent déjà, et tous les autres comptes peuvent discuter avec tous les Bots et leur confier du travail. Vous pouvez modifier cela dans Paramètres > Personnes.",
    unclaimed_one:
      "Rien n’indique qui a créé {{count}} routine ou carte, qui se limite donc à la lecture pour le moment. Ouvrez-la et enregistrez-la pour qu’elle agisse en votre nom.",
    unclaimed_many:
      "Rien n’indique qui a créé {{count}} de routines et de cartes, qui se limitent donc à la lecture pour le moment. Ouvrez chacune d’elles et enregistrez-la pour qu’elle agisse en votre nom.",
    unclaimed_other:
      "Rien n’indique qui a créé {{count}} routines et cartes, qui se limitent donc à la lecture pour le moment. Ouvrez chacune d’elles et enregistrez-la pour qu’elle agisse en votre nom.",
    trialFailed: "Les modifications de la base de données ont échoué sur la copie",
    stoppedBy: "Ce qui a arrêté la mise à jour",
    unchanged:
      "Rien n’a changé : Novogent {{version}} fonctionne à nouveau, avec ses données intactes.",
    stillDown:
      "Rien n’a changé, mais Novogent {{version}} n’a pas répondu à son redémarrage. Consultez novogent logs pour en connaître la cause.",
    stillDown_app:
      "Rien n’a changé, mais Novogent {{version}} n’a pas répondu à son redémarrage. Pour en connaître la cause, ouvrez dans le menu Novogent sur cet ordinateur > Journal du serveur.",
    waiting: "En attente de la réponse de Novogent {{version}}",
    noAnswer: "Novogent {{version}} n’a pas répondu",
    didNotStart: "Novogent {{version}} n’a pas démarré.",
    serverOutput: "Dernières lignes du journal du serveur :",
    reverting: "Retour à la version {{version}}, avec la base de données d’avant la mise à jour",
    reverted:
      "Novogent {{version}} fonctionne à nouveau, avec ses données d’avant la mise à jour. La mise à jour n’a pas été appliquée.",
    revertFailed:
      "Novogent {{version}} n’a pas démarré non plus. La base de données d’avant la mise à jour se trouve dans {{file}}. Consultez novogent logs pour en connaître la cause.",
    revertFailed_app:
      "Novogent {{version}} n’a pas démarré non plus. La base de données d’avant la mise à jour se trouve dans {{file}}. Pour en connaître la cause, ouvrez dans le menu Novogent sur cet ordinateur > Journal du serveur.",
    cannotRevert:
      "Il n’y a pas de version antérieure à rétablir. Consultez novogent logs pour connaître la cause du problème.",
    cannotRevert_app:
      "Il n’y a pas de version antérieure à rétablir. Pour connaître la cause du problème, ouvrez dans le menu Novogent sur cet ordinateur > Journal du serveur.",
  },
  connect: {
    title: "Accès à Novogent",
    address: "La nouvelle adresse",
    done: "Novogent est accessible à l’adresse {{url}}.",
  },
  quick: {
    starting: "Ouverture d’une adresse temporaire",
    ready: "Adresse temporaire (jusqu’à Ctrl+C)",
    temporary:
      "Toute personne qui a cette adresse peut ouvrir la page de connexion. Elle change à chaque lancement ; pour une adresse fixe, utilisez novogent connect.",
    closed: "L’adresse temporaire est fermée.",
  },
  backup: {
    title: "Sauvegarde de Novogent",
    off: "Les sauvegardes n’ont pas encore de clé de récupération. Activez-les dans l’appli, dans Paramètres > Sauvegardes ; la clé ne s’affiche qu’une fois.",
    steps: {
      hermes:
        "Sauvegarde d’Hermes : tous les Bots, leurs conversations, leur mémoire, leurs compétences, leurs routines et leurs connexions aux comptes",
      database: "Sauvegarde de la base de données et des secrets de Novogent",
      memory: "Sauvegarde de la base de données de la mémoire",
      archive:
        "Chiffrement de la sauvegarde avec la clé de récupération, dossier de travail compris",
      folder: "Copie dans le dossier de sauvegarde",
      s3: "Envoi vers le stockage",
    },
    problems: {
      off: "Les sauvegardes n’ont pas encore de clé de récupération.",
      notInstalled: "Novogent n’est pas installé ici.",
      busy: "Une autre sauvegarde ou restauration est en cours.",
      hermes: "Hermes n’a pas pu se sauvegarder.",
      database: "Impossible de lire la base de données de Novogent.",
      archive:
        "Impossible d’écrire le fichier de sauvegarde. Vérifiez l’espace libre sur le disque.",
    },
    done: "Sauvegarde terminée : {{file}} ({{size}})",
    missingMachines:
      "Il manque à cette sauvegarde les données d’au moins une installation d’Hermes. Vérifiez leur connexion dans Paramètres > Serveur, puis refaites une sauvegarde.",
    missingMemory:
      "La base de données de la mémoire n’est pas dans cette sauvegarde : son service Honcho était à l’arrêt.",
    missingHermesFiles:
      "Hermes a laissé de côté certains de ses fichiers ; les autres sont dans la sauvegarde.",
    folderFailed: "La copie dans le dossier de sauvegarde a échoué.",
    s3Failed: "L’envoi vers le stockage a échoué.",
  },
  restore: {
    title: "Restauration d’une sauvegarde",
    noFile: "Aucun fichier à l’emplacement {{file}}.",
    askKey: "Clé de récupération de la sauvegarde",
    notAKey: "Une clé de récupération commence par AGE-SECRET-KEY-PQ-1.",
    fetching: "Téléchargement de la sauvegarde depuis le stockage",
    opening: "Ouverture de la sauvegarde",
    opened: "Sauvegarde ouverte ({{date}})",
    wrongKey: "Cette clé de récupération n’ouvre pas la sauvegarde.",
    notABackup: "Ce fichier n’est pas une sauvegarde de Novogent, ou il est endommagé.",
    summaryTitle: "Contenu de la sauvegarde",
    summary: "Date : {{date}}. Faite par Novogent {{novogent}}, avec Hermes {{hermes}}.",
    summaryMemory: "Elle contient la base de données de la mémoire.",
    summaryNoMemory: "Elle ne contient pas la base de données de la mémoire.",
    undoPoint: "Sauvegarde préalable de cette installation, pour pouvoir annuler la restauration",
    undoPointMade: "Cette installation est sauvegardée dans {{file}}",
    stopping: "Arrêt de Novogent et de ses Bots",
    steps: {
      hermes:
        "Restauration d’Hermes : tous les Bots, leurs conversations, leur mémoire et leurs connexions aux comptes",
      database: "Restauration de la base de données et du secret de Novogent",
      workspace: "Restauration du dossier de travail",
      memory: "Restauration de la base de données de la mémoire et démarrage de son service Honcho",
    },
    hermesNote: "Hermes a laissé de côté certains fichiers :",
    hermesRefused:
      "Hermes a refusé la sauvegarde et n’a rien restauré. Cette installation n’a pas changé.",
    unchanged: "Novogent fonctionne à nouveau comme avant.",
    startYourself: "Redémarrez Novogent : cette installation n’a pas de service pour le faire.",
    workspaceAside: "Le dossier de travail qui se trouvait ici est maintenant {{folder}}.",
    memoryFailed:
      "Impossible de restaurer le service Honcho de la mémoire : {{problem}} Les Bots n’auront pas accès à la mémoire tant qu’il ne fonctionnera pas.",
    done: "Restauration terminée. Pour l’annuler, restaurez {{file}} avec la même clé de récupération.",
    failed: "La restauration s’est arrêtée avant la fin.",
    undo: "Une partie de la sauvegarde est en place. Pour revenir en arrière, restaurez {{file}} avec la même clé de récupération.",
  },
  rollback: {
    incompatible:
      "Cette version ne sait pas lire les ID des Bots de l’espace de travail. Restaurez la version antérieure avec sa propre base de données et ses dossiers de travail.",
    none: "Il n’y a pas de version antérieure à rétablir.",
    done: "Retour à la version {{folder}} terminé.",
  },
  repair: {
    title: "Réparation de la connexion entre Novogent et Hermes",
    noVersion:
      "Cette installation n’a aucune version en place à réparer ; lancez novogent onboard pour la réinstaller.",
    noVersion_app:
      "Cette installation n’a aucune version en place à réparer ; pour la réinstaller, choisissez dans le menu Novogent sur cet ordinateur > Relancer l’installation.",
    moved: "Novogent utilise maintenant Hermes depuis {{to}} (auparavant {{from}})",
    gateway: "Mise à jour du service de la passerelle d’Hermes",
    gatewayStarted: "Le service de la passerelle d’Hermes est à jour et fonctionne",
    gatewayFailed: "Le service de la passerelle d’Hermes n’a pas démarré",
    noGatewayService:
      "Ce dossier Hermes n’a pas de service de passerelle ; c’est le serveur de Novogent qui démarre la passerelle",
    done: "Réparation terminée : Novogent communique avec Hermes.",
    notDone:
      "Novogent n’arrive toujours pas à joindre Hermes ; la réponse d’Hermes ci-dessus en donne la cause.",
    stopped: "Réparation interrompue.",
  },
  uninstall: {
    purgeQuestion:
      "Supprimer {{home}}, avec la base de données de l’espace de travail, son secret et le dossier Hermes de Novogent ? Cette action est irréversible.",
    keptData:
      "Novogent est désinstallé. Les données de l’espace de travail restent dans {{home}} ; novogent onboard les retrouvera.",
    keptData_app:
      "Novogent est désinstallé. Les données de l’espace de travail restent dans {{home}} ; une nouvelle installation de Novogent sur cet ordinateur les retrouvera.",
    purged: "Novogent et toutes ses données ont été supprimés.",
  },
};
