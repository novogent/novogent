import type { Translated } from "../../translation";

export const call: Translated = {
  start: "Κλήση",
  startLabel: "Κλήση προς {{name}}",
  heading: "Κλήση με {{name}}",
  back: "Πίσω στην κλήση",
  onCall: "Σε κλήση",
  status: {
    connecting: "Σύνδεση…",
    listening: "Σας ακούει",
    transcribing: "Σκέφτεται",
    thinking: "Σκέφτεται",
    speaking: "Μιλάει",
    waiting: "{{name}} σας περιμένει στην οθόνη",
    ended: "Η κλήση τερματίστηκε",
    muted: "Σε σίγαση",
  },
  you: "Εσείς",
  spokenMark: "Ειπώθηκε σε κλήση",
  doneTalking: "Τελείωσα",
  mute: "Σίγαση",
  typeInstead: "Συνέχεια με πληκτρολόγηση",
  end: "Τερματισμός κλήσης",
  openChat: "Άνοιγμα συνομιλίας",
  tryAgain: "Δοκιμάστε ξανά",
  chooseVoice: "Επιλογή φωνής",
  turnByTurn: "Ομιλία με τη σειρά",
  problems: {
    notSetUp:
      "{{name}} δεν μπορεί ακόμα να ακούσει ούτε να μιλήσει. Επιλέξτε μια φωνή για να μιλήσετε.",
    notHeard: "Δεν ακούστηκε καθαρά. Πείτε το ξανά.",
    notSent: "Αυτό δεν έφτασε στο Bot {{name}}. Πείτε το ξανά.",
    notSpoken: "Η απάντηση δεν ακούστηκε. Θα τη βρείτε γραμμένη στη συνομιλία.",
    replyFailed: "{{name}} δεν μπόρεσε να απαντήσει. Πείτε το ξανά ή τερματίστε την κλήση.",
    liveFailed: "Η ζωντανή φωνή του Bot {{name}} σταμάτησε. Δοκιμάστε ξανά ή μιλήστε με τη σειρά.",
  },
};
