import type { Translated } from "../../translation";

export const installer: Translated = {
  common: {
    yes: "sim",
    no: "não",
    cancelled:
      "Interrompido. As etapas já concluídas continuam valendo; execute o comando de novo para continuar.",
    needsAnswer:
      "Falta a resposta para “{{question}}”. Execute o comando em um terminal ou passe a resposta como opção (novogent help).",
  },
  companion: {
    title: "Conectar o Hermes a um espaço de trabalho existente",
    origin:
      "Informe o endereço HTTPS do espaço de trabalho. No próprio servidor, dá para usar http://127.0.0.1 com a porta do servidor.",
    name: "Dê um nome à instalação do Hermes neste computador. Para reconectar, use o mesmo nome.",
    invalidName:
      "Use de 1 a 32 caracteres: letras minúsculas de a a z, números ou hifens. Comece com uma letra ou um número.",
    invalidOrigin: "Informe só o endereço do espaço de trabalho. Conexões remotas exigem HTTPS.",
    secret:
      "Informe o código de pareamento de uso único que está em Configurações > Servidor no seu espaço de trabalho.",
    code: "Informe o código de pareamento completo.",
    restore:
      "Restaurar neste computador uma instalação perdida do Hermes a partir de um backup do espaço de trabalho?",
    renewCode:
      "Em Configurações > Servidor, renove o código da instalação perdida e informe aqui. É ele que identifica o espaço de trabalho.",
    backupFile: "Informe o caminho completo do backup .age do proprietário neste computador.",
    invalidFile: "Informe o caminho completo de um arquivo .age que exista.",
    installation: "Copie o ID da instalação perdida em Configurações > Servidor e informe aqui.",
    invalidInstallation: "Informe o ID completo da instalação, com os hifens.",
    restoring: "Restaurando a instalação do Hermes escolhida",
    restoreFailed:
      "Não foi possível restaurar esta instalação. Confira o backup, o espaço de trabalho e o ID da instalação. Para restaurar outra, use um novo nome.",
    incomplete:
      "Esta pasta já tem dados. Para restaurar o backup, comece de novo com um nome ainda não usado.",
    retry:
      "Esta instalação está esperando o pareamento. Abra o instalador, use o mesmo nome e o mesmo endereço do espaço de trabalho e renove o código desta instalação em Configurações > Servidor.",
    foreign: "Este nome já é de outro espaço de trabalho. Escolha outro.",
    busy: "Esta instalação do Hermes já está em pareamento ou manutenção. Espere terminar.",
    protected:
      "Esta pasta tem instalações separadas do Hermes. Remova o Novogent sem excluir os dados.",
    options:
      "A manutenção desta conexão não exige atualizar o Hermes nem excluir os dados dela. Execute sem --hermes e --purge.",
    missing: "Nenhuma instalação pareada com esse nome. Confira o nome ou pareie o Hermes de novo.",
    incompatible:
      "Esta instalação precisa do Hermes {{min}} ou mais recente, com o cliente do gateway. Confira a versão instalada neste computador.",
    working:
      "Não foi possível confirmar que os Bots estão livres. Confira o Hermes e espere terminar o que estiver em andamento.",
    older:
      "Este pacote é mais antigo que a versão instalada. Use rollback com o mesmo nome de instalação.",
    affected: "Bots afetados por esta alteração em {{name}}: {{bots}}.",
    maintained: "{{name}} se reconectou ao espaço de trabalho com o Novogent {{version}}.",
    removed:
      "Serviço de conexão e versões instaladas removidos. A pasta do Hermes, o pareamento e o espaço de trabalho continuam intactos.",
    maintenanceFailed:
      "A manutenção falhou. Confira os arquivos desta instalação e a conexão com o espaço de trabalho antes de tentar de novo.",
    recovered:
      "A versão anterior foi restaurada. Execute o comando de novo para repetir a alteração.",
    recoveryFailed:
      "Não foi possível concluir a recuperação. Confira o Hermes e a conexão com o espaço de trabalho e execute repair com o mesmo nome.",
    unavailable: "Este computador não consegue manter um serviço em segundo plano.",
    pairing: "Verificando o espaço de trabalho e a instalação do Hermes",
    failed:
      "Não foi possível verificar a conexão. Confira o endereço e peça um novo código a um proprietário do espaço de trabalho.",
    done: "Hermes pareado. Acompanhe a verificação de acesso em Configurações > Servidor.",
  },
  help: {
    companion: "Conecta uma instalação separada do Hermes a um espaço de trabalho existente",
    usage: "Uso: novogent <command> [opções]",
    onboard: "Instala o Novogent neste computador ou refaz a instalação",
    doctor: "Verifica este computador, o Hermes e a instalação, sem alterar nada",
    repair: "Localiza o Hermes de novo e corrige o que impede o Novogent de se conectar a ele",
    status: "Mostra a instalação e se ela responde",
    control: "Inicia, para ou reinicia o servidor (e o túnel)",
    logs: "Mostra a saída do servidor; -f acompanha ao vivo, --tunnel mostra a do túnel",
    update:
      "Instala esta versão e reinicia; antes, atualiza o Hermes se esta versão exigir ou com --hermes",
    updateCheck:
      "Testa a atualização em uma cópia dos dados e diz o que ela faria; a versão em execução continua como está",
    rollback: "Volta para a versão instalada antes desta",
    connect: "Muda como as pessoas acessam o Novogent",
    quick:
      "Abre um endereço público temporário, sem conta na Cloudflare, até você pressionar Ctrl+C",
    serve: "Executa o servidor neste terminal (é o que o serviço executa)",
    uninstall: "Remove os serviços e as versões instaladas; --purge exclui também os dados",
    backup: "Faz agora um backup da instalação inteira, igual ao agendado",
    restore: "Troca os dados desta instalação pelos de um backup e pede a chave de recuperação",
    options: "Opções:",
    home: "Pasta da instalação (~/.novogent por padrão)",
    lang: "Idioma destas mensagens",
    yes: "Não pergunta nada e aceita a resposta padrão de cada pergunta",
    access: "Como as pessoas acessam o Novogent, sem perguntar",
    memory: "Prepara ou não o Honcho da memória no Docker, sem perguntar",
  },
  system: {
    title: "Este computador",
    checking: "Verificando este computador",
    checked: "Computador verificado",
    lowMemory:
      "Este computador tem menos de 2 GB de memória RAM. Os Bots podem ficar lentos ou parar.",
    lowDisk: "Há menos de 5 GB livres no disco.",
    inContainer:
      "Isto parece ser um contêiner. Nesse caso, a imagem do Novogent (deploy/docker) é o caminho mais simples.",
  },
  node: {
    looking: "Procurando o Node que vai executar o servidor do Novogent",
    hermes: "Node {{version}} do Hermes",
    system: "Node {{version}} deste computador ({{path}})",
    installing: "Pedindo ao Hermes para instalar o Node dele",
    installFailed: "O Hermes não conseguiu instalar o Node (código de saída {{code}}).",
    missing:
      "Nem o Hermes nem este computador têm o Node {{min}} ou mais recente, e o Hermes não conseguiu instalar.",
  },
  report: {
    os: "{{name}} ({{arch}})",
    memory: "Memória RAM: {{free}} GB livres de {{total}} GB",
    disk: "Disco: {{free}} GB livres",
    service: "Serviços em segundo plano: {{manager}}",
    serviceNone:
      "Sem gerenciador de serviços em segundo plano; o Novogent só funciona enquanto um terminal estiver aberto",
    linger:
      "Os serviços de {{user}} param quando a sessão termina. Para o Novogent continuar funcionando, execute uma vez: sudo loginctl enable-linger {{user}}",
    container: "Em execução dentro de um contêiner",
    root: "Em execução como root. Para os Bots, uma conta de usuário comum é mais segura.",
    tools: "Encontrado: {{tools}}",
    hermesNone: "Não há Hermes neste computador",
    hermesBroken: "não funciona: {{error}}",
    hermesMethod: "instalado com {{method}} em {{dir}}",
    hermesOld: "mais antigo que o {{min}}, a versão mínima do Hermes para o Novogent",
    hermesNoClient: "este Hermes não tem o cliente do gateway para Node; atualize",
    hermesDesktop: "O app do Hermes para computador está instalado: {{path}}",
    hermesContainer: "Há um contêiner do Hermes em execução: {{name}}",
    homeMissing: "{{path}} ainda não existe",
    home: "{{path}}",
    homeProfiles_one: "{{count}} agente: {{names}}",
    homeProfiles_many: "{{count}} de agentes: {{names}}",
    homeProfiles_other: "{{count}} agentes: {{names}}",
    homeModel: "Modelo: {{model}} ({{provider}})",
    homeNoModel: "Nenhum modelo escolhido ainda",
    homeGatewayUp: "Gateway em execução (v{{version}})",
    homeGatewayDown: "Gateway parado",
    homePluginOn: "Plugin do Novogent ativado ({{target}})",
    homePluginOff: "Plugin do Novogent presente, mas desativado ({{target}})",
    homeBotMode: "Já abriga os Bots do Novogent",
  },
  hermes: {
    title: "Hermes",
    looking: "Procurando o Hermes",
    shared:
      "Operação interrompida: alterar o Hermes poderia atrapalhar o trabalho em {{names}}. Antes de atualizar ou reparar, confira quais instalações usam o mesmo Hermes.",
    unknown: "uma instalação local não identificada",
    found_one: "{{count}} instalação do Hermes encontrada",
    found_many: "{{count}} de instalações do Hermes encontradas",
    found_other: "{{count}} instalações do Hermes encontradas",
    oldQuestion: "O Hermes {{version}} é mais antigo que o {{min}}. O que você quer fazer?",
    update: "Atualizar este Hermes",
    install: "Instalar um novo Hermes com o instalador oficial",
    stop: "Parar por aqui",
    stopHint: "Instale o Hermes por conta própria e tente de novo",
    missingQuestion: "Este computador não tem um Hermes que o Novogent possa usar. Instalar agora?",
    namedBroken:
      "O Hermes escolhido para o Novogent não funciona ({{bin}}: {{problem}}). Nada foi alterado. Repare esse Hermes ou escolha outro e tente de novo.",
    namedNoClient:
      "O Hermes escolhido para o Novogent ({{bin}}) não tem o cliente do gateway que o Novogent usa. Nada foi alterado. Atualize esse Hermes ou escolha outro e tente de novo.",
    stopped: "Interrompido. Instale o Hermes ({{url}}) e execute novogent onboard de novo.",
    stopped_app:
      "Interrompido. Instale o Hermes ({{url}}) e depois instale o Novogent neste computador de novo.",
    updating: "Atualizando o Hermes com o atualizador dele",
    updateFailed: "A atualização do Hermes terminou com o código {{code}}.",
    installing: "Executando o instalador do Hermes ({{url}})",
    installFailed: "O instalador do Hermes terminou com o código {{code}}.",
    installed: "Hermes instalado",
    notSettled:
      "Mesmo depois de instalar e atualizar, ainda não há um Hermes que o Novogent possa usar. Para ver o motivo, execute novogent doctor.",
    notSettled_app:
      "Mesmo depois de instalar e atualizar, ainda não há um Hermes que o Novogent possa usar. Para ver o motivo, abra no menu Novogent deste computador > Verificar este computador.",
    preparing: "Preparando o Hermes do espaço de trabalho",
    prepared: "Hermes pronto",
  },
  home: {
    title: "Pastas do Hermes",
    question: "Onde os Bots do espaço de trabalho devem ficar?",
    separate: "Em uma pasta do Hermes só para eles (recomendado)",
    separateHint: "{{path}}; o seu Hermes continua como está",
    existing: "No seu Hermes",
    existingHint_one: "{{path}}; o agente dessa pasta ({{count}}) vira um Bot",
    existingHint_many: "{{path}}; os {{count}} de agentes dessa pasta viram Bots",
    existingHint_other: "{{path}}; os {{count}} agentes dessa pasta viram Bots",
    existingNew: "{{path}}, criada agora",
    sharedGateway: "O gateway do seu Hermes está em execução; o Novogent vai usar o mesmo.",
  },
  workspace: {
    question: "Pasta para os arquivos e projetos dos Bots",
    absolute:
      "Informe um caminho completo: começando com / ou, no Windows, com a letra da unidade.",
    inRepository:
      "{{repository}} é um repositório git. Se os Bots trabalhassem ali, tratariam o repositório como projeto deles.",
  },
  port: {
    invalid: "{{port}} não é um número de porta (1 a 65535).",
    moved: "A porta {{from}} está ocupada; o Novogent vai usar a {{to}}.",
    busy: "Outro programa está usando a porta {{port}}.",
  },
  access: {
    question: "Como as pessoas vão acessar o Novogent?",
    addressUsed: "Outro espaço de trabalho já usa este endereço. Escolha outro.",
    invalidHostname: "Informe um endereço como novogent.example.com, sem https://.",
    local: {
      label: "Só este computador",
      hint: "http://localhost; para acessar de outro lugar, configure quando quiser em Configurações > Acesso remoto ou com novogent connect",
      hint_app:
        "http://localhost; para acessar de outro lugar, configure quando quiser no menu, em Novogent deste computador",
    },
    lan: {
      label: "Rede local",
      hint: "Celulares na mesma rede abrem {{address}}",
      none: "Este computador não tem endereço na rede local.",
      passkeys:
        "Os navegadores só permitem chaves de acesso e notificações em HTTPS ou em localhost. Em um endereço da rede local, entre com uma senha.",
    },
    cloudflare: {
      label: "Cloudflare Tunnel (recomendado para acessar de fora)",
      hint: "Um endereço https fixo no seu domínio, sem abrir portas; exige uma conta na Cloudflare com o domínio nela",
      hostname: "Endereço no seu domínio",
      downloading: "Baixando o cloudflared",
      downloaded: "cloudflared baixado",
      needsLogin:
        "O login na Cloudflare precisa de um navegador. Execute novogent connect em um terminal ou escolha a opção com token (cloudflare-token).",
      loginNote:
        "Uma página da Cloudflare vai abrir no navegador: entre, escolha o domínio e aprove. Se nada abrir, use o link que o cloudflared mostrar.",
      loginFailed: "O login na Cloudflare não foi concluído.",
      downloadFailed: "Não foi possível baixar o cloudflared.",
      creating: "Configurando o túnel",
      tunnelFailed: "Não foi possível configurar o túnel.",
      routing: "Apontando o endereço para o túnel",
      recordExists: "{{host}} já aponta para outro lugar. Apontar para este túnel?",
      routeFailed: "Não foi possível criar o registro DNS.",
    },
    cloudflareToken: {
      label: "Cloudflare Tunnel com token",
      hint: "Crie o túnel no painel da Cloudflare e cole o token aqui; não precisa de navegador neste computador",
      steps:
        "1. No painel da Cloudflare: Zero Trust > Networks > Tunnels > Create a tunnel (Cloudflared).\n2. Adicione um public hostname e, no serviço dele, coloque {{service}}\n3. Copie o token do comando de instalação que aparece lá (o texto longo depois de --token).",
      token: "Token do túnel",
      invalid: "Isso não parece ser um token de túnel.",
    },
    tailscale: {
      label: "Tailscale (rede privada)",
      ready: "Seus dispositivos na tailnet abrem https://{{name}}",
      stopped: "O Tailscale está instalado, mas não conectado. Execute tailscale up antes.",
      missing: "O Tailscale não está instalado (tailscale.com/download).",
      serving: "Ativando o endereço na tailnet",
      serveFailed:
        "O tailscale serve falhou. Talvez seja preciso ativar o HTTPS da tailnet no painel de administração do Tailscale. Para funcionar sem sudo, o Tailscale precisa deste comando uma única vez: sudo tailscale set --operator=$USER",
    },
    proxy: {
      address:
        "Endereço IP do computador do proxy (só nele o Novogent confia para saber quem está acessando)",
      invalidAddress: "Informe um endereço IP, como 192.168.1.10.",
      label: "Meu próprio domínio e proxy reverso",
      hint: "Caddy, nginx, Traefik ou outro proxy na frente deste computador",
      url: "Endereço que as pessoas abrem",
      invalid: "Informe um endereço completo, como https://novogent.example.com.",
      remote:
        "O proxy fica em outro computador? Nesse caso, o Novogent aceita conexões da rede, e não só deste computador.",
      snippet: "Configuração do proxy (também salva em {{folder}})",
    },
  },
  app: {
    installing: "Instalando o Novogent",
    installed: "Novogent {{folder}} instalado",
  },
  plugin: {
    enabling: "Ativando o plugin do Novogent no Hermes",
    enabled: "Plugin ativado",
    keptFolder: "Pasta do plugin mantida como estava",
    keptFolderNote:
      "O Hermes já tem uma pasta plugins/novogent própria, por isso ela ficou como estava. Para usar o plugin desta versão, remova a pasta e repita a operação.",
    reloading: "Carregando o novo plugin no Hermes",
    reloaded_one: "O Hermes já usa o novo plugin em {{count}} Bot",
    reloaded_many: "O Hermes já usa o novo plugin em {{count}} de Bots",
    reloaded_other: "O Hermes já usa o novo plugin em {{count}} Bots",
    noGateway: "O gateway do Hermes está parado; o novo plugin será carregado quando ele iniciar",
    notReloaded: "O Hermes continua com o plugin anterior",
    reloadFailed:
      "O Hermes continua com o plugin anterior até o gateway reiniciar (hermes gateway restart). Bots afetados: {{bots}}.",
    reloadFailed_app:
      "O Hermes continua com o plugin anterior até o gateway reiniciar, por exemplo quando este computador for reiniciado. Bots afetados: {{bots}}.",
  },
  gateway: {
    installing: "Configurando o gateway do Hermes como serviço",
    installed: "Serviço do gateway do Hermes pronto",
    failed:
      "Não foi possível configurar o serviço do gateway do Hermes; o servidor do Novogent inicia o gateway quando precisar",
    stopping: "Parando o gateway do Hermes que atende os Bots do Novogent",
    stopped: "Gateway do Hermes parado",
    notStopped:
      "O gateway do Hermes não parou; os Bots dele continuam trabalhando até ele encerrar",
    checking: "Verificando a conexão do Novogent com o Hermes",
    reachable: "O Novogent está conectado ao Hermes",
    unreachable: "O Novogent está sem conexão com o Hermes",
    reasonTitle: "Resposta do Hermes",
    repairLater:
      "Os Bots só respondem depois que o Novogent se conectar ao Hermes. Quando a causa acima estiver resolvida, novogent repair verifica e corrige a conexão.",
    repairLater_app:
      "Os Bots só respondem depois que o Novogent se conectar ao Hermes. Quando a causa acima estiver resolvida, abra no menu Novogent deste computador > Reparar a conexão com o Hermes para verificar e corrigir.",
  },
  service: {
    installing: "Configurando o serviço em segundo plano",
    installed: "Serviço pronto ({{manager}})",
    starting: "Iniciando o Novogent",
    started: "Novogent iniciado",
    unavailable:
      "Este computador não tem gerenciador de serviços em segundo plano; inicie o Novogent por conta própria.",
    linger:
      "Os serviços de {{user}} param quando a sessão termina. Para o Novogent continuar funcionando, execute uma vez: sudo loginctl enable-linger {{user}}",
    lingerOn: "O Novogent continua em execução depois que você encerra a sessão",
    runYourself: "Inicie o Novogent com",
  },
  health: {
    waiting: "Esperando o servidor responder",
    up: "O servidor está respondendo (v{{version}})",
    timeout: "O servidor não respondeu em 90 segundos",
    failed: "O Novogent não iniciou.",
    logsTitle: "Veja o motivo com",
  },
  done: {
    title: "O Novogent está pronto",
    open: "Abra {{url}}",
    addresses: "Ele também responde em:",
    ownerLink:
      "Crie a conta de proprietário do espaço de trabalho neste link, que já leva o código de configuração:",
    ownerCode: "Código de configuração, se você digitar o endereço: {{code}}",
    model: "Depois, o app pede uma conta de modelo, e o primeiro Bot espera você na conversa dele.",
    connectLater: "Para acessar pelo celular ou de outro lugar: novogent connect",
    outro: "Pronto.",
  },
  onboard: {
    title: "Novogent {{version}}",
    again:
      "O Novogent {{version}} já está instalado em {{home}}. Esta execução mantém os dados do espaço de trabalho e altera só o que você escolher.",
    applying: "Instalando",
    stopped: "Instalação interrompida.",
  },
  doctor: {
    title: "Verificação do Novogent",
    noInstall: "O Novogent ainda não está instalado em {{home}} (novogent onboard).",
    noInstall_app: "O Novogent ainda não está instalado em {{home}}.",
    done: "Verificação concluída; nada foi alterado.",
  },
  status: {
    title: "Instalação",
    version: "Versão {{version}} ({{root}})",
    address: "Endereço: {{url}}",
    access: "Forma de acesso: {{kind}}",
    workspace: "Pasta de trabalho: {{path}}",
    hermes: "Hermes: {{bin}}, pasta {{home}}",
    server: "Serviço do servidor: {{state}}",
    tunnel: "Serviço do túnel: {{state}}",
    noService: "Sem serviço em segundo plano; iniciado manualmente",
    up: "Respondendo (v{{version}})",
    down: "Não responde",
    ownerLink: "Cadastro do proprietário (até a primeira conta): {{link}}",
    memory: "Memória (Honcho): {{url}}, {{state}}",
    memoryUp: "em execução",
    memoryDown: "parado",
    memoryUnknown: "o Docker não responde",
    kinds: {
      local: "só este computador",
      lan: "rede local",
      cloudflare: "Cloudflare Tunnel",
      "cloudflare-token": "Cloudflare Tunnel com token",
      tailscale: "Tailscale",
      proxy: "domínio próprio e proxy reverso",
    },
  },
  manage: {
    notInstalled: "O Novogent não está instalado em {{home}} (novogent onboard).",
    notInstalled_app: "O Novogent não está instalado em {{home}}.",
    noService: "Esta instalação não tem serviço em segundo plano; execute com novogent serve.",
    noService_app:
      "Esta instalação funciona sem serviço em segundo plano, por isso o app não consegue iniciar nem parar o Novogent.",
    started: "Iniciado",
    stopped: "Parado",
    restarted: "Reiniciado",
    restartYourself: "Para usar a nova versão, reinicie o novogent serve que está em execução.",
    restartYourself_app:
      "Para usar a nova versão, reinicie o Novogent no lugar onde ele está em execução.",
  },
  memory: {
    ask: "Configurar a memória neste computador? O Novogent baixa agora, no Docker, o Honcho, o serviço de memória. Ele começa a funcionar quando você escolher os modelos da memória no app.",
    preparing: "Baixando o Honcho da memória (na primeira vez, leva alguns minutos)",
    prepared: "Honcho da memória baixado",
    turnOn:
      "Para ativar a memória, abra Configurações > Memória no app, escolha os modelos e clique em Configurar memória.",
    elsewhere:
      "A memória funciona com o Honcho. No Linux e no macOS, o Novogent faz essa configuração sozinho; aqui, conecte no app, em Configurações > Memória, um Honcho mantido por você.",
    docker: {
      missing:
        "A memória funciona com o Honcho no Docker, que este computador não tem. Instale o Docker com o Compose e configure a memória no app, em Configurações > Memória.",
      stopped:
        "A memória funciona com o Honcho no Docker, que está parado. Inicie o Docker e configure a memória no app, em Configurações > Memória.",
      denied:
        "A memória funciona com o Honcho no Docker, que não aceita este usuário. Adicione o usuário ao grupo docker e configure a memória no app, em Configurações > Memória.",
    },
    problems: {
      unsupported: "O Novogent só configura sozinho o Honcho da memória no Linux e no macOS.",
      noDocker: "Falta o Docker com o Compose.",
      dockerStopped: "O Docker está parado.",
      dockerDenied: "O Docker não aceita este usuário.",
      portsBusy: "Outro programa está usando as portas do Honcho da memória.",
      download:
        "Não foi possível baixar o Honcho da memória; tente de novo no app, em Configurações > Memória.",
      start: "O Honcho da memória não iniciou.",
      timeout: "O Honcho da memória demorou demais para responder.",
      database: "Não foi possível ler ou gravar o banco de dados da memória.",
    },
    failed:
      "Não foi possível preparar o Honcho da memória; tente de novo no app, em Configurações > Memória.",
    updating: "Atualizando o Honcho da memória",
    updated: "Honcho da memória atualizado",
    updateFailed: "O Honcho da memória não foi atualizado",
    updateFailedNote:
      "O Honcho da memória continua na versão anterior. Confira se o Docker está em execução e atualize de novo.",
  },
  update: {
    title: "Atualizando o Novogent",
    done: "Atualizado.",
    same: "O Novogent {{version}} já usa esta compilação.",
    older:
      "Este pacote traz a versão {{version}}, mais antiga que a instalada, {{installed}}. Para voltar a uma versão anterior, use novogent rollback.",
    older_app:
      "Este app traz a versão {{version}}, mais antiga que a instalada, {{installed}}. Para voltar a uma versão anterior, abra no menu Novogent deste computador > Voltar para a versão anterior.",
    busy: "Há um backup ou uma restauração em andamento. Atualize quando terminar.",
    checkTitle: "Testando a atualização para o Novogent {{version}}",
    checkInstalled: "Os pacotes da nova versão podem ser instalados",
    checkBefore: "Antes de atualizar",
    checkOneWay:
      "Esta atualização dá novas identidades aos Bots e, depois de concluída, não pode ser desfeita com novogent rollback. Antes, faça uma cópia do disco deste computador.",
    checkHermes:
      "A atualização também leva o Hermes para a versão mais recente, e isso não pode ser desfeito.",
    checkUntried:
      "O teste não consegue verificar se a nova versão inicia. Se ela não iniciar, a atualização traz esta versão de volta.",
    checkDone:
      "A atualização passou no teste em uma cópia dos seus dados. Nada mudou: o Novogent {{version}} continuou em execução. Para instalar, execute novogent update.",
    checkFailed:
      "A atualização pararia aqui. Nada mudou: o Novogent {{version}} continuou em execução.",
    diskFilled:
      "O disco ficou cheio enquanto o banco de dados da memória era salvo. Libere espaço e atualize de novo.",
    noRoom: "A atualização precisa de {{needed}} livres neste disco, e só há {{free}}.",
    hermesNeeded:
      "Esta versão precisa do Hermes {{min}} ou mais recente, e o instalado é o {{version}}. O Hermes será atualizado depois que a nova versão for testada em uma cópia dos seus dados.",
    hermesOld:
      "O Hermes continua na versão {{version}}, e esta versão do Novogent precisa da {{min}} ou mais recente. O Novogent não foi alterado. Atualize o Hermes e depois o Novogent.",
    hermesUntested:
      "Esta versão do Novogent ainda não foi testada com o Hermes {{version}}; a mais recente testada é a {{tested}}. Configurações > Servidor mostra se alguma parte do Novogent é afetada.",
    stopping: "Parando o servidor",
    stopped: "Servidor parado",
    saving: "Salvando o banco de dados como está",
    saved: "Banco de dados salvo em {{file}}",
    savingMemory: "Salvando o banco de dados da memória",
    memorySaved: "Banco de dados da memória salvo em {{file}}",
    memoryNotSaved:
      "Não foi possível salvar o banco de dados da memória; desta vez, ela continua na versão atual.",
    memoryKept:
      "A memória continua na versão atual, porque não foi possível salvar o banco de dados dela antes.",
    trying: "Testando em uma cópia as alterações da nova versão no banco de dados",
    tried_one: "{{count}} alteração no banco de dados passou no teste",
    tried_many: "{{count}} de alterações no banco de dados passaram no teste",
    tried_other: "{{count}} alterações no banco de dados passaram no teste",
    noChanges: "Esta versão não altera nada no banco de dados",
    transferring: "Verificando a identidade dos Bots e os registros do espaço de trabalho",
    transferred: "Registros do espaço de trabalho e vínculos dos Bots verificados",
    incompatible:
      "Esta compilação não consegue abrir todos os espaços de trabalho. Escolha uma que seja compatível com eles.",
    protected:
      "Esta instalação tem outros espaços de trabalho. Desinstale sem excluir os dados deles.",
    savedTransfer:
      "Já existe um banco de dados anterior desta compilação. Os arquivos de recuperação dele foram mantidos.",
    uncertain:
      "Não foi possível verificar alguns registros. Use a instalação original do Hermes, com o histórico dos Bots e o espaço de trabalho originais.",
    unverified: {
      home: "{{subject}} não corresponde ao que esta instalação usava quando foi configurada. Coloque de volta a pasta do Hermes, o link do plugin e a pasta de trabalho originais e atualize de novo.",
      renamed:
        "O Bot {{subject}} já teve outro nome, então não dá para separar os registros antigos dele dos de outro Bot.",
      older:
        "{{subject}} existe há mais tempo que o Bot com esse nome, então pode ser de um Bot anterior. Uma pasta do Hermes copiada ou restaurada também parece mais nova que os próprios registros.",
      history:
        "As ações registradas para o Bot {{subject}} estão no histórico de outro Bot, então podem ser desse outro.",
      folder: "{{subject}} é um link. Coloque a própria pasta nesse lugar e atualize de novo.",
      database: "O banco de dados não foi gravado por uma versão publicada ({{subject}}).",
      record: "Não foi possível ler este registro: {{subject}}.",
      changed: "{{subject}} mudou durante a atualização. Atualize de novo.",
    },
    deletedBots:
      "Os registros e arquivos dos Bots excluídos foram mantidos com a identidade de cada um: {{names}}.",
    severalPeople:
      "Agora cada pessoa tem as próprias conversas. As que já existiam ficam com o primeiro proprietário, e todas as outras contas podem conversar com qualquer Bot e passar trabalho para ele. Para mudar isso, abra Configurações > Pessoas.",
    unclaimed_one:
      "Não há registro de quem criou {{count}} rotina ou cartão que, por enquanto, só lê dados. Abra e salve para que o trabalho seja feito em seu nome.",
    unclaimed_many:
      "Não há registro de quem criou {{count}} de rotinas e cartões que, por enquanto, só leem dados. Abra e salve cada um para que o trabalho seja feito em seu nome.",
    unclaimed_other:
      "Não há registro de quem criou {{count}} rotinas e cartões que, por enquanto, só leem dados. Abra e salve cada um para que o trabalho seja feito em seu nome.",
    trialFailed: "As alterações da nova versão no banco de dados falharam na cópia",
    stoppedBy: "O que interrompeu a atualização",
    unchanged: "Nada mudou: o Novogent {{version}} voltou a funcionar, com os dados como estavam.",
    stillDown:
      "Nada mudou, mas o Novogent {{version}} não respondeu ao reiniciar. Veja o motivo com novogent logs.",
    stillDown_app:
      "Nada mudou, mas o Novogent {{version}} não respondeu ao reiniciar. Para ver o motivo, abra no menu Novogent deste computador > Saída do servidor.",
    waiting: "Esperando o Novogent {{version}} responder",
    noAnswer: "O Novogent {{version}} não respondeu",
    didNotStart: "O Novogent {{version}} não iniciou.",
    serverOutput: "Última saída do servidor:",
    reverting:
      "Voltando para a versão {{version}}, com o banco de dados como estava antes da atualização",
    reverted:
      "O Novogent {{version}} voltou a funcionar, com os dados como estavam antes. A atualização não foi aplicada.",
    revertFailed:
      "O Novogent {{version}} também não iniciou. O banco de dados de antes da atualização está em {{file}}. Veja o motivo com novogent logs.",
    revertFailed_app:
      "O Novogent {{version}} também não iniciou. O banco de dados de antes da atualização está em {{file}}. Para ver o motivo, abra no menu Novogent deste computador > Saída do servidor.",
    cannotRevert: "Não há versão anterior para onde voltar. Veja o motivo com novogent logs.",
    cannotRevert_app:
      "Não há versão anterior para onde voltar. Para ver o motivo, abra no menu Novogent deste computador > Saída do servidor.",
  },
  connect: {
    title: "Como as pessoas acessam o Novogent",
    address: "Novo endereço",
    done: "O Novogent agora está em {{url}}.",
  },
  quick: {
    starting: "Abrindo um endereço temporário",
    ready: "Endereço temporário (até você pressionar Ctrl+C)",
    temporary:
      "Quem tiver este endereço chega à página de login. Ele muda a cada execução; para um endereço fixo, use novogent connect.",
    closed: "O endereço temporário foi fechado.",
  },
  backup: {
    title: "Fazendo backup do Novogent",
    off: "Os backups ainda não têm chave de recuperação. Ative no app, em Configurações > Backups; a chave aparece uma única vez.",
    steps: {
      hermes:
        "Fazendo backup do Hermes: todos os Bots, com conversas, memória, habilidades, rotinas e logins",
      database: "Fazendo backup do banco de dados e dos segredos do Novogent",
      memory: "Fazendo backup do banco de dados da memória",
      archive: "Criptografando o backup com a chave de recuperação, incluindo a pasta de trabalho",
      folder: "Copiando para a pasta de backup",
      s3: "Enviando para o armazenamento",
    },
    problems: {
      off: "Os backups ainda não têm uma chave de recuperação.",
      notInstalled: "O Novogent não está instalado aqui.",
      busy: "Há outro backup ou restauração em andamento.",
      hermes: "O Hermes não conseguiu fazer o próprio backup.",
      database: "Não foi possível ler o banco de dados do Novogent.",
      archive: "Não foi possível gravar o arquivo de backup. Confira o espaço livre no disco.",
    },
    done: "Backup concluído: {{file}} ({{size}})",
    missingMachines:
      "Faltam neste backup os dados de pelo menos uma instalação do Hermes. Confira as conexões em Configurações > Servidor e faça outro backup.",
    missingMemory: "O banco de dados da memória ficou fora deste backup: o Honcho estava parado.",
    missingHermesFiles:
      "O Hermes deixou alguns arquivos fora da parte dele; o resto está no backup.",
    folderFailed: "Não foi possível copiar para a pasta de backup.",
    s3Failed: "Não foi possível enviar para o armazenamento.",
  },
  restore: {
    title: "Restaurando um backup",
    noFile: "Não há nenhum arquivo em {{file}}.",
    askKey: "Chave de recuperação do backup",
    notAKey: "Uma chave de recuperação começa com AGE-SECRET-KEY-PQ-1.",
    fetching: "Baixando o backup do armazenamento",
    opening: "Abrindo o backup",
    opened: "Backup aberto. Data: {{date}}",
    wrongKey: "Esta chave de recuperação não abre o backup.",
    notABackup: "Este arquivo não é um backup do Novogent ou está danificado.",
    summaryTitle: "Conteúdo do backup",
    summary: "Data: {{date}}. Feito pelo Novogent {{novogent}}, com o Hermes {{hermes}}.",
    summaryMemory: "Tem o banco de dados da memória.",
    summaryNoMemory: "Não tem o banco de dados da memória.",
    undoPoint:
      "Fazendo antes um backup desta instalação, para que a restauração possa ser desfeita",
    undoPointMade: "Backup desta instalação salvo em {{file}}",
    stopping: "Parando o Novogent e os Bots",
    steps: {
      hermes: "Restaurando o Hermes: todos os Bots, com conversas, memória e logins",
      database: "Restaurando o banco de dados e o segredo do Novogent",
      workspace: "Restaurando a pasta de trabalho",
      memory: "Restaurando o banco de dados da memória e iniciando o Honcho",
    },
    hermesNote: "O Hermes deixou alguns arquivos de fora:",
    hermesRefused:
      "O Hermes recusou o backup e não restaurou nada. Esta instalação continua como estava.",
    unchanged: "O Novogent voltou a funcionar como antes.",
    startYourself: "Inicie o Novogent de novo: esta instalação não tem um serviço que faça isso.",
    workspaceAside: "A pasta de trabalho que estava aqui agora é {{folder}}.",
    memoryFailed:
      "Não foi possível restaurar o Honcho da memória: {{problem}} Os Bots ficam sem acesso à memória até ele voltar a funcionar.",
    done: "Backup restaurado. Para desfazer, restaure {{file}} com a mesma chave de recuperação.",
    failed: "A restauração parou antes de terminar.",
    undo: "Parte do backup já foi restaurada. Para desfazer, restaure {{file}} com a mesma chave de recuperação.",
  },
  rollback: {
    incompatible:
      "Esta versão não consegue ler os IDs dos Bots do espaço de trabalho. Restaure a versão anterior com o banco de dados e as pastas de trabalho dela.",
    none: "Não há versão anterior para onde voltar.",
    done: "De volta à versão {{folder}}.",
  },
  repair: {
    title: "Reparando a conexão do Novogent com o Hermes",
    noVersion:
      "Esta instalação não tem nenhuma versão para reparar; execute novogent onboard para instalar de novo.",
    noVersion_app:
      "Esta instalação não tem nenhuma versão para reparar; para instalar de novo, abra no menu Novogent deste computador > Refazer a instalação.",
    moved: "O Novogent agora usa o Hermes de {{to}} (antes, {{from}})",
    gateway: "Atualizando o serviço do gateway do Hermes",
    gatewayStarted: "Serviço do gateway do Hermes atualizado e em execução",
    gatewayFailed: "O serviço do gateway do Hermes não iniciou",
    noGatewayService:
      "Não há serviço de gateway nesta pasta do Hermes; o servidor do Novogent inicia o gateway",
    done: "Reparado: o Novogent está conectado ao Hermes.",
    notDone:
      "O Novogent continua sem conexão com o Hermes; a causa está na resposta do Hermes acima.",
    stopped: "Reparo interrompido.",
  },
  uninstall: {
    purgeQuestion:
      "Excluir {{home}} com o banco de dados do espaço de trabalho, o segredo dele e a pasta do Hermes do Novogent? Esta ação não pode ser desfeita.",
    keptData:
      "Desinstalado. Os dados do espaço de trabalho continuam em {{home}} e voltam a ser usados se você executar novogent onboard.",
    keptData_app:
      "Desinstalado. Os dados do espaço de trabalho continuam em {{home}} e voltam a ser usados se você instalar o Novogent neste computador de novo.",
    purged: "Desinstalado, com todos os dados excluídos.",
  },
};
