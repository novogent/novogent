import type { Translated } from "../../translation";

export const desktopSignIn: Translated = {
  withBrowser: "Se connecter avec le navigateur",
  withBrowserHint: "Votre navigateur peut utiliser votre clé d’accès.",
  starting: "Ouverture du navigateur…",
  waitingTitle: "Continuez dans votre navigateur",
  waitingBody:
    "Connectez-vous et approuvez ce code. La connexion se fera ensuite toute seule dans cette fenêtre.",
  code: "Code",
  openAgain: "Rouvrir le navigateur",
  cancel: "Annuler",
  denied: "La connexion a été refusée dans le navigateur.",
  expired: "Le code a expiré avant d’être approuvé.",
  failed: "La connexion n’a pas pu démarrer. Vérifiez votre réseau, puis réessayez.",
  tryAgain: "Réessayer",
  approval: {
    title: "Connexion à l’appli de bureau",
    signInFirst:
      "Connectez-vous d’abord ici. Approuvez ensuite le code affiché par l’appli de bureau.",
    body: "L’appli de bureau Novogent demande à se connecter au compte {{name}}. N’approuvez que si elle affiche ce même code en ce moment.",
    approve: "Approuver",
    deny: "Refuser",
    working: "Enregistrement…",
    approved: "L’appli de bureau est connectée. Vous pouvez fermer cette page.",
    denied: "Connexion refusée. L’appli de bureau reste déconnectée.",
    invalid: "Ce code ne fonctionne pas. Recommencez dans l’appli de bureau.",
    expired: "Ce code a expiré. Recommencez dans l’appli de bureau.",
    used: "Ce code a déjà servi. Recommencez dans l’appli de bureau si besoin.",
    enterCode: "Code affiché par l’appli de bureau",
    continue: "Continuer",
    loadFailed: "Impossible de vérifier le code. Réessayez.",
  },
};
