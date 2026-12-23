import type { Translated } from "../../translation";

export const onboarding: Translated = {
  skip: "Saltar",
  welcome: {
    title: "Conhece o Novogent",
    body: "Bots que trabalham para ti, no teu próprio computador.",
    start: "Começar",
  },
  look: {
    title: "Põe tudo ao teu gosto",
    body: "Escolhe um idioma e um tema. Podes alterá-los quando quiseres nas Definições.",
    detected: "Igual ao idioma deste dispositivo.",
    fallback: "O Novogent ainda não fala o idioma deste dispositivo, por isso começa em inglês.",
    continue: "Continuar",
  },
  ready: {
    title: "A preparar tudo",
    body: "O Novogent está a ligar-se ao Hermes.",
    slow: "Ainda está a arrancar. A primeira vez pode demorar um ou dois minutos.",
    failedTitle: "O Hermes não responde",
    failedBody:
      "O servidor do Novogent não consegue comunicar com o Hermes. Confirma que o Hermes está a funcionar e tenta novamente.",
    retry: "Tentar novamente",
    later: "Saltar por agora",
  },
  connect: {
    title: "Liga um modelo",
    body: "Os teus Bots precisam de um modelo para pensar. Podes alterá-lo quando quiseres nas Definições.",
    checking: "A confirmar que o Hermes o consegue usar…",
    unusable:
      "{{name}} já tem ligação, mas o Hermes ainda não consegue usar este serviço. Experimenta outra forma, ou salta este passo e resolve isto nas Definições.",
    unusableUnnamed:
      "Esse serviço está ligado, mas o Hermes ainda não o consegue usar. Experimenta outra forma, ou salta este passo e resolve isto nas Definições.",
    unreachable:
      "Não foi possível verificar o modelo porque o Hermes não responde. Confirma que está a funcionar e tenta novamente.",
    localUnsupported:
      "Este Hermes não consegue executar modelos neste servidor. Escolhe outra forma.",
    localEmpty: "O Hermes não tem modelos que caibam neste servidor. Escolhe outra forma.",
    localStarting: "A iniciar a transferência…",
  },
  name: {
    title: "Que nome queres dar ao teu Bot?",
    body: "É com este Bot que vais conversar primeiro. Podes mudar-lhe o nome quando quiseres.",
  },
  purpose: {
    title: "Para que queres usar o Novogent?",
    body: "A tua escolha define o menu e a primeira conversa com o teu Bot. Podes usar todas as funcionalidades.",
    personal: {
      title: "Assistente pessoal",
      body: "Planear o meu dia e tratar dos meus afazeres.",
    },
    study: {
      title: "Estudo e investigação",
      body: "Organizar as minhas leituras e acompanhar o que aprendo.",
    },
    freelance: {
      title: "Freelance e projetos",
      body: "Gerir o trabalho para clientes e os prazos.",
    },
    company: {
      title: "Empresa e equipa",
      body: "Distribuir o trabalho pela minha equipa e pelos Bots.",
    },
    custom: {
      title: "Outra coisa",
      body: "Contar ao meu Bot o que tenho em mente.",
    },
  },
  done: {
    title: "{{name}} já pode começar",
    body: "Diz ao teu Bot em que queres ajuda primeiro.",
    meet: "Conhecer {{name}}",
    needsModel: "Liga um modelo nas Definições para o teu Bot poder responder.",
    start: "Começar a conversar",
    lookFailed:
      "Não foi possível dar ao Bot principal o nome e o aspeto escolhidos. Podes alterá-los na página do Bot.",
    setupFailed:
      "{{name}} não conseguiu iniciar a conversa. Tenta novamente, ou salta este passo para abrires a conversa.",
  },
  arrived: {
    title_one: "O teu Bot já chegou",
    title_many: "Os teus Bots já chegaram",
    title_other: "Os teus Bots já chegaram",
    withChats: "Vieram também todas as conversas de {{who}}.",
    ready_one: "{{who}} já pode conversar contigo.",
    ready_many: "{{who}} já podem conversar contigo.",
    ready_other: "{{who}} já podem conversar contigo.",
    more_one: "mais {{count}}",
    more_many: "mais {{count}}",
    more_other: "mais {{count}}",
    faces: "+{{count}}",
    counts: "{{bots}} · {{chats}}",
    bots_one: "{{count}} Bot",
    bots_many: "{{count}} de Bots",
    bots_other: "{{count}} Bots",
    chats_one: "{{count}} conversa",
    chats_many: "{{count}} de conversas",
    chats_other: "{{count}} conversas",
    chatsCapped: "Mais de 100 conversas",
    openChat: "Começar a conversar",
    openRoster: "Ver os teus Bots",
  },
  waiting: {
    title: "O teu espaço de trabalho ainda está a ser configurado",
    body: "Quem instalou o Novogent ainda não terminou. Assim que terminar, esta página avança automaticamente.",
    model: "Ainda falta um modelo para os Bots pensarem.",
    bot: "O Bot principal ainda está a preparar-se.",
    lookAround: "Explorar mesmo assim",
  },
};
