import type { Translated } from "../../translation";

export const asks: Translated = {
  approval: {
    command: "{{name}} na neman izinin gudanar da umarni",
    folder: "{{name}} na neman duba wata folda",
    folderWrite: "{{name}} na neman canza fayiloli a wata folda",
    site: "{{name}} na neman shiga {{host}}",
    screen: "{{name}} na neman amfani da kwamfutarsa",
    reason: "Dalilin tambayar: {{reason}}",
    once: "Ba da izini",
    session: "Ba da izini a wannan hirar",
    always: "Ba da izini koyaushe",
    deny: "Kar a ba da izini",
    denyWithReason: "Kar a ba da izini, a faɗi dalili",
    reasonLabel: "Me kuke so daga {{name}} a maimakon haka?",
    reasonPlaceholder: "Ba dole ba",
    sendDeny: "Kar a ba da izini",
    showMore: "Nuna ƙari",
    showLess: "Nuna kaɗan",
    more: "Ƙarin zaɓuɓɓuka",
  },
  question: {
    from: "Tambaya daga {{name}}",
    several: "Wasu tambayoyi",
    step: "Tambaya {{current}} cikin {{total}}",
    suggests: "Zaɓin {{name}}",
    write: "Rubuta wata amsa dabam",
    typeAnswer: "Rubuta amsarku",
    send: "Aika",
    skip: "Tsallake",
  },
  secret: {
    title: "{{name}} na buƙatar mabuɗi",
    field: "Mabuɗi",
    note: "Ana ajiye shi a saitunan {{name}}, ba a cikin wannan hirar ba.",
    save: "Ajiye",
    waitsForManager:
      "Mai kula da {{name}} ne kaɗai zai iya ba shi mabuɗi ko bayanan shiga don ajiyewa. Ku nemi ya ƙara, ko ku zaɓi “Ba yanzu ba” don ci gaba babu shi.",
  },
  request: {
    title: "{{name}} na neman mabuɗi ko kalmar sirri",
    note: "Zai tafi kai tsaye inda ake ajiye shi. Bot {{name}} ba zai gan shi ba, kuma ba zai bayyana a wannan hirar ba.",
    goesTo: "Zai tafi zuwa {{hosts}}",
    says: "Saƙon {{name}}: {{reason}}",
    for: {
      abilities: {
        savePluginKey: "Don ajiye mabuɗin da plugin na Bot ke buƙata",
        setUpTool: "Don kafa sabis ɗin da wani kayan aikin Bot ke amfani da shi",
      },
      accounts: {
        addKey: "Don ƙara mabuɗi ga sabis na model",
        probeServer: "Don duba server na model a adireshinsa",
        saveServer: "Don ajiye server na model domin kowane Bot",
      },
      backups: {
        restore:
          "Don maye gurbin duk abin da ke wannan Novogent da kwafin ajiya, sannan a sake kunna shi",
        setS3: "Don saita ma’ajiyar da ake ɗora kwafin ajiya",
      },
      computer: {
        answerSetup: "Don ba da kalmar sirrin server wajen kafa kwamfuta",
      },
      connections: {
        addByAddress: "Don ƙara wa Bot haɗi da adireshinsa",
      },
      memory: {
        addLinkedSpace: "Don haɗa wurin ƙwaƙwalwa daga wata kwamfuta",
        connect: "Don haɗa ƙwaƙwalwa da wani sabis",
      },
      messaging: {
        savePlatform: "Don kafa manhajar saƙo ga Bot",
        telegramLink: "Don haɗa bot na Telegram da Bot",
      },
      passwords: {
        add: "Don ajiye bayanan shiga ko katin banki a kalmomin sirrin Bot",
        addKey: "Don ajiye mabuɗin da umarnan Bot ke iya karantawa",
        replaceKey: "Don canza mabuɗin da ke hannun Bot",
        unlock: "Don buɗe manhajar kalmomin sirri",
      },
      remoteAccess: {
        change: "Don canza yadda ake shiga Novogent daga waje",
      },
      routines: {
        saveHook: "Don saita webhook na aikin kullum da bayanin sirrinsa",
      },
      voice: {
        choose: "Don saita sabis na muryar kowane Bot",
      },
    },
    refused: "Ba a karɓa ba. Bot {{name}} zai faɗa muku dalili.",
    saved: "An ajiye",
    savedLine: "Za a sanar da {{name}} cewa an saka shi, ba tare da nuna abin da kuka rubuta ba.",
    answered: "An riga an bayar",
    answeredLine: "{{name}} na da abin da ya nema a nan.",
    forbidden: "Mai mallaka ne kaɗai zai iya bayarwa",
    forbiddenLine:
      "Wannan zai canza saitin Novogent gaba ɗaya. Ku nemi mai mallaka ya buɗe wannan hirar.",
    failed: "Bai tafi ba. Ku sake gwadawa.",
  },
  scan: {
    title: "{{name}} na neman ku duba lambar QR",
    for: {
      messaging: {
        telegramStart: "Don ƙirƙira wa {{bot}} bot na kansa a Telegram",
        whatsAppStart: "Don haɗa WhatsApp da {{bot}}",
      },
    },
    show: "Nuna lambar",
    note: "Lambar za ta bayyana a sikirinku kawai. Bot {{name}} ba zai gan ta ba.",
    forbidden: "Mai mallaka ne kaɗai zai iya duba lambar",
    forbiddenLine:
      "Wannan zai haɗa manhajar saƙo da Bot. Ku nemi mai mallaka ya buɗe wannan hirar.",
    ownerAtIt: "Mai mallaka na duba lambar yanzu.",
    failed: "Bai fara ba. Ku sake gwadawa.",
  },
  sudo: {
    title: "{{name}} na buƙatar kalmar sirrin kwamfutar",
    field: "Kalmar sirri",
    note: "Za a yi amfani da ita ga wannan umarnin kaɗai. Ba za ta shiga hirar ba.",
  },
  unlock: {
    title: "{{name}} na buƙatar kalmar sirrin {{what}}",
    field: "Kalmar sirri",
    note: "Za ta buɗe shi a wannan karon kawai. Ba a ajiye ta a wannan hirar.",
  },
  code: {
    title: "Shigar da lambar {{site}}",
    titlePlain: "Shigar da lambar",
    field: "Lamba",
    hint: "Daga manhajar tantancewa, saƙon SMS ko imel.",
    note: "Za ta tafi kai tsaye zuwa shafin. Ba za ta shiga hirar ba.",
    enter: "Shigar",
  },
  login: {
    title: "Ajiye bayanan shiga na {{site}}",
    identifier: "Imel ko sunan shiga",
    password: "Kalmar sirri",
    note: "Ana ajiye su a kalmomin sirrin {{name}}, ba a cikin wannan hirar ba.",
    save: "Ajiye",
  },
  notNow: "Ba yanzu ba",
  sending: "Ana aikawa…",
  failed: "Amsarku ba ta isa ga {{name}} ba. Ku sake gwadawa.",
  receipt: {
    once: "An ba da izini",
    session: "An ba da izini a wannan hirar",
    always: "An ba da izini koyaushe",
    deny: "Ba a ba da izini ba",
    answered: "An amsa",
    missed: "An tambaye ku, ba amsa",
    instead: "Kun rubuta wani saƙo dabam",
    declined: "An tsallake",
    value: "An aika",
    expired: "Lokacin buƙatar ya ƙare",
  },
  done: {
    undo: "Warware",
    sent: "Amsarku ta tafi.",
    sentWith: "Amsarku ta tafi: {{answer}}",
    back: "An janye",
    ran: "An riga an yi aikin, don haka ba za a iya janyewa ba.",
    askAgain: "Za a sanar da {{name}}, sannan a sake tambayar ku.",
    mayRun: "Za a sanar da {{name}} cewa an ba da izini.",
    forgot: "Bot {{name}} zai sake tambayar ku a gaba.",
    failed: "An kasa janyewa. Ku sake gwadawa.",
    gone: "Ba za a iya janye wannan amsar ba yanzu.",
  },
  stopAsking: {
    action: "Daina tambaya a wannan hirar",
    done: "Bot {{name}} ba zai ƙara tambayar ku kafin ya yi aiki a wannan hirar ba.",
    chip: "Aiki ba tambaya",
    everywhereBody:
      "Bot {{name}} ba ya tambayar ku kafin ya yi aiki: an saita haka ga Bot ɗin gaba ɗaya, ba ga wannan hirar kaɗai ba.",
    resume: "A sake fara tambaya",
    failed: "Bai canza ba. Ku sake gwadawa.",
  },
};
