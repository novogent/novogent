import type { Translated } from "../../translation";

export const onboarding: Translated = {
  skip: "Ohita",
  welcome: {
    title: "Tutustu Novogentiin",
    body: "Botit tekevät töitä puolestasi, omalla koneellasi.",
    start: "Aloita",
  },
  look: {
    title: "Tee siitä omannäköisesi",
    body: "Valitse kieli ja ulkoasu. Voit vaihtaa ne milloin vain asetuksissa.",
    detected: "Valittu tämän laitteen kielen mukaan.",
    fallback: "Novogent ei osaa vielä tämän laitteen kieltä, joten aluksi kielenä on englanti.",
    continue: "Jatka",
  },
  ready: {
    title: "Valmistellaan",
    body: "Novogent yhdistää Hermekseen.",
    slow: "Vielä hetki. Ensimmäinen käynnistys voi kestää minuutin tai pari.",
    failedTitle: "Hermekseen ei saatu yhteyttä",
    failedBody:
      "Novogent-palvelin ei saa yhteyttä Hermekseen. Tarkista, että Hermes on käynnissä, ja yritä uudelleen.",
    retry: "Yritä uudelleen",
    later: "Ohita toistaiseksi",
  },
  connect: {
    title: "Yhdistä malli",
    body: "Botit ajattelevat mallin avulla. Voit vaihtaa sen milloin vain asetuksissa.",
    checking: "Tarkistetaan, voiko Hermes käyttää sitä…",
    unusable:
      "{{name}} on yhdistetty, mutta Hermes ei voi vielä käyttää sitä. Kokeile toista tapaa tai ohita ja selvitä asia asetuksissa.",
    unusableUnnamed:
      "Palvelu on yhdistetty, mutta Hermes ei voi vielä käyttää sitä. Kokeile toista tapaa tai ohita ja selvitä asia asetuksissa.",
    unreachable:
      "Mallia ei voi tarkistaa, koska Hermekseen ei saada yhteyttä. Tarkista, että se on käynnissä, ja yritä uudelleen.",
    localUnsupported: "Tämä Hermes ei voi käyttää malleja tällä palvelimella. Valitse toinen tapa.",
    localEmpty: "Hermeksellä ei ole mallia, joka mahtuisi tälle palvelimelle. Valitse toinen tapa.",
    localStarting: "Aloitetaan latausta…",
  },
  name: {
    title: "Minkä nimen annat Botillesi?",
    body: "Tämän Botin kanssa keskustelet ensimmäiseksi. Voit vaihtaa sen nimen milloin vain.",
  },
  purpose: {
    title: "Mihin haluat käyttää Novogentia?",
    body: "Valintasi muokkaa valikkoa ja ensimmäistä keskustelua Bottisi kanssa. Kaikki ominaisuudet ovat silti käytössäsi.",
    personal: {
      title: "Henkilökohtainen avustaja",
      body: "Suunnittele päiväni ja pidä huolta juoksevista asioista.",
    },
    study: {
      title: "Opiskelu ja tutkimus",
      body: "Järjestä luettavani ja seuraa, mitä opin.",
    },
    freelance: {
      title: "Freelance-työ ja projektit",
      body: "Hoida asiakastöitä ja määräaikoja.",
    },
    company: {
      title: "Yritys ja tiimi",
      body: "Jaa työt tiimilleni ja Boteille.",
    },
    custom: {
      title: "Jotain muuta",
      body: "Kerron Botilleni, mitä minulla on mielessä.",
    },
  },
  done: {
    title: "{{name}} on valmis",
    body: "Kerro Botillesi, missä haluat ensimmäiseksi apua.",
    meet: "Tapaa {{name}}",
    needsModel: "Yhdistä asetuksissa malli, jotta Bottisi voi vastata.",
    start: "Aloita keskustelu",
    lookFailed: "Pääbotin nimeä ja ulkonäköä ei voitu asettaa. Voit muuttaa ne sen sivulla.",
    setupFailed:
      "{{name}} ei saanut keskustelua alkuun. Yritä uudelleen tai avaa keskustelu valitsemalla ”Ohita”.",
  },
  arrived: {
    title_one: "Bottisi on täällä",
    title_other: "Bottisi ovat täällä",
    withChats: "Mukana kaikkine keskusteluineen: {{who}}.",
    ready_one: "{{who}} on valmis keskustelemaan.",
    ready_other: "{{who}} ovat valmiita keskustelemaan.",
    more_one: "{{count}} muu",
    more_other: "{{count}} muuta",
    faces: "+{{count}}",
    counts: "{{bots}} · {{chats}}",
    bots_one: "{{count}} Botti",
    bots_other: "{{count}} Bottia",
    chats_one: "{{count}} keskustelu",
    chats_other: "{{count}} keskustelua",
    chatsCapped: "Yli 100 keskustelua",
    openChat: "Aloita keskustelu",
    openRoster: "Näytä Bottisi",
  },
  waiting: {
    title: "Työtilaasi otetaan vielä käyttöön",
    body: "Novogentin asentaja ei ole vielä valmis. Tämä sivu jatkaa itsestään, kun kaikki on kunnossa.",
    model: "Vielä puuttuu malli, jolla Botit ajattelevat.",
    bot: "Pääbottia valmistellaan vielä.",
    lookAround: "Katsele silti ympärillesi",
  },
};
