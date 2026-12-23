import type { Translated } from "../../translation";

export const onboarding: Translated = {
  skip: "Pular",
  welcome: {
    title: "Conheça o Novogent",
    body: "Bots que trabalham para você, no seu próprio computador.",
    start: "Começar",
  },
  look: {
    title: "Deixe do seu jeito",
    body: "Escolha um idioma e uma aparência. Dá para mudar quando quiser em Configurações.",
    detected: "Igual ao idioma deste dispositivo.",
    fallback: "O Novogent ainda não fala o idioma deste dispositivo, por isso começa em inglês.",
    continue: "Continuar",
  },
  ready: {
    title: "Preparando tudo",
    body: "O Novogent está se conectando ao Hermes.",
    slow: "Ainda em andamento. A primeira vez pode levar um ou dois minutos.",
    failedTitle: "Sem conexão com o Hermes",
    failedBody:
      "O servidor do Novogent não consegue se conectar ao Hermes. Confira se o Hermes está em execução e tente de novo.",
    retry: "Tentar de novo",
    later: "Pular por enquanto",
  },
  connect: {
    title: "Conecte um modelo",
    body: "Seus Bots precisam de um modelo para pensar. Dá para mudar quando quiser em Configurações.",
    checking: "Verificando se o Hermes consegue usar o modelo…",
    unusable:
      "A conexão com {{name}} foi feita, mas o Hermes ainda não consegue usar o serviço. Tente de outra forma ou pule e resolva em Configurações.",
    unusableUnnamed:
      "O serviço está conectado, mas o Hermes ainda não consegue usá-lo. Tente de outra forma ou pule e resolva em Configurações.",
    unreachable:
      "Sem conexão com o Hermes para verificar o modelo. Confira se ele está em execução e tente de novo.",
    localUnsupported: "Este Hermes não consegue rodar modelos neste servidor. Escolha outra opção.",
    localEmpty: "O Hermes não tem modelos que caibam neste servidor. Escolha outra opção.",
    localStarting: "Iniciando o download…",
  },
  name: {
    title: "Qual vai ser o nome do seu Bot?",
    body: "É com este Bot que você vai conversar primeiro. Dá para mudar o nome quando quiser.",
  },
  purpose: {
    title: "Para que você quer usar o Novogent?",
    body: "Sua escolha define o menu e a primeira conversa com seu Bot. Você pode usar todos os recursos.",
    personal: {
      title: "Assistente pessoal",
      body: "Planejar meu dia e cuidar das pendências.",
    },
    study: {
      title: "Estudo e pesquisa",
      body: "Organizar minhas leituras e acompanhar o que aprendo.",
    },
    freelance: {
      title: "Freelance e projetos",
      body: "Cuidar do trabalho para clientes e dos prazos.",
    },
    company: {
      title: "Empresa e equipe",
      body: "Dividir o trabalho entre minha equipe e os Bots.",
    },
    custom: {
      title: "Outra coisa",
      body: "Contar ao meu Bot o que tenho em mente.",
    },
  },
  done: {
    title: "{{name}} já pode começar",
    body: "Conte ao seu Bot no que você quer ajuda primeiro.",
    meet: "Conhecer {{name}}",
    needsModel: "Conecte um modelo em Configurações para seu Bot poder responder.",
    start: "Começar a conversar",
    lookFailed:
      "Não foi possível definir o nome e o visual do Bot principal. Você pode mudar os dois na página dele.",
    setupFailed:
      "{{name}} não conseguiu iniciar a conversa. Tente de novo ou pule para abrir a conversa.",
  },
  arrived: {
    title_one: "Seu Bot chegou",
    title_many: "Seus Bots chegaram",
    title_other: "Seus Bots chegaram",
    withChats: "Todas as conversas vieram junto com {{who}}.",
    ready_one: "{{who}} já pode conversar.",
    ready_many: "{{who}} já podem conversar.",
    ready_other: "{{who}} já podem conversar.",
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
    chatsCapped: "mais de 100 conversas",
    openChat: "Começar a conversar",
    openRoster: "Ver seus Bots",
  },
  waiting: {
    title: "Seu espaço de trabalho ainda está sendo configurado",
    body: "Quem instalou o Novogent ainda não terminou. Esta página avança sozinha quando tudo estiver pronto.",
    model: "Ainda falta um modelo para os Bots pensarem.",
    bot: "O Bot principal ainda está se preparando.",
    lookAround: "Explorar mesmo assim",
  },
};
