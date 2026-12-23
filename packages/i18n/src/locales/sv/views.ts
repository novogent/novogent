import type { Translated } from "../../translation";

export const views: Translated = {
  title: "Vyer",
  intro:
    "Sidor som dina Botar har registrerat för att alltid visa en viss sorts resultat på samma sätt. Ett svar sparar bara sina egna siffror, så det ser ut som när det skrevs även om vyn ändras senare.",
  rowDetail: "Så visar Botar resultat som återkommer",
  count_one: "{{count}} vy",
  count_other: "{{count}} vyer",
  empty:
    "Inga vyer än. Be en Bot att alltid visa ett resultat på ett visst sätt, till exempel annonsresultat per kampanj, så registrerar den vyn här.",
  loadError: "Det gick inte att ladda vyerna.",
  sample: "Med exempeldata",
  name: "Namn i svar",
  fields: "Data som vyn läser",
  by: "Registrerad av {{name}}",
  changed: "Ändrad {{when}}",
  someone: "någon",
  remove: "Ta bort",
  removed: "{{view}} har tagits bort. Svar som redan använder vyn behåller den.",
  removeFailed: "Det gick inte att ta bort vyn.",
  recentChanges: "Senaste ändringarna av vyer",
  ready: {
    title: "Färdiga vyer",
    note: "Lägg till en, så kan alla Botar visa sina resultat med den.",
    add: "Lägg till",
    added: "{{view}} har lagts till. Nu kan alla Botar använda vyn.",
    addFailed: "Det gick inte att lägga till {{view}}. Försök igen.",
  },
};
