import type { Translated } from "../../translation";

export const common: Translated = {
  retry: "Réessayer",
  loadFailed: "Une partie de cette page ne s’est pas chargée.",
  loading: "Chargement…",
  refreshing: "Rechargement de la page…",
  back: "Retour",
  close: "Fermer",
  fullScreen: "Plein écran",
  search: "Rechercher",
  noMatch: "Aucun résultat pour « {{query}} »",
  serverDays: "Ici, les jours suivent l’heure du serveur ({{zone}}).",
  colour: {
    system: "Ouvrir le sélecteur de couleurs",
    label: "Couleur personnalisée, en hex ou rgb",
    placeholder: "Personnalisée, comme #0ea5e9",
    invalid: "Écrivez une couleur comme #0ea5e9 ou rgb(14, 165, 233).",
  },
  time: {
    hour: "Heure",
    minute: "Minute",
    half: "AM ou PM",
  },
  date: {
    previousMonth: "Mois précédent",
    nextMonth: "Mois suivant",
  },
};
