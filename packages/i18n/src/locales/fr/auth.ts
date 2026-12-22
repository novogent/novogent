import type { Translated } from "../../translation";

export const auth: Translated = {
  signIn: "Se connecter",
  signOut: "Se déconnecter",
  welcomeBack: "Bon retour",
  signInHint:
    "Première visite ? Demandez un lien d’invitation à la personne qui a installé Novogent.",
  ownerTitle: "Configurer Novogent",
  ownerIntro:
    "Vous êtes la première personne ici. Vous pouvez gérer cet espace de travail et inviter d’autres personnes.",
  ownerCode: "Code de configuration",
  ownerCodeHint:
    "Le code affiché à la fin de l’installation, ou NOVOGENT_OWNER_CODE dans un conteneur.",
  ownerCodeMissing: "Saisissez le code de configuration",
  invitedTitle: "Vous avez reçu une invitation",
  invitedIntro: "Créez un compte pour travailler avec les Bots de cet espace de travail.",
  createAccount: "Créer un compte",
  toSignIn: "Aller à la page de connexion",
  unreachable: "Novogent est injoignable pour le moment.",
  name: "Nom",
  email: "Adresse e-mail",
  password: "Mot de passe",
  submitting: "Un instant…",
  invalidEmail: "Saisissez une adresse e-mail valide",
  shortName: "Saisissez au moins 2 caractères",
  shortPassword: "Saisissez au moins 8 caractères",
  signInWithPasskey: "Se connecter avec une clé d’accès",
  signInWithPassword: "Se connecter avec un mot de passe",
  orPassword: "Ou avec votre adresse e-mail et votre mot de passe",
  passkeyWaiting: "En attente de votre clé d’accès…",
  createAccountWithPasskey: "Créer un compte avec une clé d’accès",
  createAccountWithPassword: "Créer un compte avec un mot de passe",
  usePasswordInstead: "Utiliser plutôt un mot de passe",
  usePasskeyInstead: "Utiliser plutôt une clé d’accès",
  passkeyNotHere:
    "Les clés d’accès ne fonctionnent pas à cette adresse : ce compte utilise donc un mot de passe.",
};
