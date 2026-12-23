import type { Translated } from "../../translation";

export const security: Translated = {
  title: "Kirjautuminen ja tietoturva",
  loadFailed: "Tietoja ei voitu ladata. Yritä uudelleen.",
  confirm: {
    title: "Vahvista, että se olet sinä",
    body: "Kirjaudu turvallisuutesi vuoksi uudelleen, ennen kuin jatkat.",
    passkey: "Vahvista pääsyavaimella",
    password: "Salasana",
    submit: "Vahvista salasanalla",
    working: "Tarkistetaan…",
  },
  passkeys: {
    title: "Pääsyavaimet",
    footer:
      "Pääsyavaimella kirjaudut sormenjäljellä, kasvoilla tai laitteen PIN-koodilla. Se toimii tämän työtilan pääosoitteessa.",
    unnamed: "Pääsyavain",
    added: "Lisätty: {{date}}",
    empty: "Ei vielä pääsyavaimia",
    add: "Lisää pääsyavain",
    adding: "Odotetaan pääsyavaintasi…",
    remove: "Poista",
    lastWayIn: "Lisää salasana tai toinen pääsyavain, ennen kuin poistat ainoan pääsyavaimesi.",
    notHere: "Pääsyavaimet eivät toimi tässä ikkunassa tai tässä osoitteessa.",
  },
  password: {
    title: "Salasana",
    footer:
      "Käytä salasanaa siellä, missä pääsyavaimet eivät toimi, esimerkiksi työpöytäsovelluksessa.",
    isSet: "Asetettu",
    none: "Ei salasanaa",
    setUp: "Aseta varasalasana",
    change: "Vaihda salasana",
    current: "Nykyinen salasana",
    new: "Uusi salasana",
    save: "Tallenna salasana",
    saving: "Tallennetaan…",
    saved: "Salasana tallennettu.",
    changed: "Salasana vaihdettu. Muut laitteesi on kirjattu ulos.",
    cancel: "Peruuta",
  },
  devices: {
    title: "Laitteet",
    footer:
      "Kun kirjaat laitteen ulos, sen kirjautuminen päättyy. Laitteella voi kirjautua uudelleen.",
    thisDevice: "Tämä laite",
    lastActive: "Viimeksi käytössä: {{time}}",
    desktop: "Novogentin työpöytäsovellus",
    unknown: "Tuntematon laite",
    signOut: "Kirjaa ulos",
    signOutOthers: "Kirjaa ulos kaikki muut laitteet",
  },
};
