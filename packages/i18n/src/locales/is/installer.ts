import type { Translated } from "../../translation";

export const installer: Translated = {
  common: {
    yes: "já",
    no: "nei",
    cancelled:
      "Stöðvað. Skrefin sem er lokið halda sér. Keyrðu skipunina aftur til að halda áfram.",
    needsAnswer:
      'Ekkert svar við "{{question}}". Keyrðu skipunina í skipanaglugga eða gefðu svarið sem valkost (novogent help).',
  },
  companion: {
    title: "Tengja Hermes við vinnusvæði sem þegar er til",
    origin:
      "Sláðu inn HTTPS-veffang vinnusvæðisins. Á netþjóninum sjálfum geturðu notað http://127.0.0.1 með porti netþjónsins.",
    name: "Gefðu Hermes-uppsetningunni á þessari tölvu nafn. Notaðu sama nafn til að tengja hana aftur.",
    invalidName:
      "Notaðu 1 til 32 stafi: lágstafi frá a til z, tölustafi eða bandstrik. Byrjaðu á bókstaf eða tölustaf.",
    invalidOrigin: "Sláðu aðeins inn veffang vinnusvæðisins. Fjartenging krefst HTTPS.",
    secret: "Sláðu inn einnota pörunarkóðann úr Stillingar > Netþjónn í vinnusvæðinu þínu.",
    code: "Sláðu inn allan pörunarkóðann.",
    restore: "Endurheimta glataða Hermes-uppsetningu úr öryggisafriti vinnusvæðis á þessari tölvu?",
    renewCode:
      "Endurnýjaðu kóðann fyrir glötuðu uppsetninguna í Stillingar > Netþjónn og sláðu hann inn hér. Kóðinn segir til um vinnusvæðið.",
    backupFile: "Sláðu inn fulla slóð að .age-öryggisafriti eigandans á þessari tölvu.",
    invalidFile: "Sláðu inn fulla slóð að .age-skrá sem þegar er til.",
    installation:
      "Afritaðu auðkenni glötuðu uppsetningarinnar úr Stillingar > Netþjónn og sláðu það inn hér.",
    invalidInstallation: "Sláðu inn allt auðkenni uppsetningarinnar með bandstrikunum.",
    restoring: "Endurheimtir valda Hermes-uppsetningu",
    restoreFailed:
      "Ekki tókst að endurheimta þessa uppsetningu. Athugaðu öryggisafritið, vinnusvæðið og auðkenni uppsetningarinnar. Notaðu nýtt nafn ef þú vilt endurheimta aðra uppsetningu.",
    incomplete:
      "Í þessari möppu eru þegar gögn. Byrjaðu aftur með ónotuðu nafni til að endurheimta öryggisafritið.",
    retry:
      "Þessi uppsetning bíður pörunar. Opnaðu uppsetningarforritið, notaðu sama nafn og sama veffang vinnusvæðis og endurnýjaðu kóða uppsetningarinnar í Stillingar > Netþjónn.",
    foreign: "Þetta nafn tilheyrir öðru vinnusvæði. Veldu nýtt nafn.",
    busy: "Pörun eða viðhald er þegar í gangi á þessari Hermes-uppsetningu. Bíddu þar til því lýkur.",
    protected:
      "Í þessari möppu eru aðskildar Hermes-uppsetningar. Fjarlægðu Novogent án þess að eyða gögnunum.",
    options:
      "Þú getur sinnt viðhaldi á þessari tengingu án þess að uppfæra Hermes eða eyða gögnum þess. Slepptu --hermes og --purge.",
    missing:
      "Engin pöruð uppsetning fannst með þessu nafni. Athugaðu nafnið eða paraðu Hermes aftur.",
    incompatible:
      "Þessi uppsetning þarf Hermes {{min}} eða nýrra ásamt gáttarbiðlara þess. Athugaðu hvaða útgáfa er á þessari tölvu.",
    working:
      "Ekki tókst að staðfesta að Bottarnir séu lausir. Athugaðu Hermes og bíddu þar til vinnu í gangi lýkur.",
    older: "Þessi pakki er eldri en uppsetta útgáfan. Notaðu rollback með sama nafni uppsetningar.",
    affected: "Þessi breyting nær til uppsetningarinnar {{name}}. Bottar: {{bots}}.",
    maintained: "{{name}} tengdist vinnusvæðinu aftur með Novogent {{version}}.",
    removed:
      "Tengiþjónustan og uppsettar útgáfur voru fjarlægðar. Hermes-mappan, pörunin og vinnusvæðið eru óbreytt.",
    maintenanceFailed:
      "Viðhaldið mistókst. Athugaðu skrár uppsetningarinnar og tenginguna við vinnusvæðið áður en þú reynir aftur.",
    recovered: "Fyrri útgáfa var endurheimt. Keyrðu skipunina aftur til að reyna breytinguna á ný.",
    recoveryFailed:
      "Ekki tókst að ljúka endurheimtinni. Athugaðu Hermes og tenginguna við vinnusvæðið og keyrðu svo repair með sama nafni.",
    unavailable: "Þessi tölva getur ekki keyrt bakgrunnsþjónustu.",
    pairing: "Athugar vinnusvæðið og Hermes-uppsetninguna",
    failed:
      "Ekki tókst að staðfesta tenginguna. Athugaðu veffangið og fáðu nýjan kóða hjá eiganda vinnusvæðisins.",
    done: "Hermes er parað. Stöðu aðgangsathugana sérðu í Stillingar > Netþjónn.",
  },
  help: {
    companion: "Tengja aðskilda Hermes-uppsetningu við vinnusvæði sem þegar er til",
    usage: "Notkun: novogent <command> [valkostir]",
    onboard: "Setja Novogent upp á þessari tölvu eða keyra uppsetninguna aftur",
    doctor: "Athuga þessa tölvu, Hermes og uppsetninguna án þess að breyta neinu",
    repair: "Finna Hermes aftur og laga það sem hindrar samband við Novogent",
    status: "Sýna uppsetninguna og hvort hún svarar",
    control: "Ræsa, stöðva eða endurræsa netþjóninn (og göngin)",
    logs: "Sýna úttak netþjónsins; -f fylgist áfram með því, --tunnel sýnir úttak ganganna",
    update:
      "Setja þessa útgáfu upp og endurræsa; uppfærir Hermes fyrst ef útgáfan þarf það eða með --hermes",
    updateCheck:
      "Prófa uppfærsluna á afriti af gögnunum og segja hvað hún myndi gera; útgáfan í gangi helst óbreytt",
    rollback: "Fara aftur í útgáfuna sem var uppsett á undan þessari",
    connect: "Breyta því hvernig fólk opnar Novogent",
    quick: "Opna tímabundið, opinbert veffang án Cloudflare-reiknings, þar til ýtt er á Ctrl+C",
    serve: "Keyra netþjóninn í þessum skipanaglugga (þjónustan keyrir þetta)",
    uninstall: "Fjarlægja þjónusturnar og uppsettar útgáfur; --purge eyðir líka gögnunum",
    backup: "Taka núna öryggisafrit af allri uppsetningunni, eins og eftir tímaáætlun",
    restore: "Setja öryggisafrit í stað gagna þessarar uppsetningar; biður um endurheimtarlykilinn",
    options: "Valkostir:",
    home: "Mappa uppsetningarinnar (sjálfgefið ~/.novogent)",
    lang: "Tungumál þessara skilaboða",
    yes: "Spyrja einskis og nota sjálfgefið svar við hverri spurningu",
    access: "Hvernig fólk opnar Novogent, án þess að spyrja",
    memory: "Undirbúa Honcho fyrir minnið í Docker eða ekki, án þess að spyrja",
  },
  system: {
    title: "Þessi tölva",
    checking: "Athugar þessa tölvu",
    checked: "Tölvan athuguð",
    lowMemory:
      "Þessi tölva er með minna en 2 GB af vinnsluminni. Bottar gætu orðið hægir eða stöðvast.",
    lowDisk: "Minna en 5 GB eru laus á diskinum.",
    inContainer:
      "Þetta virðist vera gámur. Í gámi er einfaldara að nota Docker-mynd Novogent (deploy/docker).",
  },
  node: {
    looking: "Leitar að Node til að keyra netþjón Novogent",
    hermes: "Node {{version}} úr Hermes",
    system: "Node {{version}} á þessari tölvu ({{path}})",
    installing: "Biður Hermes að setja upp sitt eigið Node",
    installFailed: "Hermes gat ekki sett upp sitt eigið Node (kóði {{code}}).",
    missing:
      "Hvorki Hermes né þessi tölva er með Node {{min}} eða nýrra og Hermes gat ekki sett það upp.",
  },
  report: {
    os: "{{name}} ({{arch}})",
    memory: "Vinnsluminni: {{free}} GB laus af {{total}} GB",
    disk: "Diskur: {{free}} GB laus",
    service: "Bakgrunnsþjónustur: {{manager}}",
    serviceNone:
      "Enginn þjónustustjóri fyrir bakgrunnsþjónustur; Novogent keyrir aðeins meðan skipanagluggi heldur því opnu",
    linger:
      "Þjónustur notandans {{user}} stöðvast við útskráningu. Keyrðu þetta einu sinni til að halda Novogent gangandi: sudo loginctl enable-linger {{user}}",
    container: "Keyrir í gámi",
    root: "Keyrir sem root. Venjulegur notandareikningur er öruggari fyrir Botta.",
    tools: "Fannst: {{tools}}",
    hermesNone: "Ekkert Hermes á þessari tölvu",
    hermesBroken: "keyrir ekki: {{error}}",
    hermesMethod: "sett upp með {{method}} í {{dir}}",
    hermesOld: "eldra en {{min}}, elsta útgáfa Hermes sem Novogent virkar með",
    hermesNoClient: "þetta Hermes er ekki með gáttarbiðlara fyrir Node; uppfærðu það",
    hermesDesktop: "Tölvuforrit Hermes er uppsett: {{path}}",
    hermesContainer: "Hermes-gámur er í gangi: {{name}}",
    homeMissing: "{{path}} er ekki til enn",
    home: "{{path}}",
    homeProfiles_one: "{{count}} prófíll: {{names}}",
    homeProfiles_other: "{{count}} prófílar: {{names}}",
    homeModel: "Líkan: {{model}} ({{provider}})",
    homeNoModel: "Ekkert líkan valið enn",
    homeGatewayUp: "Gáttin er í gangi (v{{version}})",
    homeGatewayDown: "Gáttin er ekki í gangi",
    homePluginOn: "Kveikt er á viðbót Novogent ({{target}})",
    homePluginOff: "Viðbót Novogent er tengd, en slökkt er á henni ({{target}})",
    homeBotMode: "Hér eru þegar Bottar frá Novogent",
  },
  hermes: {
    title: "Hermes",
    looking: "Leitar að Hermes",
    shared:
      "Stöðvað því breyting á Hermes gæti truflað vinnu í þessum uppsetningum: {{names}}. Athugaðu hvaða uppsetningar deila Hermes áður en þú uppfærir það eða lagar.",
    unknown: "óþekkt uppsetning á þessari tölvu",
    found_one: "Fann {{count}} Hermes-uppsetningu",
    found_other: "Fann {{count}} Hermes-uppsetningar",
    oldQuestion: "Hermes {{version}} er eldra en {{min}}. Hvað á að gera?",
    update: "Uppfæra þetta Hermes",
    install: "Setja upp nýtt Hermes með opinbera uppsetningarforritinu",
    stop: "Hætta hér",
    stopHint: "Settu Hermes upp og keyrðu þetta svo aftur",
    missingQuestion: "Þessi tölva er ekki með Hermes sem Novogent getur notað. Setja það upp núna?",
    namedBroken:
      "Hermes sem var valið fyrir Novogent keyrir ekki ({{bin}}: {{problem}}). Engu var breytt. Lagaðu það eða veldu annað og keyrðu þetta svo aftur.",
    namedNoClient:
      "Hermes sem var valið fyrir Novogent ({{bin}}) er ekki með gáttarbiðlara fyrir Novogent. Engu var breytt. Uppfærðu það eða veldu annað og keyrðu þetta svo aftur.",
    stopped: "Stöðvað. Settu Hermes upp ({{url}}) og keyrðu svo novogent onboard aftur.",
    stopped_app:
      "Stöðvað. Settu Hermes upp ({{url}}) og settu svo Novogent aftur upp á þessari tölvu.",
    updating: "Uppfærir Hermes með uppfærsluforriti þess",
    updateFailed: "Uppfærslu Hermes lauk með kóðanum {{code}}.",
    installing: "Keyrir uppsetningarforrit Hermes ({{url}})",
    installFailed: "Uppsetningarforriti Hermes lauk með kóðanum {{code}}.",
    installed: "Hermes uppsett",
    notSettled:
      "Eftir uppsetningu og uppfærslu er enn ekkert Hermes sem Novogent getur notað. Sjá novogent doctor.",
    notSettled_app:
      "Eftir uppsetningu og uppfærslu er enn ekkert Hermes sem Novogent getur notað. Veldu Novogent á þessari tölvu > Athuga þessa tölvu í valmyndinni.",
    preparing: "Undirbýr Hermes fyrir vinnusvæðið",
    prepared: "Hermes er tilbúið",
  },
  home: {
    title: "Hermes-möppur",
    question: "Hvar eiga Bottar vinnusvæðisins að vera?",
    separate: "Í sinni eigin Hermes-möppu (mælt með)",
    separateHint: "{{path}}; þitt eigið Hermes helst óbreytt",
    existing: "Í þínu Hermes",
    existingHint_one: "{{path}}; {{count}} prófíll þar verður að Botta",
    existingHint_other: "{{path}}; {{count}} prófílar þar verða að Bottum",
    existingNew: "{{path}}, búin til núna",
    sharedGateway: "Gáttin í þínu Hermes er í gangi og Novogent notar hana líka.",
  },
  workspace: {
    question: "Mappa fyrir skrár og vinnu Botta",
    absolute: "Gefðu upp fulla slóð sem byrjar á / eða á drifstaf í Windows.",
    inRepository:
      "{{repository}} er git-hugbúnaðarsafn. Bottar sem vinna þar inni myndu telja það hluta af sinni eigin vinnu.",
  },
  port: {
    invalid: "{{port}} er ekki portnúmer (frá 1 til 65535).",
    moved: "Port {{from}} er upptekið; Novogent notar {{to}}.",
    busy: "Annað forrit notar port {{port}}.",
  },
  access: {
    question: "Hvernig á fólk að opna Novogent?",
    addressUsed: "Annað vinnusvæði notar þetta veffang. Veldu annað.",
    invalidHostname: "Gefðu upp hýsilheiti eins og novogent.example.com, án https://.",
    local: {
      label: "Aðeins þessi tölva",
      hint: "http://localhost; þú getur hvenær sem er bætt við aðgangi annars staðar frá í Stillingar > Fjaraðgangur eða með novogent connect",
      hint_app:
        "http://localhost; þú getur hvenær sem er bætt við aðgangi annars staðar frá undir „Novogent á þessari tölvu“ í valmyndinni",
    },
    lan: {
      label: "Staðarnet",
      hint: "Símar á sama neti opna {{address}}",
      none: "Þessi tölva er ekki með vistfang á staðarneti.",
      passkeys:
        "Vafrar leyfa aðgangslykla og tilkynningar aðeins yfir HTTPS eða á localhost. Skráðu þig inn með lykilorði á staðarneti.",
    },
    cloudflare: {
      label: "Cloudflare Tunnel (mælt með fyrir aðgang annars staðar frá)",
      hint: "Fast https-veffang á þínu léni án þess að opna port; þarf Cloudflare-reikning með léninu",
      hostname: "Veffang á léninu þínu",
      downloading: "Sækir cloudflared",
      downloaded: "cloudflared sótt",
      needsLogin:
        "Innskráning í Cloudflare þarf vafra. Keyrðu novogent connect í skipanaglugga eða veldu leiðina með token (cloudflare-token).",
      loginNote:
        "Cloudflare-síða opnast í vafranum: skráðu þig inn, veldu lénið og samþykktu. Ef enginn vafri opnast skaltu opna tengilinn sem cloudflared birtir.",
      loginFailed: "Innskráningu í Cloudflare lauk ekki.",
      downloadFailed: "Ekki tókst að sækja cloudflared.",
      creating: "Setur upp göngin",
      tunnelFailed: "Ekki tókst að setja göngin upp.",
      routing: "Beinir veffanginu að göngunum",
      recordExists: "{{host}} vísar þegar annað. Beina veffanginu að þessum göngum í staðinn?",
      routeFailed: "Ekki tókst að búa til DNS-færsluna.",
    },
    cloudflareToken: {
      label: "Cloudflare Tunnel með token",
      hint: "Búðu göngin til á stjórnborði Cloudflare og límdu token inn hér; þarf engan vafra á þessari tölvu",
      steps:
        "1. Á stjórnborði Cloudflare: Zero Trust > Networks > Tunnels > Create a tunnel (Cloudflared).\n2. Bættu við public hostname og stilltu þjónustuna á {{service}}\n3. Afritaðu token úr uppsetningarskipuninni sem birtist þar (langi textinn á eftir --token).",
      token: "Token fyrir göngin",
      invalid: "Þetta lítur ekki út eins og token fyrir göng.",
    },
    tailscale: {
      label: "Tailscale (einkanet)",
      ready: "Tækin þín á tailnet opna https://{{name}}",
      stopped: "Tailscale er uppsett, en ekki tengt. Keyrðu fyrst tailscale up.",
      missing: "Tailscale er ekki uppsett (tailscale.com/download).",
      serving: "Kveikir á tailnet-veffanginu",
      serveFailed:
        "tailscale serve mistókst. Hugsanlega þarf að kveikja á HTTPS fyrir tailnet í stjórnborði Tailscale, og án sudo þarf Tailscale þetta einu sinni: sudo tailscale set --operator=$USER",
    },
    proxy: {
      address:
        "IP-tala proxy-tölvunnar (Novogent treystir henni einni til að segja hver er að tengjast)",
      invalidAddress: "Gefðu upp IP-tölu, til dæmis 192.168.1.10.",
      label: "Mitt eigið lén og proxy-þjónn",
      hint: "Caddy, nginx, Traefik eða annar proxy-þjónn framan við þessa tölvu",
      url: "Veffangið sem fólk opnar",
      invalid: "Sláðu inn fullt veffang, til dæmis https://novogent.example.com.",
      remote:
        "Keyrir proxy-þjónninn á annarri tölvu? Þá hlustar Novogent á netinu, en ekki aðeins á þessari tölvu.",
      snippet: "Stillingar fyrir proxy-þjón (líka vistaðar í {{folder}})",
    },
  },
  app: {
    installing: "Setur Novogent upp",
    installed: "Novogent {{folder}} uppsett",
  },
  plugin: {
    enabling: "Kveikir á Hermes-viðbót Novogent",
    enabled: "Kveikt á viðbótinni",
    keptFolder: "Viðbótarmappan helst óbreytt",
    keptFolderNote:
      "Hermes er þegar með sína eigin möppu, plugins/novogent, og hún helst því óbreytt. Fjarlægðu hana og keyrðu þetta aftur til að nota viðbótina í þessari útgáfu.",
    reloading: "Hleður nýju viðbótinni í Hermes",
    reloaded_one: "Hermes keyrir nýju viðbótina fyrir {{count}} Botta",
    reloaded_other: "Hermes keyrir nýju viðbótina fyrir {{count}} Botta",
    noGateway: "Hermes-gáttin er ekki í gangi; hún hleður nýju viðbótinni þegar hún ræsist",
    notReloaded: "Hermes hélt fyrri viðbót",
    reloadFailed:
      "Hermes notar fyrri viðbót þar til gáttin er endurræst (hermes gateway restart). Bottar: {{bots}}.",
    reloadFailed_app:
      "Hermes notar fyrri viðbót þar til gáttin er endurræst, til dæmis þegar tölvan er endurræst. Bottar: {{bots}}.",
  },
  gateway: {
    installing: "Setur Hermes-gáttina upp sem þjónustu",
    installed: "Gáttarþjónusta Hermes er tilbúin",
    failed:
      "Ekki tókst að setja upp gáttarþjónustu Hermes; netþjónn Novogent ræsir gáttina þegar hennar er þörf",
    stopping: "Stöðvar Hermes-gáttina fyrir Botta Novogent",
    stopped: "Hermes-gáttin stöðvuð",
    notStopped: "Hermes-gáttin stöðvaðist ekki; Bottar hennar vinna áfram þar til hún hættir",
    checking: "Athugar samband Novogent við Hermes",
    reachable: "Novogent er í sambandi við Hermes",
    unreachable: "Novogent nær ekki sambandi við Hermes",
    reasonTitle: "Svar frá Hermes",
    repairLater:
      "Bottarnir geta ekki svarað fyrr en Novogent nær sambandi við Hermes. Þegar orsökin hér að ofan er leyst athugar novogent repair tenginguna og lagar hana.",
    repairLater_app:
      "Bottarnir geta ekki svarað fyrr en Novogent nær sambandi við Hermes. Þegar orsökin hér að ofan er leyst skaltu velja Novogent á þessari tölvu > Laga tengingu við Hermes í valmyndinni.",
  },
  service: {
    installing: "Setur bakgrunnsþjónustuna upp",
    installed: "Þjónustan er tilbúin ({{manager}})",
    starting: "Ræsir Novogent",
    started: "Novogent ræst",
    unavailable:
      "Þessi tölva er ekki með þjónustustjóra fyrir bakgrunnsþjónustur; ræstu Novogent handvirkt.",
    linger:
      "Þjónustur notandans {{user}} stöðvast við útskráningu. Keyrðu þetta einu sinni til að halda Novogent gangandi: sudo loginctl enable-linger {{user}}",
    lingerOn: "Novogent keyrir áfram eftir að þú skráir þig út",
    runYourself: "Ræstu Novogent með",
  },
  health: {
    waiting: "Bíður eftir svari frá netþjóninum",
    up: "Netþjónninn svarar (v{{version}})",
    timeout: "Netþjónninn svaraði ekki innan 90 sekúndna",
    failed: "Novogent ræstist ekki.",
    logsTitle: "Sjáðu ástæðuna með",
  },
  done: {
    title: "Novogent er tilbúið",
    open: "Opnaðu {{url}}",
    addresses: "Það svarar líka hér:",
    ownerLink:
      "Stofnaðu eigandareikning vinnusvæðisins með þessum tengli; uppsetningarkóðinn er í honum:",
    ownerCode: "Uppsetningarkóði, ef þú slærð veffangið inn: {{code}}",
    model: "Næst biður forritið um reikning fyrir líkan og fyrsti Bottinn bíður í spjallinu sínu.",
    connectLater: "Til að opna Novogent í síma eða annars staðar frá: novogent connect",
    outro: "Lokið.",
  },
  onboard: {
    title: "Novogent {{version}}",
    again:
      "Novogent {{version}} er þegar uppsett í {{home}}. Þessi keyrsla heldur gögnum vinnusvæðisins og breytir aðeins því sem þú velur.",
    applying: "Setur upp",
    stopped: "Uppsetningin var stöðvuð.",
  },
  doctor: {
    title: "Athugun á Novogent",
    noInstall: "Novogent er ekki uppsett í {{home}} enn (novogent onboard).",
    noInstall_app: "Novogent er ekki uppsett í {{home}} enn.",
    done: "Athugun lokið; engu var breytt.",
  },
  status: {
    title: "Uppsetning",
    version: "Útgáfa {{version}} ({{root}})",
    address: "Veffang: {{url}}",
    access: "Aðgangsleið: {{kind}}",
    workspace: "Vinnumappa: {{path}}",
    hermes: "Hermes: {{bin}}, mappa: {{home}}",
    server: "Þjónusta netþjónsins: {{state}}",
    tunnel: "Þjónusta ganganna: {{state}}",
    noService: "Engin bakgrunnsþjónusta; ræst handvirkt",
    up: "Svarar (v{{version}})",
    down: "Svarar ekki",
    ownerLink: "Skráning eiganda (þar til fyrsti reikningurinn er stofnaður): {{link}}",
    memory: "Minni (Honcho): {{url}}, {{state}}",
    memoryUp: "í gangi",
    memoryDown: "stöðvað",
    memoryUnknown: "Docker svarar ekki",
    kinds: {
      local: "aðeins þessi tölva",
      lan: "staðarnet",
      cloudflare: "Cloudflare Tunnel",
      "cloudflare-token": "Cloudflare Tunnel með token",
      tailscale: "Tailscale",
      proxy: "eigið lén og proxy-þjónn",
    },
  },
  manage: {
    notInstalled: "Novogent er ekki uppsett í {{home}} (novogent onboard).",
    notInstalled_app: "Novogent er ekki uppsett í {{home}}.",
    noService: "Þessi uppsetning er ekki með bakgrunnsþjónustu; keyrðu hana með novogent serve.",
    noService_app:
      "Þessi uppsetning keyrir án bakgrunnsþjónustu og því getur forritið hvorki ræst hana né stöðvað.",
    started: "Ræst",
    stopped: "Stöðvað",
    restarted: "Endurræst",
    restartYourself: "Endurræstu novogent serve sem er í gangi til að nota nýju útgáfuna.",
    restartYourself_app: "Endurræstu Novogent þar sem það keyrir til að nota nýju útgáfuna.",
  },
  memory: {
    ask: "Setja upp minni á þessari tölvu? Novogent sækir núna minnisþjónustuna Honcho í Docker og ræsir hana þegar þú velur líkön fyrir minnið í forritinu.",
    preparing: "Sækir Honcho fyrir minnið (tekur nokkrar mínútur í fyrsta sinn)",
    prepared: "Honcho fyrir minnið sótt",
    turnOn:
      "Til að kveikja á minni velurðu líkön fyrir það í forritinu undir Stillingar > Minni og svo „Setja upp minni“.",
    elsewhere:
      "Minnið keyrir á Honcho. Novogent setur það sjálft upp á Linux og macOS. Hér þarftu að keyra þitt eigið Honcho og tengja það í forritinu undir Stillingar > Minni.",
    docker: {
      missing:
        "Minnið keyrir á Honcho í Docker, sem þessi tölva er ekki með. Settu upp Docker með Compose og settu svo upp minnið í forritinu undir Stillingar > Minni.",
      stopped:
        "Minnið keyrir á Honcho í Docker, sem er ekki í gangi. Ræstu Docker og settu svo upp minnið í forritinu undir Stillingar > Minni.",
      denied:
        "Minnið keyrir á Honcho í Docker, sem hafnar þessum notanda. Bættu notandanum við hópinn docker og settu svo upp minnið í forritinu undir Stillingar > Minni.",
    },
    problems: {
      unsupported:
        "Novogent getur aðeins sett minnisþjónustuna Honcho upp sjálft á Linux og macOS.",
      noDocker: "Docker með Compose vantar.",
      dockerStopped: "Docker er ekki í gangi.",
      dockerDenied: "Docker hafnar þessum notanda.",
      portsBusy: "Annað forrit notar portin sem Honcho þarf fyrir minnið.",
      download:
        "Ekki tókst að sækja Honcho fyrir minnið. Reyndu aftur í forritinu undir Stillingar > Minni.",
      start: "Honcho fyrir minnið ræstist ekki.",
      timeout: "Honcho fyrir minnið svaraði ekki í tæka tíð.",
      database: "Ekki tókst að lesa eða skrifa í gagnagrunn minnisins.",
    },
    failed:
      "Ekki tókst að undirbúa Honcho fyrir minnið. Reyndu aftur í forritinu undir Stillingar > Minni.",
    updating: "Uppfærir Honcho fyrir minnið",
    updated: "Nýjasta útgáfa Honcho er uppsett fyrir minnið",
    updateFailed: "Honcho fyrir minnið var ekki uppfært",
    updateFailedNote:
      "Honcho fyrir minnið keyrir áfram á fyrri útgáfu. Athugaðu hvort Docker sé í gangi og uppfærðu svo aftur.",
  },
  update: {
    title: "Uppfærir Novogent",
    done: "Uppfært.",
    same: "Nákvæmlega þessi útgáfa af Novogent, {{version}}, er þegar í gangi.",
    older:
      "Þessi pakki er útgáfa {{version}}, eldri en sú uppsetta, {{installed}}. Farðu aftur í fyrri útgáfu með novogent rollback.",
    older_app:
      "Þetta forrit er með útgáfu {{version}}, eldri en þá uppsettu, {{installed}}. Til að fara aftur í fyrri útgáfu velurðu Novogent á þessari tölvu > Fara aftur í fyrri útgáfu í valmyndinni.",
    busy: "Verið er að taka öryggisafrit eða endurheimta. Uppfærðu þegar því lýkur.",
    checkTitle: "Prófar uppfærsluna í Novogent {{version}}",
    checkInstalled: "Pakkar nýju útgáfunnar setjast upp án vandræða",
    checkBefore: "Áður en þú uppfærir",
    checkOneWay:
      "Þessi uppfærsla gefur Bottum ný auðkenni og novogent rollback getur ekki afturkallað hana þegar hún hefur tekist. Taktu fyrst afrit af diski tölvunnar.",
    checkHermes:
      "Uppfærslan færir Hermes líka í nýjustu útgáfu og ekki er hægt að taka það til baka.",
    checkUntried:
      "Prófunin nær ekki til ræsingar nýju útgáfunnar. Ef hún ræsist ekki setur uppfærslan þessa útgáfu aftur á sinn stað.",
    checkDone:
      "Uppfærslan stóðst prófun á afriti af gögnunum þínum. Ekkert breyttist: Novogent {{version}} var í gangi allan tímann. Keyrðu novogent update til að setja hana upp.",
    checkFailed:
      "Uppfærslan myndi stöðvast hér. Ekkert breyttist: Novogent {{version}} var í gangi allan tímann.",
    diskFilled:
      "Diskurinn fylltist meðan verið var að vista gagnagrunn minnisins. Losaðu um pláss og uppfærðu svo aftur.",
    noRoom: "Uppfærslan þarf {{needed}} af lausu plássi á þessum diski, en þar eru {{free}}.",
    hermesNeeded:
      "Þessi útgáfa þarf Hermes {{min}} eða nýrra, en {{version}} er uppsett. Hermes verður uppfært þegar búið er að prófa nýju útgáfuna á afriti af gögnunum þínum.",
    hermesOld:
      "Hermes er enn í útgáfu {{version}}, en þessi útgáfa af Novogent þarf {{min}} eða nýrri. Novogent var ekki breytt. Uppfærðu Hermes og uppfærðu svo Novogent aftur.",
    hermesUntested:
      "Þessi útgáfa af Novogent hefur ekki verið prófuð með Hermes {{version}} enn; nýjasta prófaða útgáfan er {{tested}}. Í Stillingar > Netþjónn sérðu hvort þetta hefur áhrif á einhvern hluta Novogent.",
    stopping: "Stöðvar netþjóninn",
    stopped: "Netþjónn stöðvaður",
    saving: "Vistar gagnagrunninn eins og hann er",
    saved: "Gagnagrunnur vistaður í {{file}}",
    savingMemory: "Vistar gagnagrunn minnisins",
    memorySaved: "Gagnagrunnur minnisins vistaður í {{file}}",
    memoryNotSaved:
      "Ekki tókst að vista gagnagrunn minnisins og því heldur minnið núverandi útgáfu í þetta sinn.",
    memoryKept: "Minnið heldur núverandi útgáfu því ekki tókst að vista gagnagrunn þess fyrst.",
    trying: "Prófar gagnagrunnsbreytingar nýju útgáfunnar á afriti",
    tried_one: "{{count}} gagnagrunnsbreyting gengur upp",
    tried_other: "{{count}} gagnagrunnsbreytingar ganga upp",
    noChanges: "Þessi útgáfa breytir engu í gagnagrunninum",
    transferring: "Staðfestir auðkenni Botta og gögn vinnusvæðisins",
    transferred: "Gögn vinnusvæðisins og tengingar Botta staðfest",
    incompatible: "Þessi útgáfa getur ekki opnað öll vinnusvæðin. Veldu útgáfu sem styður þau.",
    protected:
      "Þessi uppsetning geymir fleiri vinnusvæði. Fjarlægðu hana án þess að eyða gögnum þeirra.",
    savedTransfer:
      "Eldri gagnagrunnur fyrir þessa útgáfu er þegar til. Endurheimtarskrár hans voru varðveittar.",
    uncertain:
      "Ekki tókst að staðfesta sum gögnin. Notaðu upprunalegu Hermes-uppsetninguna, sögu Bottanna og vinnumöppuna.",
    unverified: {
      home: "{{subject}} er ekki það sem þessi uppsetning var sett upp með. Settu upprunalegu Hermes-möppuna, tengil viðbótarinnar og vinnumöppuna aftur á sinn stað og uppfærðu svo aftur.",
      renamed:
        "Bottinn {{subject}} hét áður öðru nafni og því er ekki hægt að greina eldri gögn hans frá gögnum annars Botta.",
      older:
        "{{subject}} er eldra en Bottinn með því nafni og gæti því tilheyrt fyrri Botta. Afrituð eða endurheimt Hermes-mappa virðist líka nýrri en gögnin í henni.",
      history:
        "Aðgerðirnar sem eru skráðar á Bottann {{subject}} eru í sögu annars Botta og gætu því tilheyrt honum.",
      folder: "{{subject}} er tengill. Settu möppuna sjálfa þar í staðinn og uppfærðu svo aftur.",
      database: "Engin útgefin útgáfa skrifaði þennan gagnagrunn ({{subject}}).",
      record: "Ekki tókst að lesa þessa færslu: {{subject}}.",
      changed: "{{subject}} breyttist meðan á uppfærslunni stóð. Uppfærðu aftur.",
    },
    deletedBots: "Gögn og skrár eyddra Botta voru geymd undir þeirra eigin auðkenni: {{names}}.",
    severalPeople:
      "Nú á hver og einn sín eigin samtöl. Fyrsti eigandinn heldur samtölunum sem þegar eru til og allir aðrir reikningar mega spjalla við alla Botta og fela þeim verkefni. Breyttu þessu í Stillingar > Fólk.",
    unclaimed_one:
      "Ekki sést hver setti upp {{count}} rútínu eða kort. Slíkt atriði getur aðeins lesið gögn í bili. Opnaðu það og vistaðu til að það vinni í þínu nafni.",
    unclaimed_other:
      "Ekki sést hver setti upp {{count}} rútínur og kort. Slík atriði geta aðeins lesið gögn í bili. Opnaðu hvert þeirra og vistaðu til að það vinni í þínu nafni.",
    trialFailed: "Gagnagrunnsbreytingar nýju útgáfunnar mistókust á afritinu",
    stoppedBy: "Það sem stöðvaði uppfærsluna",
    unchanged: "Ekkert breyttist: Novogent {{version}} er aftur í gangi með óbreytt gögn.",
    stillDown:
      "Ekkert breyttist, en Novogent {{version}} svaraði ekki eftir endurræsingu. Sjáðu ástæðuna með novogent logs.",
    stillDown_app:
      "Ekkert breyttist, en Novogent {{version}} svaraði ekki eftir endurræsingu. Ástæðan sést undir Novogent á þessari tölvu > Úttak netþjóns í valmyndinni.",
    waiting: "Bíður eftir svari frá Novogent {{version}}",
    noAnswer: "Novogent {{version}} svaraði ekki",
    didNotStart: "Novogent {{version}} ræstist ekki.",
    serverOutput: "Síðasta úttak netþjónsins:",
    reverting: "Fer aftur í {{version}} með gagnagrunninn eins og hann var fyrir uppfærsluna",
    reverted:
      "Novogent {{version}} er aftur í gangi með gögnin eins og þau voru fyrir uppfærsluna. Uppfærslan tók ekki gildi.",
    revertFailed:
      "Novogent {{version}} ræstist ekki heldur. Gagnagrunnurinn eins og hann var fyrir uppfærsluna er í {{file}}. Sjáðu ástæðuna með novogent logs.",
    revertFailed_app:
      "Novogent {{version}} ræstist ekki heldur. Gagnagrunnurinn eins og hann var fyrir uppfærsluna er í {{file}}. Ástæðan sést undir Novogent á þessari tölvu > Úttak netþjóns í valmyndinni.",
    cannotRevert: "Engin fyrri útgáfa er til að fara aftur í. Sjáðu ástæðuna með novogent logs.",
    cannotRevert_app:
      "Engin fyrri útgáfa er til að fara aftur í. Ástæðan sést undir Novogent á þessari tölvu > Úttak netþjóns í valmyndinni.",
  },
  connect: {
    title: "Hvernig fólk opnar Novogent",
    address: "Nýja veffangið",
    done: "Fólk opnar nú Novogent á {{url}}.",
  },
  quick: {
    starting: "Opnar tímabundið veffang",
    ready: "Tímabundið veffang (þar til ýtt er á Ctrl+C)",
    temporary:
      "Allir sem hafa þetta veffang komast á innskráningarsíðuna. Það breytist við hverja keyrslu; notaðu novogent connect til að fá fast veffang.",
    closed: "Tímabundna veffanginu hefur verið lokað.",
  },
  backup: {
    title: "Tekur öryggisafrit af Novogent",
    off: "Öryggisafritin eru ekki með endurheimtarlykil enn. Kveiktu á þeim í forritinu undir Stillingar > Öryggisafrit; lykillinn birtist aðeins einu sinni.",
    steps: {
      hermes:
        "Tekur öryggisafrit af Hermes: öllum Bottum, samtölum þeirra, minni, færni, rútínum og innskráningum",
      database: "Tekur öryggisafrit af gagnagrunni og leynilyklum Novogent",
      memory: "Tekur öryggisafrit af gagnagrunni minnisins",
      archive: "Dulkóðar öryggisafritið með endurheimtarlyklinum, vinnumappan meðtalin",
      folder: "Afritar það í öryggisafritamöppuna",
      s3: "Hleður því upp í geymsluna",
    },
    problems: {
      off: "Öryggisafritin eru ekki með endurheimtarlykil enn.",
      notInstalled: "Novogent er ekki uppsett hér.",
      busy: "Önnur öryggisafritun eða endurheimt er í gangi.",
      hermes: "Hermes gat ekki tekið öryggisafrit af sér.",
      database: "Ekki tókst að lesa gagnagrunn Novogent.",
      archive: "Ekki tókst að skrifa öryggisafritið. Athugaðu laust pláss á diskinum.",
    },
    done: "Öryggisafrit tekið: {{file}} ({{size}})",
    missingMachines:
      "Í þetta öryggisafrit vantar gögn úr einni eða fleiri Hermes-uppsetningum. Athugaðu tengingar þeirra í Stillingar > Netþjónn og taktu nýtt öryggisafrit.",
    missingMemory: "Gagnagrunnur minnisins er ekki í þessu öryggisafriti: Honcho var ekki í gangi.",
    missingHermesFiles:
      "Hermes sleppti nokkrum skrám úr sínum hluta; afgangurinn er í öryggisafritinu.",
    folderFailed: "Ekki tókst að afrita í öryggisafritamöppuna.",
    s3Failed: "Ekki tókst að hlaða upp í geymsluna.",
  },
  restore: {
    title: "Endurheimtir öryggisafrit",
    noFile: "Engin skrá er á slóðinni {{file}}.",
    askKey: "Endurheimtarlykill öryggisafritsins",
    notAKey: "Endurheimtarlykill byrjar á AGE-SECRET-KEY-PQ-1.",
    fetching: "Sækir öryggisafritið úr geymslunni",
    opening: "Opnar öryggisafritið",
    opened: "Öryggisafrit opnað, tekið {{date}}",
    wrongKey: "Þessi endurheimtarlykill opnar ekki öryggisafritið.",
    notABackup: "Þessi skrá er ekki öryggisafrit úr Novogent eða hún er skemmd.",
    summaryTitle: "Í öryggisafritinu",
    summary: "Tekið {{date}} með Novogent {{novogent}} og Hermes {{hermes}}.",
    summaryMemory: "Gagnagrunnur minnisins er með.",
    summaryNoMemory: "Gagnagrunnur minnisins er ekki með.",
    undoPoint:
      "Tekur fyrst öryggisafrit af þessari uppsetningu svo hægt sé að afturkalla endurheimtina",
    undoPointMade: "Öryggisafrit af þessari uppsetningu er í {{file}}",
    stopping: "Stöðvar Novogent og Bottana",
    steps: {
      hermes: "Endurheimtir Hermes: alla Botta, samtöl þeirra, minni og innskráningar",
      database: "Endurheimtir gagnagrunn og leynilykil Novogent",
      workspace: "Endurheimtir vinnumöppuna",
      memory: "Endurheimtir gagnagrunn minnisins og ræsir Honcho",
    },
    hermesNote: "Hermes sleppti nokkrum skrám:",
    hermesRefused:
      "Hermes hafnaði öryggisafritinu og endurheimti ekkert. Þessi uppsetning er óbreytt.",
    unchanged: "Novogent er aftur í gangi eins og það var.",
    startYourself: "Ræstu Novogent aftur: þessi uppsetning er ekki með þjónustu sem ræsir það.",
    workspaceAside: "Vinnumappan sem var hér er núna {{folder}}.",
    memoryFailed:
      "Ekki tókst að endurheimta Honcho fyrir minnið: {{problem}} Bottar ná ekki í minnið fyrr en það er aftur í gangi.",
    done: "Endurheimtinni er lokið. Til að afturkalla hana endurheimtirðu {{file}} með sama endurheimtarlykli.",
    failed: "Endurheimtin stöðvaðist áður en henni lauk.",
    undo: "Hluti öryggisafritsins er kominn á sinn stað. Til að fara til baka endurheimtirðu {{file}} með sama endurheimtarlykli.",
  },
  rollback: {
    incompatible:
      "Þessi útgáfa getur ekki lesið auðkenni Botta í vinnusvæðinu. Endurheimtu fyrri útgáfu með hennar eigin gagnagrunni og vinnumöppum.",
    none: "Engin fyrri útgáfa er til að fara aftur í.",
    done: "Novogent er aftur í útgáfu {{folder}}.",
  },
  repair: {
    title: "Lagar tengingu Novogent við Hermes",
    noVersion:
      "Í þessari uppsetningu er engin útgáfa sem hægt er að laga; keyrðu novogent onboard til að setja hana upp aftur.",
    noVersion_app:
      "Í þessari uppsetningu er engin útgáfa sem hægt er að laga. Settu hana upp aftur með Novogent á þessari tölvu > Keyra uppsetninguna aftur í valmyndinni.",
    moved: "Novogent keyrir Hermes núna úr {{to}} (var áður {{from}})",
    gateway: "Uppfærir gáttarþjónustu Hermes",
    gatewayStarted: "Gáttarþjónusta Hermes er uppfærð og í gangi",
    gatewayFailed: "Gáttarþjónusta Hermes ræstist ekki",
    noGatewayService:
      "Engin gáttarþjónusta í þessari Hermes-möppu; netþjónn Novogent ræsir gáttina",
    done: "Lagað: Novogent er í sambandi við Hermes.",
    notDone:
      "Novogent nær enn ekki sambandi við Hermes; ástæðan er í svarinu frá Hermes hér að ofan.",
    stopped: "Viðgerðin stöðvaðist.",
  },
  uninstall: {
    purgeQuestion:
      "Eyða {{home}} ásamt gagnagrunni vinnusvæðisins, leynilyklinum og Hermes-möppu Novogent? Ekki er hægt að afturkalla þetta.",
    keptData:
      "Fjarlægt. Gögn vinnusvæðisins eru áfram í {{home}}; novogent onboard finnur þau aftur.",
    keptData_app:
      "Fjarlægt. Gögn vinnusvæðisins eru áfram í {{home}}; ef þú setur Novogent aftur upp á þessari tölvu finnast þau.",
    purged: "Fjarlægt ásamt öllum gögnum.",
  },
};
