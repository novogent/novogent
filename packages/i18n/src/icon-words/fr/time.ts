import type { Translated } from "../../translation";

export const time: Translated = {
  name: "Temps et calendrier",
  icons: {
    calendar: "Calendrier, date, jour, mois, rendez-vous, événement, agenda",
    "calendar-1":
      "Calendrier avec le chiffre 1, premier jour, aujourd’hui, premier du mois, un seul jour",
    "calendar-arrow-down":
      "Calendrier avec flèche vers le bas, télécharger le calendrier, trier par date, agenda",
    "calendar-arrow-left":
      "Calendrier avec flèche vers la gauche, avancer un rendez-vous, précédent, passé, plus tôt",
    "calendar-arrow-right":
      "Calendrier avec flèche vers la droite, reporter, suivant, à venir, plus tard",
    "calendar-arrow-up":
      "Calendrier avec flèche vers le haut, importer un calendrier, trier par date, agenda",
    "calendar-check":
      "Calendrier avec coche, rendez-vous confirmé, planifié, date fixée, aujourd’hui",
    "calendar-check-2":
      "Calendrier avec coche dans le coin, rendez-vous confirmé, planifié, date fixée",
    "calendar-chevrons-left":
      "Calendrier avec double chevron vers la gauche, mois précédent, revenir en arrière, passé",
    "calendar-chevrons-right":
      "Calendrier avec double chevron vers la droite, mois suivant, avancer, à venir",
    "calendar-clock": "Calendrier avec horloge, rendez-vous, planification, échéance, horaire",
    "calendar-cog":
      "Calendrier avec engrenage, paramètres du calendrier, gérer les événements, planification",
    "calendar-days": "Calendrier avec jours, semaine, semainier, agenda, planning",
    "calendar-fold": "Calendrier au coin plié, date, agenda, éphéméride, page",
    "calendar-heart": "Calendrier avec cœur, anniversaire, Saint-Valentin, mariage, jour spécial",
    "calendar-minus":
      "Calendrier avec moins, supprimer un événement, annuler un rendez-vous, retirer une date",
    "calendar-minus-2":
      "Calendrier avec moins au centre, supprimer un événement, annuler un rendez-vous, retirer une date",
    "calendar-off": "Calendrier barré, congé, vacances, absent, indisponible, aucun événement",
    "calendar-plus":
      "Calendrier avec plus, nouvel événement, prendre rendez-vous, ajouter une date",
    "calendar-plus-2":
      "Calendrier avec plus au centre, nouvel événement, prendre rendez-vous, ajouter une date",
    "calendar-range": "Calendrier avec plage de dates, période, intervalle, durée, semaine, congés",
    "calendar-rss": "Calendrier avec flux RSS, s’abonner, flux d’événements, suivre, agenda public",
    "calendar-search": "Calendrier avec loupe, chercher un événement, trouver une date, jour libre",
    "calendar-sync":
      "Calendrier avec flèches de synchronisation, synchroniser, récurrent, actualiser, sauvegarde",
    "calendar-x": "Calendrier avec croix, annulé, jour complet, événement annulé, occupé",
    "calendar-x-2":
      "Calendrier avec croix dans le coin, annulé, événement annulé, rendez-vous supprimé",
    calendars: "Calendriers, dates, événements, mois, agendas",
    "clipboard-clock":
      "Presse-papiers avec horloge, feuille de temps, pointage, journal, rendez-vous",
    clock: "Horloge, heure, temps, durée, horaires, montre",
    "clock-1": "Horloge à une heure, 01:00, 13:00, 1h, 13h",
    "clock-10": "Horloge à dix heures, 10:00, 22:00, 10h, 22h",
    "clock-11": "Horloge à onze heures, 11:00, 23:00, 11h, 23h",
    "clock-12": "Horloge à douze heures, midi, minuit, 12:00, 00:00, 12h",
    "clock-2": "Horloge à deux heures, 02:00, 14:00, 2h, 14h",
    "clock-3": "Horloge à trois heures, 03:00, 15:00, 3h, 15h",
    "clock-4": "Horloge à quatre heures, 04:00, 16:00, 4h, 16h",
    "clock-5": "Horloge à cinq heures, 05:00, 17:00, 5h, 17h",
    "clock-6": "Horloge à six heures, 06:00, 18:00, 6h, 18h",
    "clock-7": "Horloge à sept heures, 07:00, 19:00, 7h, 19h",
    "clock-8": "Horloge à huit heures, 08:00, 20:00, 8h, 20h",
    "clock-9": "Horloge à neuf heures, 09:00, 21:00, 9h, 21h",
    "clock-arrow-down":
      "Horloge avec flèche vers le bas, réduire la durée, trier, temps, moins de temps",
    "clock-arrow-left":
      "Horloge avec flèche vers la gauche, heure précédente, revenir en arrière, plus tôt",
    "clock-arrow-right":
      "Horloge avec flèche vers la droite, heure suivante, reporter, plus tard, avancer",
    "clock-arrow-up": "Horloge avec flèche vers le haut, prolonger, trier, temps, plus de temps",
    "clock-check": "Horloge avec coche, à l’heure, dans les temps, délai respecté, c’est l’heure",
    "clock-exclamation-point":
      "Horloge avec point d’exclamation, en retard, urgent, dernière minute, alerte",
    "clock-fading": "Horloge estompée, attente, temps écoulé, temps qui passe, bientôt fini",
    "clock-plus":
      "Horloge avec plus, ajouter du temps, heures supplémentaires, délai supplémentaire",
    "clock-x": "Horloge avec croix, expiré, délai dépassé, en retard, annulé, session expirée",
    "file-clock": "Fichier avec horloge, historique, document en attente, journal, version",
    "folder-clock": "Dossier avec horloge, historique, en attente, documents récents",
    hourglass: "Sablier, attendre, patienter, temps, durée, chargement",
    "hourglass-cog": "Sablier avec engrenage, compte à rebours, délai, traitement en cours",
    "list-clock": "Liste avec horloge, historique, journal, activité récente, programme",
    metronome: "Métronome, musique, tempo, rythme, répétition",
    "rotate-ccw-clock":
      "Historique, versions précédentes, revenir en arrière, remonter le temps, activité récente",
    "rotate-cw-clock":
      "Horloge avec flèche circulaire, actualiser, renouveler, mise à jour, révision",
    "rotate-cw-fading-clock":
      "Horloge estompée avec flèche circulaire, en attente, chargement, durée, patienter",
    timeline: "Chronologie, frise chronologique, historique, étapes, parcours",
    timer: "Chronomètre, minuteur, durée, compte à rebours, sport",
    "timer-off": "Chronomètre barré, sans limite de temps, minuteur désactivé, durée illimitée",
    "timer-reset":
      "Chronomètre avec flèche de retour, remettre à zéro, réinitialiser, minuteur, recommencer",
    watch: "Montre, montre connectée, bracelet, heure, accessoire",
  },
};
