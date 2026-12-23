import type { Translated } from "../../translation";

export const settings: Translated = {
  title: "Definições",
  loadError:
    "De momento, o servidor não responde. Confirma que está a funcionar e tenta novamente.",
  hermesOffline:
    "De momento, o Hermes não responde. Confirma que está a funcionar e tenta novamente.",
  repair: {
    intro:
      "A reparação volta a encontrar o Hermes, atualiza o seu serviço de gateway e verifica a ligação. Os dados do espaço de trabalho ficam como estão.",
    start: "Reparar ligação",
    running: "A reparar…",
    reason: "Mensagem do Hermes",
    done: "Reparação concluída. O Novogent voltou a comunicar com o Hermes.",
    restarting: "Reparação concluída. O Novogent está a reiniciar para a aplicar…",
    notDone:
      "O Novogent continua sem conseguir comunicar com o Hermes. Os últimos passos acima dizem porquê.",
    failed: "A reparação parou antes de terminar. Tenta novamente.",
    notInstalled:
      "Este servidor não funciona a partir de uma instalação que o Novogent possa reparar.",
  },
  readOnly: "Só quem instalou o Novogent pode alterar isto.",
  mainBot: {
    fallback: "O teu Bot principal",
  },
  sections: {
    label: "Secções das definições",
    setup: "Configuração",
    account: "Conta",
    company: "Espaço de trabalho",
    models: "Modelos",
    notifications: "Notificações",
    security: "Segurança",
    remoteAccess: "Acesso remoto",
    backups: "Cópias de segurança",
    memory: "Memória",
    server: "Servidor",
    about: "Acerca de",
  },
  frame: {
    person: "{{name}}, {{title}}",
    line: "{{company}} · {{person}}",
  },
  index: {
    titleEmail: "{{title}} · {{email}}",
    companyAndBots: "Espaço de trabalho e Bots",
    access: "Acesso e segurança",
    services_one: "{{count}} serviço",
    services_many: "{{count}} de serviços",
    services_other: "{{count}} serviços",
    quiet: "Silêncio das {{start}} às {{end}}",
    devices_one: "{{count}} dispositivo",
    devices_many: "{{count}} de dispositivos",
    devices_other: "{{count}} dispositivos",
    version: "Versão {{version}}",
    serverHealthy: "Tudo a funcionar bem",
    serverDegraded: "A precisar de atenção",
    serverUnreachable: "O Hermes não responde",
  },
  account: {
    title: "Conta",
    intro: "As pessoas deste espaço de trabalho veem o teu nome e a tua fotografia.",
  },
  company: {
    title: "Espaço de trabalho",
    intro: "Toda a gente neste espaço de trabalho vê o mesmo nome, a mesma cor e o mesmo logótipo.",
    name: "Nome",
    nameHint:
      "Aparece ao lado do ícone do espaço de trabalho, nos menus e na página Espaço de trabalho.",
    nameFailed: "Nome não guardado. Tenta novamente.",
    saveName: "Guardar nome",
    timeZone: "Fuso horário",
    timeZoneNote:
      "As novas rotinas e os relatórios semanais seguem esta hora. As rotinas que já tens mantêm a sua.",
    timeZoneFailed: "Fuso horário não guardado. Tenta novamente.",
    contents: "Neste espaço de trabalho",
    teams: "Equipas",
    budget: "Orçamento",
    monthlyLimit: "Limite mensal",
    noLimit: "Nenhum",
    spent: "Gastos deste mês",
    spentShare: "{{spent}} · {{share}}%",
  },
  rows: {
    models: "Modelos",
    modelsNone: "Ainda sem modelos",
    bots: "Bots",
    people: "Pessoas",
    transfer: "Mover e passar a outra pessoa",
    server: "Servidor",
    remoteAccess: "Acesso remoto",
    backups: "Cópias de segurança",
    backupsOn: "Ativas",
    backupsOff: "Desativadas",
    security: "Início de sessão e segurança",
    changes: "Histórico de alterações",
    about: "Acerca de",
  },
  chat: {
    title: "Conversas",
    steps: "Mostrar os passos enquanto um Bot trabalha",
    stepsNote: "Quando desativado, só aparece o último passo; toca nele para os veres todos.",
    lookout: "Notas à margem enquanto um Bot trabalha",
    lookoutNote:
      "Depois de um Bot fazer um trabalho mais longo para ti, uma verificação rápida da conversa pode assinalar algo que não ias querer perder. Usa o modelo do próprio Bot.",
  },
  appearance: {
    title: "Aspeto",
    theme: "Tema",
    system: "Sistema",
    light: "Claro",
    dark: "Escuro",
    sample: "A",
    textSize: "Tamanho do texto",
    small: "Texto pequeno",
    default: "Tamanho predefinido",
    large: "Texto grande",
    larger: "Texto maior",
    largest: "Texto máximo",
    note: "Fica guardado na tua conta, por isso vês tudo igual em todos os dispositivos em que inicias sessão.",
    companyColour: "Cor do espaço de trabalho",
    companyColourNote:
      "Toda a gente vê esta cor no ícone do topo do menu. Escolhe uma que te ajude a distinguir os teus espaços de trabalho.",
    companyColourFailed: "A cor não mudou. Tenta novamente.",
    companyLogo: "Logótipo do espaço de trabalho",
    companyLogoNote:
      "Toda a gente vê este logótipo à esquerda num ecrã largo, no separador do browser e na lista de espaços de trabalho da app para computador.",
    companyLogoFailed: "O logótipo não mudou. Tenta novamente.",
  },
  picture: {
    choose: "Escolher imagem",
    change: "Alterar",
    remove: "Remover",
    unreadable:
      "O Novogent não consegue ler esse ficheiro como imagem. Escolhe um PNG, JPEG, WebP ou SVG.",
  },
  profile: {
    title: "Perfil",
    picture: "A tua fotografia",
    pictureNote: "Toda a gente neste espaço de trabalho a vê ao lado do teu nome.",
    pictureFailed: "A fotografia não mudou. Tenta novamente.",
    name: "Nome",
    nameHint: "O nome que as pessoas veem neste espaço de trabalho.",
    nameEmpty: "Escreve um nome.",
    nameFailed: "O nome não mudou. Tenta novamente.",
    save: "Guardar",
    email: "Email",
  },
  language: {
    title: "Idioma",
    beta: "{{name}} (beta)",
  },
  timeZone: {
    title: "Fuso horário",
    note: "As horas são mostradas e definidas neste fuso.",
    device: "Automático ({{zone}})",
    server: "A hora do servidor",
    company: "A hora do espaço de trabalho",
  },
  signOut: "Terminar sessão",
  signingOut: "A terminar sessão…",
  signOutFailed: "Não foi possível terminar a sessão. Verifica a ligação e tenta novamente.",
  backups: {
    title: "Cópias de segurança",
    intro:
      "No horário que definires, o Novogent faz uma cópia de segurança dos dados, das contas, da pasta de trabalho e da memória do espaço de trabalho. Copia também os Bots, as conversas e as rotinas de cada computador ligado.",
    unavailable:
      "Este servidor funciona sem pasta de instalação, por isso não faz cópias de segurança. Faz uma cópia da pasta de dados no sítio onde ele funciona.",
    unavailableRestore:
      "Para voltares a um estado anterior, desliga o container, repõe o volume de dados a partir da cópia guardada pela plataforma que o executa (Docker, Coolify) e volta a iniciá-lo.",
    off: {
      title: "Faz cópias de segurança com regularidade",
      body: "Cada cópia é encriptada com uma chave de recuperação que só tu guardas. Sem a chave, ninguém abre uma cópia, nem o próprio Novogent.",
      start: "Ativar cópias de segurança",
    },
    key: {
      title: "A tua chave de recuperação",
      body: "Guarda-a num gestor de palavras-passe, ou imprime-a e põe-na num sítio seguro. Com ela, abres todas as cópias feitas a partir de agora. O Novogent não a guarda nem a pode voltar a mostrar.",
      replacing:
        "As cópias anteriores continuam a abrir só com a chave antiga. Guarda-a enquanto existirem.",
      copy: "Copiar",
      copied: "Copiado",
      save: "Guardar como ficheiro",
      fileName: "novogent-chave-de-recuperacao.txt",
      fileText:
        "# Chave de recuperação do Novogent\n# Serve para abrir as cópias de segurança feitas com ela: novogent restore --key-file <este ficheiro>, ou age -d -i <este ficheiro>.\n{{key}}\n",
      saved: "Guardei a chave de recuperação",
      turnOn: "Ativar cópias de segurança",
      useNew: "Usar a nova chave",
      failed: "Não foi possível criar uma chave. Tenta novamente.",
    },
    status: {
      title: "Estado",
      last: "Última cópia",
      never: "Ainda sem cópias",
      next: "Próxima cópia",
      soon: "Daqui a uns minutos",
      running: "A fazer cópia",
      now: "Fazer cópia agora",
      failed: "A última cópia falhou",
    },
    steps: {
      hermes: "A copiar os Bots",
      database: "A copiar os dados do Novogent",
      memory: "A copiar a memória",
      archive: "A encriptar a cópia",
      folder: "A copiá-la para a pasta",
      s3: "A carregá-la para o armazenamento",
    },
    problems: {
      off: "As cópias de segurança ainda não têm chave de recuperação.",
      notInstalled: "Este servidor não faz cópias de segurança.",
      busy: "Já há outra cópia ou outro restauro em curso. Tenta novamente quando terminar.",
      hermes:
        "O Hermes não conseguiu fazer a sua própria cópia. Confirma que está a funcionar e tenta novamente.",
      database: "Não foi possível ler os dados do Novogent.",
      archive: "Não foi possível escrever a cópia. Verifica o espaço em disco livre no servidor.",
    },
    missingMachines:
      "Na última cópia faltam os dados de um ou mais computadores emparelhados. Volta a ligá-los e faz uma nova cópia antes de restaurares o espaço de trabalho.",
    missingMemory:
      "A base de dados da memória não está na última cópia, porque o serviço da memória não estava a funcionar. Vê o estado em Definições > Memória.",
    missingHermesFiles: "O Hermes deixou alguns ficheiros fora da última cópia; o resto está lá.",
    folderFailed: "Não foi possível copiar a última cópia para a pasta.",
    s3Failed: "Não foi possível carregar a última cópia para o armazenamento.",
    kept: {
      title: "No servidor",
      footer_one: "Em {{location}}, no servidor. Cada local guarda só a cópia mais recente.",
      footer_many:
        "Em {{location}}, no servidor. Cada local guarda as {{count}} de cópias mais recentes.",
      footer_other:
        "Em {{location}}, no servidor. Cada local guarda as {{count}} cópias mais recentes.",
      incomplete: "Cópia incompleta",
      memory: "com memória",
      beforeRestore: "feita antes de um restauro",
      download: "Transferir a cópia de {{date}}",
      none: "A primeira cópia aparece aqui quando estiver pronta.",
    },
    schedule: {
      title: "Quando",
      shortcuts: "Atalhos",
      nightly: "Todas as noites às 04:00",
      sixHours: "A cada 6 horas",
      hourly: "A cada hora",
      weekly: "Domingos às 04:00",
      label: "Expressão cron",
      hint: "Minuto, hora, dia do mês, mês e dia da semana, na hora do servidor ({{zone}}).",
      next: "Próximas: {{runs}}.",
      invalid:
        "Esse horário não funciona. Escreve cinco campos, por exemplo 0 4 * * * para todas as noites às 04:00.",
      save: "Guardar",
      footer:
        "Se o servidor estiver desligado à hora de uma cópia, ela é feita assim que ele voltar. Com Fazer cópia agora, fazes uma quando quiseres.",
    },
    keep: {
      title: "Cópias a guardar",
      label: "Cópias que cada local guarda",
      roomLabel: "Espaço máximo que ocupam em cada local, em GB",
      roomHint:
        "Deixa em branco para não haver limite. As mais antigas saem primeiro, e a mais recente fica sempre, mesmo que seja maior.",
      roomInvalid: "Introduz um número inteiro de GB ou deixa em branco.",
      hint: "Quando é feita uma nova, a mais antiga é eliminada.",
      invalid: "Introduz um número inteiro de 1 a {{max}}.",
      save: "Guardar",
    },
    folder: {
      title: "Copiar para uma pasta",
      footer:
        "Uma pasta no computador do servidor, por exemplo noutro disco ou sincronizada por uma app. Cada cópia também é guardada lá.",
      label: "Pasta",
      hint: "O caminho completo de uma pasta que já exista, por exemplo /mnt/backup/novogent",
      none: "Nenhuma",
      save: "Guardar",
      remove: "Deixar de copiar",
      unwritable:
        "O Novogent não consegue escrever nesta pasta. Confirma que ela existe e que o servidor tem permissão para lá escrever.",
    },
    s3: {
      title: "Copiar para armazenamento S3",
      footer:
        "Amazon S3, Cloudflare R2, Backblaze B2 ou qualquer armazenamento com a API S3. Cada cópia também é carregada para lá, encriptada.",
      endpoint: "Endpoint",
      endpointHint:
        "Por exemplo, https://<account>.r2.cloudflarestorage.com ou https://s3.eu-central-1.amazonaws.com",
      region: "Região",
      regionHint: "auto para o Cloudflare R2",
      bucket: "Bucket",
      prefix: "Pasta no bucket",
      prefixHint: "Opcional, a terminar em /, por exemplo novogent/",
      accessKeyId: "Access key ID",
      secretAccessKey: "Secret access key",
      secretKept: "Deixa em branco para manter a que está guardada",
      save: "Verificar e guardar",
      remove: "Deixar de carregar",
      refused:
        "O armazenamento recusou as chaves ({{code}}). Verifica o bucket e as permissões da chave.",
      unreachable: "O armazenamento não responde. Verifica o endpoint.",
      needsSecret: "Introduz a Secret access key.",
    },
    recovery: {
      title: "Chave de recuperação",
      newKey: "Criar nova chave de recuperação",
      newKeyHint: "Se outra pessoa pode ter visto a atual",
    },
    turnOff: "Desativar cópias de segurança",
    restore: {
      title: "Restauro",
      footer:
        "O Novogent faz primeiro uma cópia deste servidor, para poderes anular o restauro. O restauro substitui os dados do espaço de trabalho e termina a sessão de toda a gente. Um Bot retirado a alguém depois da cópia continua retirado. Num computador novo, só os proprietários mantêm os seus Bots no início. Se anulares em “Alterações recentes no organigrama”, no Organigrama, toda a gente recupera os seus de uma só vez.",
      pairing:
        "Em cada computador emparelhado, abre a app Novogent para computador. Usa o arquivo desse computador, incluído na cópia restaurada, e um novo código de emparelhamento do espaço de trabalho.",
      start: "Restaurar cópia",
      startHint: "Do servidor, da pasta, do armazenamento ou de um ficheiro neste dispositivo",
      noService: {
        title: "Este servidor não consegue reiniciar-se",
        body: "O Novogent para enquanto a cópia é restaurada e, aqui, nenhum serviço o volta a iniciar. Executa novogent restore com o ficheiro da cópia no computador do servidor.",
      },
      last: "Último restauro",
      stages: {
        fetching: "A transferir a cópia do armazenamento",
        opening: "A abrir a cópia",
        undoPoint: "A copiar o que existe agora, para o restauro poder ser anulado",
        stopping: "A parar o Novogent e os seus Bots",
        hermes: "A repor os Bots",
        database: "A repor os dados do Novogent",
        workspace: "A repor a pasta de trabalho",
        memory: "A repor a memória",
        starting: "A voltar a iniciar o Novogent",
      },
      restarting:
        "O Novogent está parado enquanto a cópia é restaurada. Esta página continua automaticamente quando ele voltar.",
      done: "Este servidor foi restaurado a partir da cópia de {{date}}.",
      undo: "Para anulares, restaura a cópia feita antes ({{backup}}) com a mesma chave de recuperação.",
      changedUndo:
        "Só parte da cópia foi restaurada. Para voltares atrás, restaura a cópia feita antes ({{backup}}) com a mesma chave de recuperação.",
      hermesNote: "O Hermes deixou alguns ficheiros de fora.",
      hermesSays: "Mensagem do Hermes",
      workspaceAside: "A pasta de trabalho que estava aqui é agora {{folder}}, no servidor.",
      memoryFailed: "Não foi possível repor a memória. Vê o que falta em Definições > Memória.",
      signIn:
        "O Novogent está de volta, com as contas da cópia. Inicia sessão com uma delas, tal como era nessa altura, para veres como terminou o restauro.",
      signInAction: "Iniciar sessão",
      notBack:
        "O Novogent ainda não voltou. Recarrega esta página daqui a uns minutos. Se continuar sem responder, inicia o Novogent no computador do servidor.",
      problems: {
        notInstalled: "Este servidor não tem uma instalação que se possa restaurar.",
        noService:
          "Nenhum serviço volta a iniciar este servidor depois de um restauro. Executa novogent restore no computador do servidor.",
        busy: "Já há uma cópia ou outro restauro em curso. Tenta novamente quando terminar.",
        updating: "O Hermes está a ser atualizado. Faz o restauro quando a atualização terminar.",
        noFile: "A cópia já não está onde estava. Volta a escolhê-la.",
        fetch:
          "Não foi possível transferir a cópia do armazenamento. Verifica a secção Copiar para armazenamento S3 e tenta novamente.",
        wrongKey: "Esta chave de recuperação não abre a cópia.",
        notABackup:
          "O Novogent não conseguiu validar esta cópia. Escolhe outra que esteja completa.",
        undoPoint:
          "Não foi possível copiar primeiro o que existe agora, por isso nada foi restaurado.",
        hermesRefused:
          "O Hermes recusou a cópia e não restaurou nada. Este Novogent ficou como estava.",
        failed: "O restauro parou antes de terminar.",
        lost: "O restauro terminou sem indicar o resultado.",
      },
      sheet: {
        title: "Restaurar cópia",
        description:
          "A cópia que escolheres substitui os dados do espaço de trabalho neste servidor.",
        backup: "Cópia de segurança",
        choose: "Escolhe uma cópia",
        loadFailed: "De momento, não é possível listar as cópias.",
        none: "Ainda não há cópias aqui. Carrega uma a partir deste dispositivo.",
        incomplete:
          "Para restaurar o espaço de trabalho, precisas de uma cópia completa. Escolhe outra ou carrega um ficheiro.",
        unverified: "Por validar",
        checkOnOpen:
          "Este ficheiro ainda não foi validado. O Novogent verifica-o com a tua chave de recuperação antes de substituir quaisquer dados.",
        places: {
          here: "No servidor",
          folder: "Na pasta",
          s3: "No armazenamento",
        },
        unread: {
          folder:
            "Não foi possível ler a pasta das cópias, por isso as que estão lá não aparecem na lista.",
          s3: "O armazenamento não responde, por isso as cópias que estão lá não aparecem na lista.",
        },
        upload: "Carregar ficheiro de cópia",
        uploading: "A carregar {{name}}: {{percent}}",
        uploaded: "Deste dispositivo: {{name}}",
        uploadFailed: "O carregamento parou. Tenta novamente.",
        uploadNoRoom:
          "O disco do servidor não tem espaço para esta cópia. Liberta algum e tenta novamente.",
        cancelUpload: "Cancelar carregamento",
        key: "Chave de recuperação",
        keyHint:
          "A chave que guardaste ao ativar as cópias de segurança. Começa por AGE-SECRET-KEY-PQ-1.",
        warning:
          "O Novogent faz uma cópia dos dados atuais, substitui-os e termina a sessão de toda a gente. Depois de reiniciar, inicia sessão com uma conta da cópia.",
        run: "Restaurar",
      },
    },
    moving: {
      title: "Mudar para outro computador",
      steps:
        "Faz uma cópia completa e desliga o servidor antigo, para que os Bots só trabalhem num sítio. Instala o Novogent no novo computador. Em Definições > Cópias de segurança, carrega o ficheiro ou escolhe a pasta ou o armazenamento onde ele está. Restaura-o com a tua chave de recuperação.",
    },
  },
  remoteAccess: {
    title: "Acesso remoto",
    intro:
      "Como os telemóveis e outros computadores acedem a este Novogent, em casa, no escritório ou em qualquer lugar.",
    now: "Agora",
    alsoAt: "Também responde em {{addresses}}.",
    choose: "Mudar para",
    kinds: {
      local: "Só neste computador",
      lan: "Rede local",
      cloudflare: "Cloudflare Tunnel",
      cloudflareToken: "Cloudflare Tunnel com token",
      tailscale: "Tailscale",
      proxy: "Domínio próprio e proxy inverso",
    },
    hints: {
      local: "Abre só neste computador, em {{address}}.",
      lan: "Os dispositivos na mesma rede abrem {{address}}. As chaves de acesso e as notificações precisam de HTTPS, por isso inicia sessão aí com a palavra-passe.",
      lanNone: "Este computador não tem endereço de rede local.",
      cloudflare:
        "Recomendado para aceder de qualquer lugar: um endereço https fixo no teu próprio domínio, sem portas abertas. Precisa de uma conta Cloudflare que tenha o domínio.",
      cloudflareToken: "Para um túnel criado por ti no painel da Cloudflare: cola aqui o token.",
      tailscaleReady:
        "Com o Tailscale ligado, os teus dispositivos na tailnet abrem https://{{name}}.",
      tailscaleStopped: "O Tailscale está instalado neste computador, mas não está ligado.",
      tailscaleMissing: "O Tailscale não está instalado neste computador.",
      proxy: "Caddy, nginx ou outro proxy inverso que tenhas à frente deste computador.",
    },
    hostname: "Endereço no teu domínio",
    hostnameHint:
      "Por exemplo novogent.example.com, sem https://. O domínio tem de estar na tua conta Cloudflare.",
    signedIn: "Este computador tem sessão iniciada na Cloudflare.",
    signInFirst:
      "A Cloudflare pede-te primeiro que inicies sessão: aparece aqui um link, e nele escolhes o domínio e aprovas.",
    tokenSteps:
      "No painel da Cloudflare, abre Zero Trust > Networks > Tunnels e cria um túnel (Cloudflared). Adiciona um public hostname com o serviço http://127.0.0.1:{{port}} e copia o token do comando de instalação que lá aparece: é o texto longo a seguir a --token.",
    tokenStepsSocket:
      "No painel da Cloudflare, abre Zero Trust > Networks > Tunnels e cria um túnel (Cloudflared). Adiciona um public hostname com o serviço unix:{{socket}} e copia o token do comando de instalação que lá aparece: é o texto longo a seguir a --token.",
    token: "Token do túnel",
    tokenHint: "Fica neste computador, e só o Novogent o consegue ler.",
    proxyUrl: "O endereço que as pessoas abrem",
    proxyUrlHint: "Por exemplo https://novogent.example.com.",
    remoteProxy: "O proxy está noutro computador",
    remoteProxyHint: "Nesse caso, o Novogent aceita ligações da rede, e não só deste computador.",
    proxyAddress: "Endereço IP do computador do proxy",
    proxyAddressHint:
      "Por exemplo 192.168.1.10. O Novogent limita as tentativas de início de sessão por visitante e só por este endereço sabe quem está a visitar.",
    leaving:
      "O endereço desta página, {{address}}, deixa de funcionar depois da alteração. A partir daí, abre {{next}}; este computador abre sempre http://localhost:{{port}}.",
    passkeys:
      "Uma chave de acesso só funciona no endereço onde foi criada: no novo endereço, inicia sessão uma vez com a palavra-passe e adiciona lá uma chave de acesso.",
    apply: "Aplicar",
    applying: "A aplicar…",
    stop: "Parar",
    stopped: "Parou. Nada mudou.",
    steps: {
      download: "A transferir o cloudflared",
      signIn: "À espera do início de sessão na Cloudflare",
      tunnel: "A configurar o túnel",
      route: "A apontar o endereço para o túnel",
      serve: "A ativar o endereço na tailnet",
    },
    starting: "A iniciar",
    signInTitle: "Inicia sessão na Cloudflare",
    signInBody:
      "Abre o início de sessão, escolhe o domínio e aprova. Assim que aprovares, esta página avança automaticamente; o link funciona em qualquer dispositivo.",
    signInOpen: "Abrir início de sessão",
    restarting: "Alterações guardadas. O Novogent está a reiniciar com o novo endereço…",
    back: "Acesso remoto alterado. O Novogent responde em {{address}}.",
    elsewhere:
      "Alterações guardadas. Este endereço deixa agora de funcionar: abre o Novogent no novo.",
    openNew: "Abrir {{address}}",
    later: "Alterações guardadas. Aplicam-se da próxima vez que o Novogent iniciar.",
    timeout: "O Novogent ainda não voltou. Espera um pouco e recarrega esta página.",
    proxySettings: "Coloca estas definições no teu proxy. Também ficaram guardadas em {{folder}}.",
    done: "Concluído",
    tryAgain: "Tentar novamente",
    replaceRecord: "Apontar para aqui",
    notInstalled:
      "Este Novogent funciona sem o instalador, por exemplo num container, por isso o endereço define-se no sítio onde ele funciona.",
    answersAt: "Responde em {{addresses}}.",
    problems: {
      busy: "Já há outra alteração em curso. Tenta novamente quando terminar.",
      notInstalled:
        "Este Novogent funciona sem o instalador, por isso o endereço define-se no sítio onde ele funciona.",
      hostname: "Indica um endereço como novogent.example.com, sem https://.",
      token: "Isso não parece um token de túnel.",
      proxyUrl: "Indica um endereço completo, por exemplo https://novogent.example.com.",
      proxyAddress: "Indica um endereço IP, por exemplo 192.168.1.10.",
      noLanAddress: "Este computador não tem endereço de rede local.",
      download:
        "Não foi possível transferir o cloudflared. Verifica a ligação deste computador à internet e tenta novamente.",
      signIn:
        "O início de sessão na Cloudflare não terminou. Tenta novamente e aprova na página que se abrir.",
      tunnel: "A Cloudflare não configurou o túnel. Tenta novamente daqui a pouco.",
      recordExists:
        "{{host}} já aponta para outro sítio. Queres que passe a apontar para este túnel?",
      route:
        "A Cloudflare não criou o endereço. Confirma que o domínio está na conta Cloudflare em que iniciaste sessão.",
      tailscaleMissing:
        "O Tailscale não está instalado neste computador. Instala-o a partir de tailscale.com, liga-o e tenta novamente.",
      tailscaleStopped:
        "O Tailscale está instalado, mas não está ligado. Liga-o e tenta novamente.",
      addressUsed: "Outro espaço de trabalho já usa este endereço. Escolhe um diferente.",
      tailscaleServe:
        "O Tailscale não abriu o endereço. Pode ser preciso ativar o HTTPS para a tailnet na consola de administração do Tailscale.",
      failed: "Não foi possível alterar o acesso remoto. Tenta novamente.",
    },
  },
  keepAwake: {
    title: "Manter este computador ativo",
    off: "Desativado",
    offHint: "O computador entra em suspensão quando costuma, mesmo com Bots a trabalhar.",
    working: "Enquanto os Bots trabalham",
    workingHint: "O computador mantém-se ativo enquanto algum dos seus Bots estiver a trabalhar.",
    always: "Sempre",
    alwaysHint: "O computador mantém-se ativo enquanto o Novogent estiver a funcionar.",
    holding: "Mantido ativo neste momento.",
    resting: "Não está a ser mantido ativo.",
    lid: "Um portátil entra em suspensão na mesma se lhe fechares a tampa.",
    notHere:
      "Aqui, o Novogent funciona num container, por isso não consegue manter o computador ativo. Define a suspensão no computador que executa o container.",
    failed: "Alteração não guardada. Tenta novamente.",
  },
  health: {
    title: "Diagnóstico",
    logs: "Registos",
    logsLine: "O que o Hermes e este servidor anotaram enquanto trabalhavam",
    hermesLogs: "O que o Hermes registou neste computador",
    issues: "Problemas nas definições",
    issuesNone: "Neste computador, o Hermes não encontra nada de errado nas definições dos Bots.",
    issuesCount_one: "{{count}} problema",
    issuesCount_many: "{{count}} de problemas",
    issuesCount_other: "{{count}} problemas",
    issuesFailed: "Não foi possível ler os problemas nas definições.",
    codex:
      "Nos modelos da OpenAI, é o Codex que responde por este Bot, e não o Hermes. O Novogent não é compatível com isso: aí, o Bot não pode usar a sua memória nem as ferramentas do Novogent.",
    codexLeave: "Usar o Hermes",
    codexLeaveFor: "Usar o Hermes para {{name}}",
    codexLeft: "A partir da próxima resposta, é o Hermes que responde por {{name}}",
    codexFailed: "Alteração não guardada. Tenta novamente.",
    error: "Erro",
    warning: "Aviso",
    audit: "Verificação de segurança",
    auditRun: "Verificar agora",
    auditRunning: "A verificar os pacotes que o Hermes usa…",
    auditNever: "Ainda não foi feita",
    auditClean_one: "Nenhuma vulnerabilidade conhecida em {{count}} pacote",
    auditClean_many: "Nenhuma vulnerabilidade conhecida em {{count}} de pacotes",
    auditClean_other: "Nenhuma vulnerabilidade conhecida em {{count}} pacotes",
    auditFound_one: "{{count}} vulnerabilidade conhecida, {{components}} pacotes verificados",
    auditFound_many: "{{count}} de vulnerabilidades conhecidas, {{components}} pacotes verificados",
    auditFound_other: "{{count}} vulnerabilidades conhecidas, {{components}} pacotes verificados",
    auditAt: "Última verificação: {{day}}, {{time}}",
    auditFailed: "A verificação não terminou. Mensagem do Hermes:",
    auditStartFailed: "Não foi possível iniciar a verificação. Tenta novamente.",
    auditPrivacy:
      "O Hermes verifica os pacotes usados neste computador pelo próprio Hermes, pelos seus plugins e pelas ligações do Bot predefinido. Envia apenas os nomes e as versões dos pacotes à OSV.dev, uma base de dados pública de vulnerabilidades.",
    fixedIn: "Corrigida em {{versions}}",
    noFix: "Ainda sem versão corrigida",
    severity: {
      critical: "Crítica",
      high: "Alta",
      moderate: "Moderada",
      low: "Baixa",
      unknown: "Sem classificação",
    },
  },
  logs: {
    title: "Registos",
    intro:
      "As linhas mais recentes, com a última no fim. Podem conter o que um Bot leu ou escreveu, por isso só tu as vês.",
    source: "Registo",
    bot: "Bot",
    level: "Nível",
    search: "Pesquisar",
    searchHint: "Mostra só as linhas com estas palavras.",
    refresh: "Recarregar",
    sources: {
      errors: "Erros",
      agent: "Trabalho dos Bots",
      gateway: "Gateway",
      mcp: "Ligações",
      update: "Atualizações do Hermes",
      server: "Servidor do Novogent",
    },
    levels: {
      all: "Todos",
      info: "Informação",
      warning: "Avisos",
      error: "Erros",
    },
    lines: "Linhas do registo",
    empty: "Nenhuma linha corresponde.",
    noServerLog:
      "Aqui, este servidor não está instalado como serviço, por isso o registo fica onde o Novogent foi iniciado.",
    failed: "Não foi possível ler o registo.",
  },
  server: {
    title: "Servidor",
    intro: "Como está o Hermes a funcionar neste computador.",
    status: "Estado",
    healthy: "Tudo a funcionar bem",
    degraded: "A precisar de atenção",
    hermes: "Hermes",
    plugin: "Plugin do Novogent",
    pluginOff: "Não está ativo",
    pluginStopped:
      "As funcionalidades do espaço de trabalho ficam ocultas até o plugin estar ativo. Numa conversa, pede a {{name}} que ative o plugin novogent no Hermes.",
    background: "Apps de mensagens e rotinas",
    running: "A funcionar",
    stopped: "Parou",
    backgroundStopped:
      "As rotinas e as apps de mensagens ficam à espera até isto voltar a funcionar. Pede a {{name}}, numa conversa, que o inicie.",
    storage: "Armazenamento",
    storageOk: "Em bom estado",
    storageDegraded: "A precisar de atenção",
    unknown: "Desconhecido",
    apps: "Apps de mensagens",
    appsCount: "{{connected}} de {{configured}} com ligação",
    memory: "Memória RAM",
    disk: "Disco",
    free: "{{free}} livres de {{total}}",
    memoryElevated: "Há pouca memória RAM livre. Os Bots podem ficar mais lentos.",
    memoryCritical: "A memória RAM está quase cheia. O Hermes pode parar até alguma ficar livre.",
    diskElevated: "Há pouco espaço livre em disco.",
    diskCritical:
      "O disco está quase cheio. O novo trabalho pode não ficar guardado até libertares espaço.",
    data: "Onde o Hermes guarda os dados",
    dataLine:
      "É aqui que o Hermes guarda as conversas, a memória, as rotinas e o quadro de tarefas deste computador.",
    update: "Atualizações do Hermes",
    checking: "A verificar…",
    upToDate: "Atualizado",
    updateAvailable: "Há um Hermes mais recente",
    behind_one: "{{count}} alteração em atraso",
    behind_many: "{{count}} de alterações em atraso",
    behind_other: "{{count}} alterações em atraso",
    updateUnknown: "De momento, não é possível procurar atualizações.",
  },
  workspaces: {
    title: "Outros espaços de trabalho neste servidor",
    refresh: "Recarregar espaços de trabalho",
    loadFailed:
      "Não foi possível carregar a lista de espaços de trabalho. Experimenta recarregá-la.",
    empty: "Este é o único espaço de trabalho neste servidor.",
    name: "Nome do novo espaço de trabalho",
    hint: "Cada espaço de trabalho tem as suas próprias contas, Bots e ficheiros.",
    invalid: "Introduz um nome com 1 a 80 caracteres.",
    create: "Criar espaço de trabalho",
    making:
      "Isto pode demorar cerca de um minuto e depois abre sozinho. Se saíres desta página, a preparação continua e podes abrir o espaço de trabalho nas Definições.",
    steps: {
      hermes: "O seu próprio lugar no Hermes",
      plugin: "A ligação entre o Hermes e o Novogent",
      start: "A base de dados e o primeiro arranque",
    },
    createFailed:
      "Não foi possível confirmar o novo espaço de trabalho. Verifica a lista antes de tentares novamente.",
    open: "Abrir",
    openNamed: "Abrir {{name}}",
    openFailed: "Não foi possível abrir este espaço de trabalho. Tenta novamente.",
    unavailable: "Indisponível. Recarrega a lista para voltares a verificar.",
  },
  machines: {
    title: "Computadores com Hermes",
    primary: "Este servidor",
    unnamed: "Computador {{id}}",
    add: "Emparelhar outro computador",
    empty: "Ainda não há computadores emparelhados.",
    refresh: "Recarregar computadores",
    loadFailed: "Não foi possível carregar os computadores associados a este espaço de trabalho.",
    state: {
      online: "Online",
      pending: "Verificações pendentes",
      offline: "Offline",
      paused: "Em pausa",
      unpaired: "Por emparelhar",
    },
    pending:
      "O trabalho fica em espera até o Novogent verificar as regras, os orçamentos, os plugins e o acesso aos ficheiros do espaço de trabalho.",
    paused: "Volta a ligar este computador para que recupere o acesso ao espaço de trabalho.",
    unpaired: "Cria um novo código de emparelhamento para voltares a ligar este computador.",
    address: "Endereço do computador",
    version: "Versão do Hermes",
    identity: "ID da instalação do Hermes",
    seen: "Última ligação",
    never: "Nunca",
    capabilities: "Funcionalidades comunicadas",
    pluginFailed: "Não foi possível verificar o plugin do Novogent.",
    noModules: "Sem módulos",
    roster: "Lista de Bots",
    busyInput: "Mensagens enquanto um Bot trabalha",
    none: "Nenhuma",
    name: "Nome do computador",
    invalid:
      "Usa de 1 a 64 caracteres. Podes usar letras, números, espaços, pontos, underscores, hífenes e parênteses.",
    create: "Obter código",
    pairHelp:
      "Abre o instalador do programa de ligação no outro computador. Introduz o endereço HTTPS do teu espaço de trabalho e este código, que só serve uma vez.",
    expires: "Este código expira às {{time}} e desaparece quando fechares esta janela.",
    expired: "O código expirou. Fecha esta janela e pede um novo.",
    pairFailed:
      "Não foi possível obter um código. Verifica a lista de computadores antes de tentares novamente.",
    rename: "Mudar o nome",
    save: "Guardar nome",
    test: "Testar ligação",
    testing: "A testar a ligação…",
    testOk: "O computador respondeu.",
    testFailed:
      "Sem resposta. Confirma que o programa de ligação está a funcionar e tenta novamente.",
    disconnect: "Pausar ligação",
    reconnect: "Voltar a ligar",
    rotate: "Substituir chave de emparelhamento",
    recoveryId: "ID do computador para restaurar a partir de uma cópia de segurança",
    rotateWarning:
      "Assim que criares um código, a chave atual deixa de funcionar. Este computador tem de ser emparelhado de novo para voltar a ligar-se.",
    revoke: "Revogar acesso",
    revokeWarning:
      "Isto remove definitivamente o acesso do computador a este espaço de trabalho. Não é possível anular esta ação. Os dados que estão no outro computador ficam lá.",
    saving: "A guardar as alterações…",
    failed:
      "Não foi possível confirmar a alteração. Recarrega a lista de computadores antes de tentares novamente.",
  },
  maintenanceRisk:
    "A manutenção também pode interromper {{names}}. Volta a ligar os computadores offline e coordena a atualização ou a reparação nos que partilham o Hermes.",
  unknownMachine: "computador não identificado",
  updates: {
    title: "Atualizações do Novogent",
    notSetUp:
      "As atualizações automáticas não estão configuradas nesta versão, e o Novogent não procura novas versões automaticamente.",
    neverChecked: "Ainda sem verificação",
    checked: "Atualizado. Última verificação: {{time}}.",
    checkedWaiting: "Última verificação: {{time}}",
    check: "Verificar agora",
    checking: "A procurar atualizações…",
    checkFailed: "Não foi possível procurar atualizações. Tenta novamente.",
    loadFailed: "Não foi possível carregar as atualizações do Novogent.",
    problem: {
      unreachable:
        "A última verificação ficou sem resposta. O Novogent volta a tentar dentro de cerca de uma hora.",
      refused:
        "A última verificação encontrou algo que não está assinado por quem faz o Novogent. Não foi usado, e esta versão continua a funcionar.",
      tooNew:
        "Há uma nova versão que esta não consegue ler. Executa novogent update no servidor ou instala a app para computador mais recente.",
      older:
        "A última verificação encontrou uma versão mais antiga do que outra já vista. Não foi usada.",
    },
    quiet: {
      unreached:
        "Há duas semanas que o Novogent não consegue aceder ao seu endereço de atualizações, por isso podem faltar-lhe atualizações de segurança. Verifica a ligação do servidor à internet.",
      old: "Há meses que o Novogent não encontra nada de novo. Se souberes de uma versão mais recente, talvez este servidor não esteja a conseguir encontrá-la.",
    },
    waitingTitle: "Novogent {{version}}",
    urgency: {
      urgent: "Atualização de segurança urgente",
      security: "Atualização de segurança",
      ordinary: "Nova versão",
    },
    when: "A instalação é automática, assim que os teus Bots terminarem o que têm em curso. A partir de: {{from}}. O mais tardar: {{latest}}.",
    postponed:
      "Instalação adiada até: {{from}}. Depois disso, é automática. O mais tardar: {{latest}}.",
    hold: {
      ordinary: "Instala-a quando quiseres.",
      hermes:
        "Precisa do Hermes {{hermes}} ou mais recente. Atualiza primeiro o Hermes, mais abaixo. Não é possível anular uma atualização do Hermes, por isso o Novogent não a faz automaticamente.",
      shared:
        "Outro Novogent neste computador usa o mesmo Hermes, por isso a instalação não é automática. Escolhe uma boa altura e instala a nova versão aqui.",
      off: "A instalação automática está desativada, por isso esta versão está à tua espera.",
      takenBack: "Alguém voltou à versão anterior, por isso esta não é instalada automaticamente.",
      failed:
        "A instalação falhou várias vezes, por isso o Novogent não volta a tentar automaticamente.",
    },
    way: {
      container:
        "Este Novogent funciona a partir de uma imagem do Docker. Para teres novas versões, atualiza a imagem no sítio onde a tens alojada.",
      noService:
        "Este servidor não tem um serviço em segundo plano, por isso não consegue reiniciar-se. Para teres novas versões, executa novogent update no servidor.",
      development: "Esta é uma cópia de desenvolvimento. As novas versões chegam com o código.",
      workspace:
        "O primeiro espaço de trabalho deste servidor trata das atualizações de todos. Para as veres, abre as definições desse espaço.",
    },
    notes: "O que muda",
    install: "Instalar agora",
    postpone: "Adiar um dia",
    installHint:
      "Durante a instalação, o Novogent fica indisponível um ou dois minutos. Os teus Bots continuam a trabalhar.",
    failedAction: "Algo correu mal. A página já mostra o estado atual.",
    running: {
      starting: "A instalar o Novogent {{version}}. A preparar…",
      downloading: "A instalar o Novogent {{version}}. A transferir…",
      checking: "A instalar o Novogent {{version}}. A verificar a transferência…",
      installing:
        "A instalar o Novogent {{version}}. O Novogent vai ficar indisponível um ou dois minutos…",
    },
    lastDone: "Instalação do Novogent {{version}} concluída: {{time}}.",
    lastFailed: "Instalação do Novogent {{version}} não concluída: {{time}}. {{why}}",
    why: {
      busy: "Estava em curso uma cópia de segurança ou outra alteração. O Novogent volta a tentar.",
      download: "A transferência não terminou.",
      refused: "O ficheiro transferido não era a versão assinada, por isso não foi usado.",
      hermes: "Precisa de um Hermes mais recente.",
      update: "A versão anterior continua a funcionar.",
      interrupted: "Foi interrompida a meio, e a versão anterior continua a funcionar.",
    },
    automatic: "Instalar atualizações de segurança automaticamente",
    automaticHint:
      "Recebes uma mensagem antes e depois de cada uma. As outras atualizações esperam até as instalares.",
    automaticFailed: "Não foi possível fazer a alteração. Tenta novamente.",
    tell: {
      willTitle: "O Novogent {{version}} corrige um problema de segurança",
      willBody:
        "A instalação é automática, assim que os teus Bots terminarem o que têm em curso. A partir de: {{from}}. O mais tardar: {{latest}}. Podes adiá-la em Definições > Servidor.\n\n{{notes}}",
      newTitle: "Já saiu o Novogent {{version}}",
      newBody: "Instala-o em Definições > Servidor quando te der jeito.\n\n{{notes}}",
      needsTitle: "O Novogent {{version}} corrige um problema de segurança e precisa de ti",
      needs: {
        hermes:
          "Precisa do Hermes {{hermes}} ou mais recente. Não é possível anular uma atualização do Hermes. Em Definições > Servidor, atualiza primeiro o Hermes e depois instala o Novogent.",
        shared:
          "Outro Novogent neste computador usa o mesmo Hermes, por isso a instalação não é automática. Escolhe uma boa altura e instala a nova versão em Definições > Servidor.",
        off: "A instalação automática está desativada. Instala a nova versão em Definições > Servidor.",
        container:
          "Este Novogent funciona a partir de uma imagem do Docker. Atualiza a imagem no sítio onde a tens alojada.",
        noService: "Para instalares a nova versão, executa novogent update no servidor.",
      },
      doneTitle: "O Novogent {{version}} está instalado",
      doneBody: "Substituiu a versão {{from}}. Já está tudo a funcionar novamente.",
      failedTitle: "Não foi possível instalar o Novogent {{version}}",
      failedBody:
        "A versão {{from}} continua a funcionar, e o Novogent não volta a tentar automaticamente. Vê o que aconteceu em Definições > Servidor.",
      failedAgain:
        "A versão {{from}} continua a funcionar. O Novogent volta a tentar automaticamente. Vê o que aconteceu em Definições > Servidor.",
      quietTitle: "Podem faltar atualizações ao Novogent",
      quietBody:
        "Há muito tempo que este servidor não recebe um novo aviso de atualização. Vê porquê em Definições > Servidor.",
    },
  },
  hermesUpdate: {
    start: "Atualizar",
    startUntested: "Atualizar mesmo assim",
    untested: "Já saiu o Hermes {{version}}, ainda não testado com este Novogent",
    untestedAny: "Já saiu um Hermes mais recente, ainda não testado com este Novogent",
    untestedHint:
      "A versão testada vai chegar com uma atualização do Novogent. Se atualizares o Hermes agora, algumas partes do Novogent podem deixar de funcionar, e o Novogent não consegue repor a versão anterior do Hermes.",
    ahead: "O Hermes {{version}} é mais recente do que as versões testadas com este Novogent",
    aheadFine:
      "Tudo o que o Novogent usa continua lá. Uma mudança no comportamento do Hermes não apareceria aqui.",
    aheadUnknown: "O Novogent não conseguiu verificar se tudo o que usa continua lá.",
    aheadAffected:
      "Estas partes podem não funcionar até o Novogent ser atualizado: {{parts}}. O Hermes já não oferece algo de que precisam.",
    part: {
      connection: "a ligação ao Hermes",
      plugin: "o plugin do Novogent no Hermes",
      chat: "conversas",
      bots: "Bots",
      groups: "grupos",
      models: "modelos e contas",
      connections: "ligações",
      passwords: "palavras-passe e chaves",
      abilities: "capacidades",
      tasks: "tarefas",
      routines: "rotinas",
      memory: "memória",
      files: "ficheiros",
      messaging: "apps de mensagens",
      computer: "o computador dos Bots",
      voice: "voz",
      apps: "apps",
      settings: "definições do servidor",
    },
    starting: "A iniciar a atualização…",
    waiting:
      "À espera de que o trabalho em curso termine: {{names}}. Até lá, o Hermes não altera nada.",
    waitingAnyone: "À espera de que o trabalho em curso termine. Até lá, o Hermes não altera nada.",
    waitLeft_one:
      "Se o trabalho durar mais de {{count}} minuto, a atualização para sem alterar nada.",
    waitLeft_many:
      "Se o trabalho durar mais de {{count}} de minutos, a atualização para sem alterar nada.",
    waitLeft_other:
      "Se o trabalho durar mais de {{count}} minutos, a atualização para sem alterar nada.",
    stopWork: "Parar o trabalho e atualizar agora",
    cancel: "Cancelar atualização",
    cancelling: "A cancelar a atualização…",
    updating: "A atualizar o Hermes…",
    fitting: "O Hermes está atualizado. O Novogent está a preparar-se para o usar…",
    steps: "Passos do Hermes",
    passed: "Essa opção já não está disponível.",
    restarting: "O novo Hermes está instalado. O Novogent está a reiniciar para o usar…",
    restartingVersion:
      "O Hermes {{version}} está instalado. O Novogent está a reiniciar para o usar…",
    done: "O novo Hermes está pronto, e os teus Bots já respondem outra vez.",
    doneVersion: "O Hermes {{version}} está pronto, e os teus Bots já respondem outra vez.",
    note: "O Hermes deixou uma coisa para fazeres:",
    notReached:
      "O Hermes foi atualizado, mas ainda não responde ao Novogent. Repara a ligação para o teres de volta.",
    failed: "A atualização não terminou. Se um Bot não responder, repara a ligação.",
    refused: "O Hermes não iniciou a atualização.",
    lost: "O Novogent perdeu o rasto da atualização. Volta a verificar daqui a pouco e, se um Bot não responder, repara a ligação.",
    cancelled: "Atualização cancelada. Nada mudou.",
    notInstalled:
      "Este servidor não funciona a partir de uma instalação que o Novogent possa atualizar, por isso o Hermes atualiza-se onde foi instalado.",
    elsewhere:
      "Este Hermes não se atualiza aqui, mas com aquilo que o executa, por exemplo a imagem do container.",
    hermesSays: "Mensagem do Hermes",
  },
  whatsNew: {
    title: "Novidades",
    heading: "Novidades do Novogent {{version}}",
    intro: "O Novogent foi atualizado. Eis o que há de novo.",
    row: "Novidades",
    rowHint: "O que esta versão do Novogent trouxe",
    done: "Percebi",
    open: "Abrir",
    notes: {
      makingBot: {
        title: "Vê um novo Bot a preparar-se",
        body: "Enquanto o Hermes configura um novo Bot, a página mostra cada passo à medida que termina. Podes sair: o Bot é criado na mesma.",
      },
      languageLook: {
        title: "O teu idioma e o teu tema desde o início",
        body: "Quem chega escolhe primeiro o idioma e o tema no seu dispositivo. O idioma começa por ser o do dispositivo ou, se não estiver disponível, o inglês.",
      },
      securityUpdates: {
        title: "Atualizações de segurança automáticas",
        body: "O Novogent já instala as suas próprias atualizações de segurança e avisa o proprietário, que pode desativar esta opção em Definições > Servidor. Onde a instalação automática não é possível, como no Docker, o proprietário recebe um aviso com o que tem de fazer.",
      },
      botsCall: {
        title: "Os Bots podem ligar-te",
        body: "Um Bot pode ligar-te no Novogent quando lhe pedires ou quando houver algo importante. Tu escolhes que Bots podem ligar, e quando.",
      },
      setupInChat: {
        title: "Configuração em conversa com um Bot",
        body: "Na conversa, o Bot principal guia o proprietário pela configuração e, depois de um sim, trata da maior parte por conta própria.",
      },
      designedCards: {
        title: "Cartões mais bonitos dos teus Bots",
        body: "O que um Bot desenha numa resposta aparece agora num cartão com margens, tipos de letra e ícones próprios. Os Bots partem de quinze designs prontos e ficam a saber quando o texto é difícil de ler ou sai do cartão.",
      },
      cardsEverywhere: {
        title: "Cartões que não dependem de nada externo",
        body: "Um cartão desenhado por um Bot já não espera por tipos de letra ou estilos de outro site, e também aparece quando abres o Novogent num endereço sem https.",
      },
      repliesStay: {
        title: "As respostas ficam onde estão",
        body: "Uma resposta, ou uma página que tenhas aberto a partir dela em ecrã inteiro, já não se fecha nem desaparece por instantes quando o Bot começa logo a resposta seguinte.",
      },
      onAMac: {
        title: "Testado num Mac",
        body: "O Novogent já foi testado num Mac com processador Apple: a app para computador, o servidor em segundo plano, as atualizações e o Cloudflare Tunnel.",
      },
      pullToRefresh: {
        title: "Puxar para recarregar no telemóvel",
        body: "Na app adicionada ao ecrã principal do telemóvel, puxa uma página para baixo a partir do topo para a recarregares na versão mais recente.",
      },
      pagesAfterUpdate: {
        title: "As páginas abrem depois de uma atualização",
        body: "Uma página que ficou aberta desde antes de uma atualização carrega a nova versão automaticamente, em vez de parar num erro.",
      },
      memoryCap: {
        title: "A memória funciona com mais modelos",
        body: "A memória pede agora a resposta a cada modelo da forma que ele espera, por isso modelos como o DeepSeek já conseguem aprender com as conversas.",
      },
      notePlaces: {
        title: "As notificações abrem no sítio certo",
        body: "A resposta de um Bot abre a conversa nessa resposta, também na app adicionada ao ecrã principal do telemóvel, e um pedido para assumires o controlo de um computador abre esse pedido.",
      },
      memoryFormat: {
        title: "A memória aprende com mais modelos",
        body: "Se um modelo de memória recusar o formato de resposta pedido, responde agora sem ele, e a memória guarda o que aprende nas conversas.",
      },
      liveChat: {
        title: "Respostas que podes acompanhar",
        body: "Uma resposta aparece à medida que o Bot a escreve, também no telemóvel. Uma mensagem editada aparece logo, e o texto dos passos de um Bot pode ser copiado.",
      },
      pauseAll: {
        title: "Pausar tudo",
        body: "Um só botão põe todos os Bots em espera: as rotinas e as novas respostas aguardam até alguém retomar, e o trabalho já em curso termina.",
      },
      forYou: {
        title: "Para ti em lista",
        body: "O que está à tua espera aparece numa só lista, com o mais recente em primeiro. Cada item abre ao lado, e é lá que respondes ou anulas a resposta.",
      },
      views: {
        title: "Vistas para os dados de um Bot",
        body: "Os Bots podem reutilizar uma vista guardada para mostrar resultados nas respostas. Abre Vistas para veres ou removeres as do teu espaço de trabalho.",
      },
      calls: {
        title: "Chamadas que te ouvem em direto",
        body: "Numa chamada, o Bot ouve-te enquanto falas, responde no teu idioma e começa a falar enquanto o áudio ainda está a ser criado.",
      },
      planBudget: {
        title: "O que resta de um plano",
        body: "Se um Bot é pago por um plano, a página Orçamento mostra quanto desse plano está por usar.",
      },
      restoreBackup: {
        title: "Restaurar uma cópia de segurança na app",
        body: "Na página Cópias de segurança, podes restaurar o espaço de trabalho a partir de uma cópia ou pedir a um Bot que o faça.",
      },
      usageHistory: {
        title: "Histórico de utilização",
        body: "O que os Bots custaram e os tokens que usaram, por serviço, modelo e Bot, nos últimos 7, 30 ou 90 dias.",
      },
      pageLinks: {
        title: "Links para a página certa",
        body: "Quando um Bot te indica uma definição, o link abre essa página na app. Se vier sozinho, aparece como cartão.",
      },
      reviews: {
        title: "Revê as opções de um Bot uma a uma",
        body: "Aprova, altera com uma nota ou salta cada opção que um Bot te peça para rever e depois envia tudo de uma vez.",
      },
      tasksLine: {
        title: "As tarefas por fazer de um Bot acima da conversa",
        body: "Uma linha acima do campo de mensagem lista o que o Bot ainda tem por fazer, e podes abrir cada tarefa a partir dela.",
      },
      learning: {
        title: "Escolhe como um Bot aprende",
        body: "Na página de memória de um Bot, ativa ou desativa a aprendizagem por conta própria, ou escolhe que o Bot te pergunte antes de memorizar algo.",
      },
      filePanel: {
        title: "Os ficheiros abrem ao lado da conversa",
        body: "Um ficheiro entregue por um Bot abre no painel lateral, para o leres sem saíres da conversa.",
      },
    },
  },
  about: {
    title: "Acerca de",
    versionRow: "Versão",
    hermes: "Hermes",
    connection: "Ligação",
    connected: "Ligado",
    notConnected: "Sem ligação",
    chats: "Onde ficam as tuas conversas",
    chatsLine: "No Hermes, neste servidor.",
    license: "Licença",
    licenseLine:
      "PolyForm Noncommercial 1.0.0. Para uso comercial, é precisa uma licença comercial do Novogent.",
    diagnostics: "Transferir ficheiro de diagnóstico",
    diagnosticsPreparing: "A preparar…",
    diagnosticsFooter:
      "Versões e definições para o apoio técnico. As chaves aparecem apenas como definidas ou não definidas, e o ficheiro não inclui mensagens, memória nem ficheiros teus. Nada é enviado.",
    diagnosticsFailed: "Não foi possível preparar o ficheiro de diagnóstico. Tenta novamente.",
  },
};
