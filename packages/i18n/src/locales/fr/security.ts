import type { Translated } from "../../translation";

export const security: Translated = {
  title: "Connexion et sécurité",
  loadFailed: "Le chargement a échoué. Réessayez.",
  confirm: {
    title: "Confirmez votre identité",
    body: "Par sécurité, reconnectez-vous avant de continuer.",
    passkey: "Confirmer avec une clé d’accès",
    password: "Mot de passe",
    submit: "Confirmer avec le mot de passe",
    working: "Vérification…",
  },
  passkeys: {
    title: "Clés d’accès",
    footer:
      "Une clé d’accès vous connecte avec votre empreinte, votre visage ou le code PIN de l’appareil. Elle fonctionne à l’adresse principale de cet espace de travail.",
    unnamed: "Clé d’accès",
    added: "Ajout : {{date}}",
    empty: "Aucune clé d’accès pour le moment",
    add: "Ajouter une clé d’accès",
    adding: "En attente de votre clé d’accès…",
    remove: "Supprimer",
    lastWayIn:
      "Ajoutez un mot de passe ou une autre clé d’accès avant de supprimer la seule que vous avez.",
    notHere: "Les clés d’accès ne fonctionnent pas dans cette fenêtre ou à cette adresse.",
  },
  password: {
    title: "Mot de passe",
    footer:
      "Servez-vous de votre mot de passe là où les clés d’accès ne fonctionnent pas, comme dans l’appli de bureau.",
    isSet: "Défini",
    none: "Aucun",
    setUp: "Définir un mot de passe de secours",
    change: "Changer de mot de passe",
    current: "Mot de passe actuel",
    new: "Nouveau mot de passe",
    save: "Enregistrer le mot de passe",
    saving: "Enregistrement…",
    saved: "Mot de passe enregistré.",
    changed: "Mot de passe modifié. Vos autres appareils ont été déconnectés.",
    cancel: "Annuler",
  },
  devices: {
    title: "Appareils",
    footer:
      "Déconnecter un appareil met fin à la session ouverte dessus. Il pourra se reconnecter.",
    thisDevice: "Cet appareil",
    lastActive: "Dernière activité : {{time}}",
    desktop: "Appli de bureau Novogent",
    unknown: "Appareil inconnu",
    signOut: "Déconnecter",
    signOutOthers: "Déconnecter tous les autres appareils",
  },
};
