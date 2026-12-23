import type { Translated } from "../../translation";

export const errors: Translated = {
  signUpClosed: "Uuteen tiliin tarvitaan kutsu. Pyydä linkki Novogentin asentajalta.",
  invitationInvalid: "Kutsulinkki ei toimi. Tarkista, että kopioit sen kokonaan, tai pyydä uusi.",
  invitationExpired: "Kutsu on vanhentunut. Pyydä uusi linkki.",
  invitationUsed: "Kutsu on jo käytetty. Pyydä uusi linkki.",
  invitationRevoked: "Kutsu on peruttu. Pyydä uusi linkki.",
  ownerCodeInvalid: "Käyttöönottokoodi ei täsmää. Käytä koodia, jonka sait asennuksen lopussa.",
  invitationNotPending: "Tätä kutsua ei voi enää perua.",
  wrongCredentials: "Sähköpostiosoite ja salasana eivät täsmää.",
  emailTaken: "Tällä sähköpostiosoitteella on jo tili. Kirjaudu sisään.",
  passwordTooShort: "Salasana on liian lyhyt.",
  passwordTooLong: "Salasana on liian pitkä.",
  wrongPassword: "Salasana on väärä.",
  passwordAlreadySet: "Tilillä on jo salasana. Voit vaihtaa sen, kun lataat sivun uudelleen.",
  passkeyCancelled: "Pääsyavaimen ikkuna suljettiin. Yritä uudelleen, kun olet valmis.",
  passkeyWrongAddress:
    "Pääsyavaimet toimivat työtilan pääosoitteessa. Avaa Novogent siellä tai käytä salasanaa.",
  passkeyExists: "Tällä laitteella on jo pääsyavain tälle tilille.",
  passkeyNotRecognized:
    "Pääsyavain ei ole enää käytössä täällä. Kirjaudu salasanalla ja lisää sitten uusi.",
  passkeyUnsupported: "Tämä laite ei voi tallentaa pääsyavainta. Käytä salasanaa.",
  signUpExpired: "Tilin luomiseen kului liian kauan aikaa. Aloita alusta.",
  sessionNotFresh: "Kirjaudu turvallisuussyistä uudelleen, ennen kuin lisäät pääsyavaimen.",
  forbidden: "Vain Novogentin asentaja voi tehdä tämän.",
  unknown: "Jokin meni vikaan. Yritä uudelleen.",
  page: "Sivua ei voitu avata.",
  pageUpdated: "Novogent päivitettiin. Ladataan uutta versiota…",
  pageRetry: "Lataa uudelleen",
};
