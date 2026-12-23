import type { Translated } from "../../translation";

export const onboarding: Translated = {
  skip: "Tsallake",
  welcome: {
    title: "Ga Novogent",
    body: "Bots da ke yi muku aiki a kwamfutarku.",
    start: "Fara",
  },
  look: {
    title: "Ku mayar da shi naku",
    body: "Ku zaɓi harshe da kamanni. Kuna iya canza su a kowane lokaci a Saituna.",
    detected: "An ɗauko daga harshen wannan na’urar.",
    fallback: "Novogent ba ya jin harshen wannan na’urar tukuna, don haka an fara da Turanci.",
    continue: "Ci gaba",
  },
  ready: {
    title: "Ana shiryawa",
    body: "Novogent na haɗuwa da Hermes.",
    slow: "Ana ci gaba. Farawar farko na iya ɗaukar minti ɗaya ko biyu.",
    failedTitle: "An kasa haɗuwa da Hermes",
    failedBody:
      "Server na Novogent ya kasa haɗuwa da Hermes. Ku tabbatar Hermes na aiki, sannan ku sake gwadawa.",
    retry: "Sake gwadawa",
    later: "Tsallake tukuna",
  },
  connect: {
    title: "Haɗa model",
    body: "Bots ɗinku na buƙatar model da za su yi tunani da shi. Kuna iya canza shi a kowane lokaci a Saituna.",
    checking: "Ana duba ko Hermes zai iya amfani da shi…",
    unusable:
      "An haɗa {{name}}, amma Hermes bai iya amfani da shi ba tukuna. Ku gwada wata hanya, ko ku tsallake ku gyara daga baya a Saituna.",
    unusableUnnamed:
      "An haɗa sabis ɗin, amma Hermes bai iya amfani da shi ba tukuna. Ku gwada wata hanya, ko ku tsallake ku gyara daga baya a Saituna.",
    unreachable:
      "An kasa haɗuwa da Hermes don duba model ɗin. Ku tabbatar yana aiki, sannan ku sake gwadawa.",
    localUnsupported:
      "Wannan Hermes ba ya iya gudanar da models a wannan server. Ku zaɓi wata hanya.",
    localEmpty: "Hermes ba shi da model ɗin da ya dace da wannan server. Ku zaɓi wata hanya.",
    localStarting: "Ana fara saukewa…",
  },
  name: {
    title: "Wane suna za ku ba Bot ɗinku?",
    body: "Da wannan Bot za ku fara hira. Kuna iya canza sunansa a kowane lokaci.",
  },
  purpose: {
    title: "Me kuke son yi da Novogent?",
    body: "Zaɓinku zai tsara menu da hirarku ta farko da Bot. Kuna iya amfani da komai duk abin da kuka zaɓa.",
    personal: {
      title: "Mataimaki na kaina",
      body: "Tsara mini ranata, ka riƙa bin ƙananan ayyukana.",
    },
    study: {
      title: "Karatu da bincike",
      body: "Tsara abin da nake karantawa, ka bi abin da nake koyo.",
    },
    freelance: {
      title: "Aikin kai da shirye-shirye",
      body: "Kula da ayyukan abokan hulɗa da wa’adinsu.",
    },
    company: {
      title: "Kamfani da tawaga",
      body: "Raba aiki tsakanin tawagata da Bots.",
    },
    custom: {
      title: "Wani abu dabam",
      body: "Zan faɗa wa Bot ɗina abin da nake so.",
    },
  },
  done: {
    title: "{{name}} na shirye",
    body: "Ku faɗa wa Bot ɗinku abin da kuke so ya fara taimaka muku da shi.",
    meet: "Haɗu da {{name}}",
    needsModel: "Ku haɗa model a Saituna domin Bot ɗinku ya iya ba ku amsa.",
    start: "Fara hira",
    lookFailed: "An kasa sa wa babban Bot sunansa da kamanninsa. Kuna iya canza su a shafinsa.",
    setupFailed:
      "Bot {{name}} ya kasa fara tattaunawar. Ku sake gwadawa, ko ku tsallake don buɗe hirar.",
  },
  arrived: {
    title_one: "Bot ɗinku ya iso",
    title_other: "Bots ɗinku sun iso",
    withChats: "An kawo {{who}} tare da duk hirarrakinsu.",
    ready_one: "Kuna iya fara hira da {{who}}.",
    ready_other: "Kuna iya fara hira da {{who}}.",
    more_one: "ƙarin Bot {{count}}",
    more_other: "ƙarin Bots {{count}}",
    faces: "+{{count}}",
    counts: "{{bots}} · {{chats}}",
    bots_one: "Bot {{count}}",
    bots_other: "Bots {{count}}",
    chats_one: "hira {{count}}",
    chats_other: "hirarraki {{count}}",
    chatsCapped: "hirarraki 100+",
    openChat: "Fara hira",
    openRoster: "Duba Bots ɗinku",
  },
  waiting: {
    title: "Ana kan kafa wurin aikinku",
    body: "Wanda ya kafa Novogent bai gama ba tukuna. Wannan shafin zai ci gaba da kansa idan ya gama.",
    model: "Abin da ya rage: model ɗin da Bots za su yi tunani da shi.",
    bot: "Ana kan shirya babban Bot.",
    lookAround: "Zagaya duk da haka",
  },
};
