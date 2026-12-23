import type { Translated } from "../../translation";

export const installer: Translated = {
  common: {
    yes: "sim",
    no: "não",
    cancelled:
      "Processo interrompido. Os passos já concluídos ficam como estão. Para continuar, volta a executar o comando.",
    needsAnswer:
      "Falta a resposta a “{{question}}”. Executa o comando num terminal ou indica a resposta como opção (novogent help).",
  },
  companion: {
    title: "Ligar o Hermes a um espaço de trabalho existente",
    origin:
      "Escreve o endereço HTTPS do espaço de trabalho. No próprio servidor, podes usar http://127.0.0.1 com a porta do servidor.",
    name: "Dá um nome à instalação do Hermes neste computador. Se precisares de voltar a ligá-la, usa o mesmo nome.",
    invalidName:
      "Usa de 1 a 32 caracteres: letras minúsculas de a a z, algarismos ou hífenes. Começa por uma letra ou um algarismo.",
    invalidOrigin: "Escreve só o endereço do espaço de trabalho. Uma ligação remota exige HTTPS.",
    secret:
      "Escreve o código de emparelhamento de utilização única que aparece no teu espaço de trabalho, em Definições > Servidor.",
    code: "Escreve o código de emparelhamento completo.",
    restore:
      "Restaurar neste computador uma instalação perdida do Hermes a partir de uma cópia de segurança do espaço de trabalho?",
    renewCode:
      "Em Definições > Servidor, renova o código da instalação perdida e escreve-o aqui. É o código que identifica o espaço de trabalho.",
    backupFile:
      "Escreve o caminho completo da cópia de segurança .age do proprietário neste computador.",
    invalidFile: "Escreve o caminho completo de um ficheiro .age que exista.",
    installation: "Copia o ID da instalação perdida em Definições > Servidor e escreve-o aqui.",
    invalidInstallation: "Escreve o ID completo da instalação, com os hífenes.",
    restoring: "A restaurar a instalação do Hermes escolhida",
    restoreFailed:
      "Não foi possível restaurar esta instalação. Verifica a cópia de segurança, o espaço de trabalho e o ID da instalação. Para restaurares outra, usa um nome novo.",
    incomplete:
      "Esta pasta já tem dados. Para restaurares a cópia de segurança, recomeça com um nome que ainda não tenhas usado.",
    retry:
      "Esta instalação está à espera de ser emparelhada. Abre o instalador, usa o mesmo nome e o mesmo endereço do espaço de trabalho e renova o código desta instalação em Definições > Servidor.",
    foreign: "Este nome pertence a outro espaço de trabalho. Escolhe um nome novo.",
    busy: "Já há um emparelhamento ou uma manutenção em curso nesta instalação do Hermes. Espera que termine.",
    protected:
      "Esta pasta tem outras instalações do Hermes. Remove o Novogent sem eliminar os dados.",
    options:
      "A manutenção desta ligação não exige atualizar o Hermes nem eliminar os seus dados. Retira --hermes e --purge.",
    missing:
      "Não há nenhuma instalação emparelhada com esse nome. Verifica o nome ou volta a emparelhar o Hermes.",
    incompatible:
      "Esta instalação precisa do Hermes {{min}} ou posterior e do respetivo cliente do gateway. Verifica a versão instalada neste computador.",
    working:
      "Não foi possível confirmar que os Bots estão parados. Verifica o Hermes e espera que o trabalho em curso termine.",
    older:
      "Este pacote é mais antigo do que a versão instalada. Usa rollback com o mesmo nome de instalação.",
    affected: "Bots afetados por esta alteração em {{name}}: {{bots}}.",
    maintained: "{{name}} voltou a ligar-se ao espaço de trabalho com o Novogent {{version}}.",
    removed:
      "Serviço de ligação e versões instaladas removidos. A pasta do Hermes, o emparelhamento e o espaço de trabalho ficam intactos.",
    maintenanceFailed:
      "A manutenção falhou. Antes de tentares novamente, verifica os ficheiros desta instalação e a ligação ao espaço de trabalho.",
    recovered:
      "A versão anterior foi reposta. Para repetires a alteração, volta a executar o comando.",
    recoveryFailed:
      "Não foi possível concluir a recuperação. Verifica o Hermes e a ligação ao espaço de trabalho e depois executa repair com o mesmo nome.",
    unavailable: "Este computador não consegue executar um serviço em segundo plano.",
    pairing: "A verificar o espaço de trabalho e a instalação do Hermes",
    failed:
      "Não foi possível verificar a ligação. Confirma o endereço e pede um código novo ao proprietário do espaço de trabalho.",
    done: "O Hermes está emparelhado. Vê o estado das verificações de acesso em Definições > Servidor.",
  },
  help: {
    companion: "Ligar outra instalação do Hermes a um espaço de trabalho existente",
    usage: "Utilização: novogent <command> [opções]",
    onboard: "Instalar o Novogent neste computador ou repetir a instalação",
    doctor: "Verificar este computador, o Hermes e a instalação sem alterar nada",
    repair: "Voltar a encontrar o Hermes e corrigir o que impede o Novogent de comunicar com ele",
    status: "Mostrar a instalação e se está a responder",
    control: "Iniciar, parar ou reiniciar o servidor (e o seu túnel)",
    logs: "Mostrar o registo do servidor; -f continua a acompanhá-lo, --tunnel mostra o do túnel",
    update:
      "Instalar esta versão e reiniciar; atualiza primeiro o Hermes quando esta versão precisa disso ou com --hermes",
    updateCheck:
      "Experimentar a atualização numa cópia dos dados e dizer o que faria; a versão em funcionamento fica como está",
    rollback: "Voltar à versão instalada antes desta",
    connect: "Alterar a forma como as pessoas acedem ao Novogent",
    quick: "Abrir um endereço público temporário, sem conta da Cloudflare, até Ctrl+C",
    serve: "Executar o servidor neste terminal (é o que o serviço executa)",
    uninstall: "Remover os serviços e as versões instaladas; --purge elimina também os dados",
    backup: "Fazer agora uma cópia de segurança de toda a instalação, igual às agendadas",
    restore:
      "Substituir os dados desta instalação pelos de uma cópia de segurança; pede a chave de recuperação",
    options: "Opções:",
    home: "A pasta da instalação (predefinição: ~/.novogent)",
    lang: "O idioma destas mensagens",
    yes: "Não perguntar nada e usar a resposta predefinida de cada pergunta",
    access: "Como as pessoas acedem ao Novogent, sem perguntar",
    memory: "Preparar ou não o Honcho da memória no Docker, sem perguntar",
  },
  system: {
    title: "Este computador",
    checking: "A verificar este computador",
    checked: "Computador verificado",
    lowMemory:
      "Este computador tem menos de 2 GB de memória RAM. Os Bots podem ficar lentos ou parar.",
    lowDisk: "Há menos de 5 GB de espaço livre em disco.",
    inContainer:
      "Isto parece ser um container. Num container, é mais simples usar a imagem do Novogent (deploy/docker).",
  },
  node: {
    looking: "A procurar o Node que vai executar o servidor do Novogent",
    hermes: "Node {{version}} do Hermes",
    system: "Node {{version}} deste computador ({{path}})",
    installing: "A pedir ao Hermes que instale o seu Node",
    installFailed: "O Hermes não conseguiu instalar o seu Node (código de saída {{code}}).",
    missing:
      "Nem o Hermes nem este computador têm o Node {{min}} ou posterior, e o Hermes não o conseguiu instalar.",
  },
  report: {
    os: "{{name}} ({{arch}})",
    memory: "Memória RAM: {{free}} GB livres de {{total}} GB",
    disk: "Disco: {{free}} GB livres",
    service: "Serviços em segundo plano: {{manager}}",
    serviceNone:
      "Sem gestor de serviços em segundo plano; o Novogent só funciona enquanto um terminal o mantiver aberto",
    linger:
      "Os serviços de {{user}} param ao terminar sessão. Para manter o Novogent a funcionar, executa uma vez: sudo loginctl enable-linger {{user}}",
    container: "A funcionar dentro de um container",
    root: "A funcionar como root. Para os Bots, uma conta de utilizador normal é mais segura.",
    tools: "Encontrado: {{tools}}",
    hermesNone: "Este computador não tem o Hermes",
    hermesBroken: "não funciona: {{error}}",
    hermesMethod: "instalado com {{method}} em {{dir}}",
    hermesOld: "anterior à versão {{min}}, a mais antiga do Hermes com que o Novogent funciona",
    hermesNoClient: "este Hermes não tem cliente do gateway para Node; atualiza-o",
    hermesDesktop: "A app do Hermes para computador está instalada: {{path}}",
    hermesContainer: "Há um container do Hermes a funcionar: {{name}}",
    homeMissing: "{{path}} ainda não existe",
    home: "{{path}}",
    homeProfiles_one: "{{count}} agente: {{names}}",
    homeProfiles_many: "{{count}} de agentes: {{names}}",
    homeProfiles_other: "{{count}} agentes: {{names}}",
    homeModel: "Modelo: {{model}} ({{provider}})",
    homeNoModel: "Ainda sem modelo escolhido",
    homeGatewayUp: "Gateway a funcionar (v{{version}})",
    homeGatewayDown: "Gateway parado",
    homePluginOn: "O plugin do Novogent está ativo ({{target}})",
    homePluginOff: "O plugin do Novogent está associado, mas desativado ({{target}})",
    homeBotMode: "Já tem os Bots do Novogent",
  },
  hermes: {
    title: "Hermes",
    looking: "A procurar o Hermes",
    shared:
      "Processo interrompido: alterar o Hermes podia interromper o trabalho em {{names}}. Antes de o atualizares ou reparares, vê quais são as instalações que partilham este Hermes.",
    unknown: "uma instalação local não identificada",
    found_one: "Encontrada {{count}} instalação do Hermes",
    found_many: "Encontradas {{count}} de instalações do Hermes",
    found_other: "Encontradas {{count}} instalações do Hermes",
    oldQuestion: "O Hermes {{version}} é anterior à versão {{min}}. O que queres fazer?",
    update: "Atualizar este Hermes",
    install: "Instalar um novo Hermes com o instalador oficial",
    stop: "Parar aqui",
    stopHint: "Instala tu o Hermes e depois volta a executar isto",
    missingQuestion:
      "Este computador não tem nenhum Hermes que o Novogent possa usar. Instalar agora?",
    namedBroken:
      "O Hermes escolhido para o Novogent não funciona ({{bin}}: {{problem}}). Nada foi alterado. Repara esse Hermes ou escolhe outro e volta a executar isto.",
    namedNoClient:
      "O Hermes escolhido para o Novogent ({{bin}}) não tem o cliente do gateway de que o Novogent precisa. Nada foi alterado. Atualiza esse Hermes ou escolhe outro e volta a executar isto.",
    stopped:
      "Processo interrompido. Instala o Hermes ({{url}}) e volta a executar novogent onboard.",
    stopped_app:
      "Processo interrompido. Instala o Hermes ({{url}}) e volta a instalar o Novogent neste computador.",
    updating: "A atualizar o Hermes com o seu próprio atualizador",
    updateFailed: "A atualização do Hermes terminou com o código {{code}}.",
    installing: "A executar o instalador do Hermes ({{url}})",
    installFailed: "O instalador do Hermes terminou com o código {{code}}.",
    installed: "Hermes instalado",
    notSettled:
      "Mesmo depois de instalar e atualizar, não há nenhum Hermes que o Novogent possa usar. Executa novogent doctor para saberes mais.",
    notSettled_app:
      "Mesmo depois de instalar e atualizar, não há nenhum Hermes que o Novogent possa usar. Para saberes mais, abre no menu Novogent deste computador > Verificar este computador.",
    preparing: "A preparar o Hermes do espaço de trabalho",
    prepared: "Hermes pronto",
  },
  home: {
    title: "Pastas do Hermes",
    question: "Onde queres que fiquem os Bots do espaço de trabalho?",
    separate: "Numa pasta do Hermes só para eles (recomendado)",
    separateHint: "{{path}}; o teu Hermes fica como está",
    existing: "No teu Hermes",
    existingHint_one: "{{path}}; o agente que lá está passa a ser um Bot",
    existingHint_many: "{{path}}; os {{count}} de agentes que lá estão passam a ser Bots",
    existingHint_other: "{{path}}; os {{count}} agentes que lá estão passam a ser Bots",
    existingNew: "{{path}}, criada agora",
    sharedGateway: "O gateway do teu Hermes está a funcionar; o Novogent também o usa.",
  },
  workspace: {
    question: "Pasta para os ficheiros e projetos dos Bots",
    absolute:
      "Indica um caminho completo, que comece por / ou, no Windows, pela letra de uma unidade.",
    inRepository:
      "{{repository}} é um repositório git. Os Bots que lá trabalhassem iam tratá-lo como projeto seu.",
  },
  port: {
    invalid: "{{port}} não é um número de porta (de 1 a 65535).",
    moved: "A porta {{from}} está ocupada; o Novogent usa a {{to}}.",
    busy: "Outro programa está a usar a porta {{port}}.",
  },
  access: {
    question: "Como é que as pessoas vão aceder ao Novogent?",
    addressUsed: "Outro espaço de trabalho já usa este endereço. Escolhe outro nome de anfitrião.",
    invalidHostname: "Indica um nome de anfitrião como novogent.example.com, sem https://.",
    local: {
      label: "Só neste computador",
      hint: "http://localhost; podes adicionar acesso a partir de outros sítios quando quiseres, em Definições > Acesso remoto ou com novogent connect",
      hint_app:
        "http://localhost; podes adicionar acesso a partir de outros sítios quando quiseres, no menu Novogent deste computador",
    },
    lan: {
      label: "Rede local",
      hint: "Os telemóveis na mesma rede abrem {{address}}",
      none: "Este computador não tem endereço de rede local.",
      passkeys:
        "Os browsers só permitem chaves de acesso e notificações com HTTPS ou em localhost. Num endereço de rede local, inicia sessão com uma palavra-passe.",
    },
    cloudflare: {
      label: "Cloudflare Tunnel (recomendado para aceder de fora)",
      hint: "Um endereço https fixo no teu domínio, sem portas abertas; precisa de uma conta da Cloudflare com esse domínio",
      hostname: "Endereço no teu domínio",
      downloading: "A transferir o cloudflared",
      downloaded: "cloudflared transferido",
      needsLogin:
        "Para iniciar sessão na Cloudflare é preciso um browser. Executa novogent connect num terminal ou escolhe a opção com token (cloudflare-token).",
      loginNote:
        "Abre-se uma página da Cloudflare no browser: inicia sessão, escolhe o domínio e aprova. Se o browser não abrir, usa o link que o cloudflared mostra.",
      loginFailed: "O início de sessão na Cloudflare não terminou.",
      downloadFailed: "Não foi possível transferir o cloudflared.",
      creating: "A configurar o túnel",
      tunnelFailed: "Não foi possível configurar o túnel.",
      routing: "A apontar o endereço para o túnel",
      recordExists: "{{host}} já aponta para outro sítio. Passar a apontar para este túnel?",
      routeFailed: "Não foi possível criar o registo DNS.",
    },
    cloudflareToken: {
      label: "Cloudflare Tunnel com token",
      hint: "Cria o túnel no painel da Cloudflare e cola o token; não precisas de browser neste computador",
      steps:
        "1. No painel da Cloudflare: Zero Trust > Networks > Tunnels > Create a tunnel (Cloudflared).\n2. Adiciona um public hostname e define o serviço como {{service}}\n3. Copia o token do comando de instalação que lá aparece (o texto longo a seguir a --token).",
      token: "Token do túnel",
      invalid: "Isto não parece ser o token de um túnel.",
    },
    tailscale: {
      label: "Tailscale (rede privada)",
      ready: "Os teus dispositivos na tailnet abrem https://{{name}}",
      stopped: "O Tailscale está instalado, mas não está ligado. Executa primeiro tailscale up.",
      missing: "O Tailscale não está instalado (tailscale.com/download).",
      serving: "A ativar o endereço na tailnet",
      serveFailed:
        "O comando tailscale serve falhou. Pode ser preciso ativar o HTTPS da tailnet na consola de administração do Tailscale e, para funcionar sem sudo, executar uma vez: sudo tailscale set --operator=$USER",
    },
    proxy: {
      address:
        "Endereço IP do computador do proxy (só nele é que o Novogent confia para saber quem está a aceder)",
      invalidAddress: "Indica um endereço IP, como 192.168.1.10.",
      label: "O meu domínio e proxy inverso",
      hint: "Caddy, nginx, Traefik ou outro proxy à frente deste computador",
      url: "O endereço que as pessoas abrem",
      invalid: "Indica um endereço completo, como https://novogent.example.com.",
      remote:
        "O proxy funciona noutro computador? Nesse caso, o Novogent aceita ligações da rede e não só deste computador.",
      snippet: "Definições do proxy (também guardadas em {{folder}})",
    },
  },
  app: {
    installing: "A instalar o Novogent",
    installed: "Novogent {{folder}} instalado",
  },
  plugin: {
    enabling: "A ativar o plugin do Novogent para o Hermes",
    enabled: "Plugin ativo",
    keptFolder: "Pasta do plugin deixada como estava",
    keptFolderNote:
      "O Hermes já tem uma pasta plugins/novogent própria, por isso ficou como estava. Para usares o plugin desta versão, remove-a e volta a executar isto.",
    reloading: "A carregar o novo plugin no Hermes",
    reloaded_one: "O Hermes já usa o novo plugin em {{count}} Bot",
    reloaded_many: "O Hermes já usa o novo plugin em {{count}} de Bots",
    reloaded_other: "O Hermes já usa o novo plugin em {{count}} Bots",
    noGateway: "O gateway do Hermes está parado; carrega o novo plugin quando iniciar",
    notReloaded: "O Hermes manteve o plugin anterior",
    reloadFailed:
      "O Hermes mantém o plugin anterior nestes Bots até o seu gateway reiniciar (hermes gateway restart): {{bots}}.",
    reloadFailed_app:
      "O Hermes mantém o plugin anterior nestes Bots até o seu gateway reiniciar, por exemplo quando reiniciares este computador: {{bots}}.",
  },
  gateway: {
    installing: "A configurar o gateway do Hermes como serviço",
    installed: "Serviço do gateway do Hermes pronto",
    failed:
      "Não foi possível configurar o serviço do gateway do Hermes; o servidor do Novogent inicia o gateway quando precisar dele",
    stopping: "A parar o gateway do Hermes que serve os Bots do Novogent",
    stopped: "Gateway do Hermes parado",
    notStopped:
      "O gateway do Hermes não parou; os seus Bots continuam a trabalhar até ele terminar",
    checking: "A confirmar que o Novogent comunica com o Hermes",
    reachable: "O Novogent comunica com o Hermes",
    unreachable: "O Novogent não consegue comunicar com o Hermes",
    reasonTitle: "Mensagem do Hermes",
    repairLater:
      "Os Bots não podem responder enquanto o Novogent não comunicar com o Hermes. Quando a causa indicada acima estiver resolvida, novogent repair verifica e corrige a ligação.",
    repairLater_app:
      "Os Bots não podem responder enquanto o Novogent não comunicar com o Hermes. Quando a causa indicada acima estiver resolvida, verifica e corrige a ligação no menu, em Novogent deste computador > Reparar ligação ao Hermes.",
  },
  service: {
    installing: "A configurar o serviço em segundo plano",
    installed: "Serviço pronto ({{manager}})",
    starting: "A iniciar o Novogent",
    started: "Novogent iniciado",
    unavailable:
      "Este computador não tem gestor de serviços em segundo plano; tens de ser tu a iniciar o Novogent.",
    linger:
      "Os serviços de {{user}} param ao terminar sessão. Para manter o Novogent a funcionar, executa uma vez: sudo loginctl enable-linger {{user}}",
    lingerOn: "O Novogent continua a funcionar depois de terminares sessão",
    runYourself: "Inicia o Novogent com",
  },
  health: {
    waiting: "À espera da resposta do servidor",
    up: "O servidor responde (v{{version}})",
    timeout: "O servidor não respondeu em 90 segundos",
    failed: "O Novogent não iniciou.",
    logsTitle: "Vê o motivo com",
  },
  done: {
    title: "O Novogent está pronto",
    open: "Abre {{url}}",
    addresses: "Também responde em:",
    ownerLink:
      "Cria a conta de proprietário do espaço de trabalho neste link, que já inclui o código de configuração:",
    ownerCode: "Código de configuração, se fores tu a escrever o endereço: {{code}}",
    model:
      "Depois, a app pede uma conta de um modelo e o primeiro Bot fica à tua espera na conversa.",
    connectLater: "Para acederes pelo telemóvel ou a partir de outro sítio: novogent connect",
    outro: "Tudo pronto.",
  },
  onboard: {
    title: "Novogent {{version}}",
    again:
      "O Novogent {{version}} já está instalado em {{home}}. Esta execução mantém os dados do espaço de trabalho e só altera o que escolheres.",
    applying: "A instalar",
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
    access: "Acesso: {{kind}}",
    workspace: "Pasta de trabalho: {{path}}",
    hermes: "Hermes: {{bin}}, pasta {{home}}",
    server: "Serviço do servidor: {{state}}",
    tunnel: "Serviço do túnel: {{state}}",
    noService: "Sem serviço em segundo plano; início manual",
    up: "Responde (v{{version}})",
    down: "Não responde",
    ownerLink: "Criação da conta de proprietário (até existir a primeira conta): {{link}}",
    memory: "Memória (Honcho): {{url}}, {{state}}",
    memoryUp: "a funcionar",
    memoryDown: "parada",
    memoryUnknown: "o Docker não responde",
    kinds: {
      local: "só neste computador",
      lan: "rede local",
      cloudflare: "Cloudflare Tunnel",
      "cloudflare-token": "Cloudflare Tunnel com token",
      tailscale: "Tailscale",
      proxy: "domínio e proxy inverso próprios",
    },
  },
  manage: {
    notInstalled: "O Novogent não está instalado em {{home}} (novogent onboard).",
    notInstalled_app: "O Novogent não está instalado em {{home}}.",
    noService: "Esta instalação não tem serviço em segundo plano; executa-a com novogent serve.",
    noService_app:
      "Esta instalação funciona sem serviço em segundo plano, por isso a app não a pode iniciar nem parar.",
    started: "Servidor iniciado",
    stopped: "Servidor parado",
    restarted: "Servidor reiniciado",
    restartYourself: "Para usares a nova versão, reinicia o novogent serve que está em execução.",
    restartYourself_app:
      "Para usares a nova versão, reinicia o Novogent onde ele está a funcionar.",
  },
  memory: {
    ask: "Configurar a memória neste computador? O Novogent transfere já para o Docker o Honcho, o serviço da memória, e inicia-o quando escolheres na app os modelos da memória.",
    preparing: "A transferir o Honcho da memória (a primeira vez demora alguns minutos)",
    prepared: "Honcho da memória transferido",
    turnOn:
      "Para ativares a memória, escolhe os modelos na app, em Definições > Memória, e depois “Configurar memória”.",
    elsewhere:
      "A memória funciona com o Honcho. No Linux e no macOS, o Novogent configura-o automaticamente; aqui, abre a app em Definições > Memória e liga um Honcho que já tenhas a funcionar.",
    docker: {
      missing:
        "A memória funciona com o Honcho no Docker, que este computador não tem. Instala o Docker com o Compose e depois configura a memória na app, em Definições > Memória.",
      stopped:
        "A memória funciona com o Honcho no Docker, que está parado. Inicia o Docker e depois configura a memória na app, em Definições > Memória.",
      denied:
        "A memória funciona com o Honcho no Docker, que não dá acesso a este utilizador. Adiciona o utilizador ao grupo docker e depois configura a memória na app, em Definições > Memória.",
    },
    problems: {
      unsupported:
        "O Novogent só configura o Honcho da memória automaticamente no Linux e no macOS.",
      noDocker: "Falta o Docker com o Compose.",
      dockerStopped: "O Docker está parado.",
      dockerDenied: "O Docker não dá acesso a este utilizador.",
      portsBusy: "Outro programa está a usar as portas do Honcho da memória.",
      download:
        "Não foi possível transferir o Honcho da memória. Tenta novamente na app, em Definições > Memória.",
      start: "O Honcho da memória não iniciou.",
      timeout: "O Honcho da memória não respondeu a tempo.",
      database: "Não foi possível ler ou escrever na base de dados da memória.",
    },
    failed:
      "Não foi possível preparar o Honcho da memória. Tenta novamente na app, em Definições > Memória.",
    updating: "A atualizar o Honcho da memória",
    updated: "O Honcho da memória está atualizado",
    updateFailed: "Honcho da memória não atualizado",
    updateFailedNote:
      "O Honcho da memória continua a funcionar na versão anterior. Confirma que o Docker está a funcionar e volta a atualizar.",
  },
  update: {
    title: "A atualizar o Novogent",
    done: "Atualização concluída.",
    same: "O Novogent {{version}} já usa esta compilação.",
    older:
      "Este pacote traz a versão {{version}}, anterior à instalada, {{installed}}. Para voltares a uma versão anterior, usa novogent rollback.",
    older_app:
      "Esta app traz a versão {{version}}, anterior à instalada, {{installed}}. Para voltares a uma versão anterior, abre no menu Novogent deste computador > Voltar à versão anterior.",
    busy: "Está em curso uma cópia de segurança ou um restauro. Atualiza quando terminar.",
    checkTitle: "A testar a atualização para o Novogent {{version}}",
    checkInstalled: "Os pacotes da nova versão instalam-se sem problemas",
    checkBefore: "Antes de atualizares",
    checkOneWay:
      "Esta atualização dá novas identidades aos Bots e, depois de concluída, novogent rollback não a pode anular. Faz primeiro uma cópia do disco deste computador.",
    checkHermes:
      "A atualização também passa o Hermes para a versão mais recente, e isso não se pode anular.",
    checkUntried:
      "Este teste não consegue verificar o arranque da nova versão. Se ela não iniciar, a atualização repõe esta versão.",
    checkDone:
      "A atualização passou no teste com uma cópia dos teus dados. Nada mudou: o Novogent {{version}} continuou a funcionar. Para a instalares, executa novogent update.",
    checkFailed:
      "A atualização não passaria deste ponto. Nada mudou: o Novogent {{version}} continuou a funcionar.",
    diskFilled:
      "O disco ficou cheio enquanto a base de dados da memória era guardada. Liberta espaço e volta a atualizar.",
    noRoom: "A atualização precisa de {{needed}} livres neste disco, que só tem {{free}}.",
    hermesNeeded:
      "Esta versão precisa do Hermes {{min}} ou posterior, e está instalada a versão {{version}}. O Hermes é atualizado depois de a nova versão ser testada numa cópia dos teus dados.",
    hermesOld:
      "O Hermes continua na versão {{version}}, e esta versão do Novogent precisa da {{min}} ou posterior. O Novogent não foi alterado. Atualiza o Hermes e depois volta a atualizar o Novogent.",
    hermesUntested:
      "Esta versão do Novogent ainda não foi testada com o Hermes {{version}}; a mais recente testada é a {{tested}}. Em Definições > Servidor, vês se alguma parte do Novogent é afetada.",
    stopping: "A parar o servidor",
    stopped: "Servidor parado",
    saving: "A guardar a base de dados tal como está",
    saved: "Base de dados guardada em {{file}}",
    savingMemory: "A guardar a base de dados da memória",
    memorySaved: "Base de dados da memória guardada em {{file}}",
    memoryNotSaved:
      "Não foi possível guardar a base de dados da memória, por isso, desta vez, a memória fica na versão atual.",
    memoryKept:
      "A memória fica na versão atual, porque não foi possível guardar primeiro a sua base de dados.",
    trying: "A testar numa cópia as alterações da nova versão à base de dados",
    tried_one: "{{count}} alteração à base de dados aplicada sem problemas",
    tried_many: "{{count}} de alterações à base de dados aplicadas sem problemas",
    tried_other: "{{count}} alterações à base de dados aplicadas sem problemas",
    noChanges: "Esta versão não altera nada na base de dados",
    transferring: "A verificar as identidades dos Bots e os dados do espaço de trabalho",
    transferred: "Dados do espaço de trabalho e ligações dos Bots verificados",
    incompatible:
      "Esta compilação não consegue abrir todos os espaços de trabalho. Escolhe uma que os suporte.",
    protected: "Esta instalação tem outros espaços de trabalho. Desinstala sem eliminar os dados.",
    savedTransfer:
      "Já existe uma base de dados anterior para esta compilação. Os seus ficheiros de recuperação foram mantidos.",
    uncertain:
      "Não foi possível verificar alguns registos. Usa a instalação do Hermes, o histórico dos Bots e a pasta de trabalho originais.",
    unverified: {
      home: "{{subject}} não corresponde ao que foi configurado nesta instalação. Repõe a pasta do Hermes, a ligação do plugin e a pasta de trabalho originais e volta a atualizar.",
      renamed:
        "O Bot {{subject}} já teve outro nome, por isso não é possível distinguir os seus registos antigos dos de outro Bot.",
      older:
        "{{subject}} é anterior ao Bot com esse nome, por isso pode pertencer a um Bot mais antigo. Uma pasta do Hermes copiada ou restaurada também parece mais recente do que os seus registos.",
      history:
        "As ações registadas para o Bot {{subject}} estão no histórico de outro Bot, por isso podem pertencer a esse.",
      folder: "{{subject}} é uma ligação simbólica. Põe lá a própria pasta e volta a atualizar.",
      database: "A base de dados não foi criada por uma versão publicada ({{subject}}).",
      record: "Não foi possível ler este registo: {{subject}}.",
      changed: "{{subject}} mudou durante a atualização. Volta a atualizar.",
    },
    deletedBots:
      "Os registos e ficheiros de Bots eliminados foram mantidos com a sua própria identidade: {{names}}.",
    severalPeople:
      "Agora cada pessoa tem as suas conversas. As que já existiam ficam com o primeiro proprietário, e todas as outras contas podem conversar com qualquer Bot e atribuir-lhe tarefas. Podes alterar isto em Definições > Pessoas.",
    unclaimed_one:
      "Não se sabe quem criou {{count}} rotina ou cartão, por isso, para já, só pode ler. Abre e volta a guardar para que passe a agir em teu nome.",
    unclaimed_many:
      "Não se sabe quem criou {{count}} de rotinas e cartões, por isso, para já, só podem ler. Abre e volta a guardar cada um para que passe a agir em teu nome.",
    unclaimed_other:
      "Não se sabe quem criou {{count}} rotinas e cartões, por isso, para já, só podem ler. Abre e volta a guardar cada um para que passe a agir em teu nome.",
    trialFailed: "As alterações da nova versão à base de dados falharam na cópia",
    stoppedBy: "O que parou a atualização",
    unchanged:
      "Nada mudou: o Novogent {{version}} está novamente a funcionar, com os dados como estavam.",
    stillDown:
      "Nada mudou, mas o Novogent {{version}} não respondeu ao reiniciar. Vê o motivo com novogent logs.",
    stillDown_app:
      "Nada mudou, mas o Novogent {{version}} não respondeu ao reiniciar. Vê o motivo no menu, em Novogent deste computador > Registo do servidor.",
    waiting: "À espera da resposta do Novogent {{version}}",
    noAnswer: "O Novogent {{version}} não respondeu",
    didNotStart: "O Novogent {{version}} não iniciou.",
    serverOutput: "Últimas linhas do registo do servidor:",
    reverting:
      "A voltar à versão {{version}}, com a base de dados como estava antes da atualização",
    reverted:
      "O Novogent {{version}} está novamente a funcionar, com os dados como estavam antes da atualização. A atualização não foi aplicada.",
    revertFailed:
      "O Novogent {{version}} também não iniciou. A base de dados, como estava antes da atualização, está em {{file}}. Vê o motivo com novogent logs.",
    revertFailed_app:
      "O Novogent {{version}} também não iniciou. A base de dados, como estava antes da atualização, está em {{file}}. Vê o motivo no menu, em Novogent deste computador > Registo do servidor.",
    cannotRevert: "Não há nenhuma versão anterior a que voltar. Vê o motivo com novogent logs.",
    cannotRevert_app:
      "Não há nenhuma versão anterior a que voltar. Vê o motivo no menu, em Novogent deste computador > Registo do servidor.",
  },
  connect: {
    title: "Como as pessoas acedem ao Novogent",
    address: "O novo endereço",
    done: "O Novogent está agora acessível em {{url}}.",
  },
  quick: {
    starting: "A abrir um endereço temporário",
    ready: "Endereço temporário (até Ctrl+C)",
    temporary:
      "Quem tiver este endereço chega à página de início de sessão. Muda a cada execução; para um endereço fixo, usa novogent connect.",
    closed: "O endereço temporário está fechado.",
  },
  backup: {
    title: "A fazer uma cópia de segurança do Novogent",
    off: "As cópias de segurança ainda não têm chave de recuperação. Ativa-as na app, em Definições > Cópias de segurança; a chave só é mostrada uma vez.",
    steps: {
      hermes:
        "A copiar o Hermes: todos os Bots, com as suas conversas, memória, competências, rotinas e sessões iniciadas",
      database: "A copiar a base de dados e os segredos do Novogent",
      memory: "A copiar a base de dados da memória",
      archive:
        "A encriptar a cópia de segurança, pasta de trabalho incluída, com a chave de recuperação",
      folder: "A guardá-la na pasta das cópias de segurança",
      s3: "A carregá-la para o armazenamento",
    },
    problems: {
      off: "As cópias de segurança ainda não têm chave de recuperação.",
      notInstalled: "O Novogent não está instalado aqui.",
      busy: "Está em curso outra cópia de segurança ou um restauro.",
      hermes: "O Hermes não conseguiu fazer a sua cópia de segurança.",
      database: "Não foi possível ler a base de dados do Novogent.",
      archive:
        "Não foi possível escrever o ficheiro da cópia de segurança. Verifica o espaço livre em disco.",
    },
    done: "Cópia de segurança feita: {{file}} ({{size}})",
    missingMachines:
      "Faltam nesta cópia de segurança os dados de uma ou mais instalações do Hermes. Verifica as ligações em Definições > Servidor e faz uma nova cópia.",
    missingMemory:
      "Esta cópia de segurança não inclui a base de dados da memória: o seu Honcho estava parado.",
    missingHermesFiles:
      "O Hermes deixou alguns ficheiros de fora; o resto está na cópia de segurança.",
    folderFailed: "Não foi possível guardar na pasta das cópias de segurança.",
    s3Failed: "Não foi possível carregar para o armazenamento.",
  },
  restore: {
    title: "A restaurar uma cópia de segurança",
    noFile: "Não há nenhum ficheiro em {{file}}.",
    askKey: "Chave de recuperação da cópia de segurança",
    notAKey: "Uma chave de recuperação começa por AGE-SECRET-KEY-PQ-1.",
    fetching: "A transferir a cópia de segurança do armazenamento",
    opening: "A abrir a cópia de segurança",
    opened: "Cópia de segurança aberta, com data de {{date}}",
    wrongKey: "Esta chave de recuperação não abre a cópia de segurança.",
    notABackup: "Este ficheiro não é uma cópia de segurança do Novogent ou está danificado.",
    summaryTitle: "Na cópia de segurança",
    summary: "Data: {{date}}. Feita pelo Novogent {{novogent}}, com o Hermes {{hermes}}.",
    summaryMemory: "Inclui a base de dados da memória.",
    summaryNoMemory: "Não inclui a base de dados da memória.",
    undoPoint:
      "A fazer primeiro uma cópia de segurança desta instalação, para poderes anular o restauro",
    undoPointMade: "Cópia de segurança desta instalação guardada em {{file}}",
    stopping: "A parar o Novogent e os seus Bots",
    steps: {
      hermes: "A repor o Hermes: todos os Bots, com as suas conversas, memória e sessões iniciadas",
      database: "A repor a base de dados e o segredo do Novogent",
      workspace: "A repor a pasta de trabalho",
      memory: "A repor a base de dados da memória e a iniciar o seu Honcho",
    },
    hermesNote: "O Hermes deixou alguns ficheiros de fora:",
    hermesRefused:
      "O Hermes recusou a cópia de segurança e não restaurou nada. Esta instalação não mudou.",
    unchanged: "O Novogent está novamente a funcionar, como antes.",
    startYourself: "Volta a iniciar o Novogent: esta instalação não tem um serviço que o inicie.",
    workspaceAside: "A pasta de trabalho que aqui estava é agora {{folder}}.",
    memoryFailed:
      "Não foi possível repor o Honcho da memória: {{problem}} Os Bots não têm acesso à memória até ele voltar a funcionar.",
    done: "Restauro concluído. Para o anulares, restaura {{file}} com a mesma chave de recuperação.",
    failed: "O restauro parou antes de terminar.",
    undo: "Parte da cópia de segurança já foi reposta. Para voltares atrás, restaura {{file}} com a mesma chave de recuperação.",
  },
  rollback: {
    incompatible:
      "Esta versão não consegue ler os ID dos Bots do espaço de trabalho. Restaura a versão anterior com a sua própria base de dados e as suas pastas de trabalho.",
    none: "Não há nenhuma versão anterior a que voltar.",
    done: "Novogent novamente na versão {{folder}}.",
  },
  repair: {
    title: "A reparar a ligação do Novogent ao Hermes",
    noVersion:
      "Esta instalação não tem nenhuma versão que se possa reparar; executa novogent onboard para a voltares a instalar.",
    noVersion_app:
      "Esta instalação não tem nenhuma versão que se possa reparar; volta a instalá-la no menu, em Novogent deste computador > Repetir instalação.",
    moved: "O Novogent passou a usar o Hermes de {{to}} (antes era {{from}})",
    gateway: "A atualizar o serviço do gateway do Hermes",
    gatewayStarted: "O serviço do gateway do Hermes está atualizado e a funcionar",
    gatewayFailed: "O serviço do gateway do Hermes não iniciou",
    noGatewayService:
      "Esta pasta do Hermes não tem serviço do gateway; é o servidor do Novogent que inicia o gateway",
    done: "Reparação concluída: o Novogent comunica com o Hermes.",
    notDone:
      "O Novogent continua sem conseguir comunicar com o Hermes; a mensagem do Hermes, acima, indica a causa.",
    stopped: "Reparação interrompida.",
  },
  uninstall: {
    purgeQuestion:
      "Eliminar {{home}} com a base de dados do espaço de trabalho, o seu segredo e a pasta do Hermes do Novogent? Não é possível anular esta ação.",
    keptData:
      "Novogent removido. Os dados do espaço de trabalho ficam em {{home}}; novogent onboard volta a encontrá-los.",
    keptData_app:
      "Novogent removido. Os dados do espaço de trabalho ficam em {{home}}; se voltares a instalar o Novogent neste computador, são encontrados.",
    purged: "Novogent removido, com todos os dados.",
  },
};
