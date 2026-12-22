import type { Translated } from "../../translation";

export const errors: Translated = {
  signUpClosed:
    "Il faut une invitation pour créer un compte. Demandez un lien à la personne qui a installé Novogent.",
  invitationInvalid:
    "Ce lien d’invitation ne fonctionne pas. Vérifiez que vous l’avez copié en entier, ou demandez-en un nouveau.",
  invitationExpired: "Cette invitation a expiré. Demandez un nouveau lien.",
  invitationUsed: "Cette invitation a déjà servi. Demandez un nouveau lien.",
  invitationRevoked: "Cette invitation a été annulée. Demandez un nouveau lien.",
  ownerCodeInvalid:
    "Code de configuration incorrect. Utilisez celui qui s’affiche à la fin de l’installation.",
  invitationNotPending: "Cette invitation ne peut plus être annulée.",
  wrongCredentials: "Adresse e-mail ou mot de passe incorrect.",
  emailTaken: "Un compte existe déjà avec cette adresse e-mail. Connectez-vous.",
  passwordTooShort: "Ce mot de passe est trop court.",
  passwordTooLong: "Ce mot de passe est trop long.",
  wrongPassword: "Mot de passe incorrect.",
  passwordAlreadySet: "Ce compte a déjà un mot de passe. Rechargez la page pour le modifier.",
  passkeyCancelled: "La demande de clé d’accès a été fermée. Réessayez quand vous voulez.",
  passkeyWrongAddress:
    "Les clés d’accès fonctionnent à l’adresse principale de cet espace de travail. Ouvrez-y Novogent ou utilisez votre mot de passe.",
  passkeyExists: "Cet appareil a déjà une clé d’accès pour ce compte.",
  passkeyNotRecognized:
    "Cette clé d’accès n’est plus enregistrée ici. Connectez-vous avec votre mot de passe, puis ajoutez-en une nouvelle.",
  passkeyUnsupported:
    "Cet appareil ne peut pas enregistrer de clé d’accès. Utilisez un mot de passe.",
  signUpExpired: "L’inscription a pris trop de temps et a expiré. Recommencez.",
  sessionNotFresh: "Par sécurité, reconnectez-vous avant d’ajouter une clé d’accès.",
  forbidden: "Seule la personne qui a installé Novogent peut faire cela.",
  unknown: "Un problème est survenu. Réessayez.",
  page: "Impossible d’ouvrir cette page.",
  pageUpdated: "Novogent a été mis à jour. Chargement de la nouvelle version…",
  pageRetry: "Recharger",
};
