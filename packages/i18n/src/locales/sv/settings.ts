import type { Translated } from "../../translation";

export const settings: Translated = {
  title: "Inställningar",
  loadError: "Servern går inte att nå just nu. Kontrollera att den är igång och försök igen.",
  hermesOffline: "Hermes går inte att nå just nu. Kontrollera att Hermes är igång och försök igen.",
  repair: {
    intro:
      "Reparationen letar upp Hermes igen, uppdaterar gatewaytjänsten och kontrollerar anslutningen. Arbetsytans data påverkas inte.",
    start: "Reparera anslutningen",
    running: "Reparerar…",
    reason: "Hermes svarade",
    done: "Reparerat. Novogent når Hermes igen.",
    restarting: "Reparerat. Novogent startar om för att använda anslutningen…",
    notDone: "Novogent når fortfarande inte Hermes. De sista stegen ovan visar varför.",
    failed: "Reparationen avbröts innan den var klar. Försök igen.",
    notInstalled: "Servern körs inte från en installation som Novogent kan reparera.",
  },
  readOnly: "Bara den som installerade Novogent kan ändra det här.",
  mainBot: {
    fallback: "Din huvudbot",
  },
  sections: {
    label: "Delar av inställningarna",
    setup: "Kom igång",
    account: "Konto",
    company: "Arbetsyta",
    models: "Modeller",
    notifications: "Notiser",
    security: "Säkerhet",
    remoteAccess: "Fjärråtkomst",
    backups: "Säkerhetskopior",
    memory: "Minne",
    server: "Server",
    about: "Om",
  },
  frame: {
    person: "{{name}}, {{title}}",
    line: "{{company}} · {{person}}",
  },
  index: {
    titleEmail: "{{title}} · {{email}}",
    companyAndBots: "Arbetsyta och Botar",
    access: "Åtkomst och säkerhet",
    services_one: "{{count}} tjänst",
    services_other: "{{count}} tjänster",
    quiet: "Tyst {{start}}–{{end}}",
    devices_one: "{{count}} enhet",
    devices_other: "{{count}} enheter",
    version: "Version {{version}}",
    serverHealthy: "Fungerar bra",
    serverDegraded: "Behöver ses över",
    serverUnreachable: "Hermes går inte att nå",
  },
  account: {
    title: "Konto",
    intro: "Personerna i arbetsytan ser ditt namn och din bild.",
  },
  company: {
    title: "Arbetsyta",
    intro: "Alla i arbetsytan ser samma namn, färg och logotyp.",
    name: "Namn",
    nameHint: "Visas bredvid arbetsytans ikon, i menyer och på sidan Arbetsyta.",
    nameFailed: "Namnet sparades inte. Försök igen.",
    saveName: "Spara namn",
    timeZone: "Tidszon",
    timeZoneNote:
      "Nya rutiner och veckorapporter följer den här klockan. Rutiner som redan finns behåller sin egen.",
    timeZoneFailed: "Tidszonen sparades inte. Försök igen.",
    contents: "I den här arbetsytan",
    teams: "Team",
    budget: "Budget",
    monthlyLimit: "Månadsgräns",
    noLimit: "Ingen",
    spent: "Förbrukat den här månaden",
    spentShare: "{{spent}} · {{share}} %",
  },
  rows: {
    models: "Modeller",
    modelsNone: "Inga än",
    bots: "Botar",
    people: "Personer",
    transfer: "Flytta och lämna över",
    server: "Server",
    remoteAccess: "Fjärråtkomst",
    backups: "Säkerhetskopior",
    backupsOn: "På",
    backupsOff: "Av",
    security: "Inloggning och säkerhet",
    changes: "Ändringslogg",
    about: "Om",
  },
  chat: {
    title: "Chatt",
    steps: "Visa stegen medan en Bot jobbar",
    stepsNote: "När det är av visas bara det senaste steget. Tryck på det för att se alla.",
    lookout: "Visa sidoanteckningar medan en Bot jobbar",
    lookoutNote:
      "När en Bot har gjort ett längre jobb åt dig kan en snabb genomgång av chatten lyfta fram en sak som du inte vill missa. Den görs med Botens egen modell.",
  },
  appearance: {
    title: "Utseende",
    theme: "Tema",
    system: "System",
    light: "Ljust",
    dark: "Mörkt",
    sample: "A",
    textSize: "Textstorlek",
    small: "Liten text",
    default: "Standardstorlek",
    large: "Stor text",
    larger: "Större text",
    largest: "Största texten",
    note: "Sparas i ditt konto, så det ser likadant ut på alla enheter där du loggar in.",
    companyColour: "Arbetsytans färg",
    companyColourNote:
      "Ikonen högst upp i menyn får den här färgen för alla. Välj en färg som gör det lätt att skilja dina arbetsytor åt.",
    companyColourFailed: "Färgen ändrades inte. Försök igen.",
    companyLogo: "Arbetsytans logotyp",
    companyLogoNote:
      "Alla ser logotypen till vänster på en bred skärm, på webbläsarfliken och i datorappens lista över arbetsytor.",
    companyLogoFailed: "Logotypen ändrades inte. Försök igen.",
  },
  picture: {
    choose: "Välj en bild",
    change: "Ändra",
    remove: "Ta bort",
    unreadable: "Novogent kan inte läsa filen som en bild. Välj en PNG, JPEG, WebP eller SVG.",
  },
  profile: {
    title: "Profil",
    picture: "Din bild",
    pictureNote: "Alla i arbetsytan ser den bredvid ditt namn.",
    pictureFailed: "Bilden ändrades inte. Försök igen.",
    name: "Namn",
    nameHint: "Namnet som andra ser i arbetsytan.",
    nameEmpty: "Skriv ett namn.",
    nameFailed: "Namnet ändrades inte. Försök igen.",
    save: "Spara",
    email: "E-postadress",
  },
  language: {
    title: "Språk",
    beta: "{{name}} (beta)",
  },
  timeZone: {
    title: "Tidszon",
    note: "Tider visas och ställs in enligt den här klockan.",
    device: "Automatiskt ({{zone}})",
    server: "Serverns klocka",
    company: "Arbetsytans klocka",
  },
  signOut: "Logga ut",
  signingOut: "Loggar ut…",
  signOutFailed: "Det gick inte att logga ut. Kontrollera uppkopplingen och försök igen.",
  backups: {
    title: "Säkerhetskopior",
    intro:
      "Novogent säkerhetskopierar arbetsytans data, konton, arbetsmapp och minne enligt ditt schema. Botarna, konversationerna och rutinerna på varje ansluten dator kommer också med.",
    unavailable:
      "Servern körs utan installationsmapp och gör därför inga säkerhetskopior. Säkerhetskopiera datamappen på platsen där den körs.",
    unavailableRestore:
      "För att gå tillbaka till ett tidigare läge stoppar du containern, återställer datavolymen från säkerhetskopian hos plattformen som kör den (Docker, Coolify) och startar containern igen.",
    off: {
      title: "Säkerhetskopiera arbetsytan enligt schema",
      body: "Varje säkerhetskopia krypteras med en återställningsnyckel som bara du har. Utan nyckeln kan ingen öppna den, inte ens Novogent.",
      start: "Slå på säkerhetskopiering",
    },
    key: {
      title: "Din återställningsnyckel",
      body: "Spara nyckeln i en lösenordshanterare, eller skriv ut den och förvara den säkert. Den öppnar alla säkerhetskopior som görs från och med nu. Novogent sparar den inte och kan inte visa den igen.",
      replacing:
        "Tidigare säkerhetskopior går bara att öppna med den gamla nyckeln. Behåll den tills de är borta.",
      copy: "Kopiera",
      copied: "Kopierat",
      save: "Spara som fil",
      fileName: "novogent-aterstallningsnyckel.txt",
      fileText:
        "# Återställningsnyckel för Novogent\n# Den öppnar säkerhetskopiorna som har gjorts med den: novogent restore --key-file <den här filen>, eller age -d -i <den här filen>.\n{{key}}\n",
      saved: "Jag har sparat återställningsnyckeln",
      turnOn: "Slå på säkerhetskopiering",
      useNew: "Använd den nya nyckeln",
      failed: "Det gick inte att skapa en nyckel. Försök igen.",
    },
    status: {
      title: "Status",
      last: "Senaste säkerhetskopian",
      never: "Ingen än",
      next: "Nästa säkerhetskopia",
      soon: "Om några minuter",
      running: "Säkerhetskopierar",
      now: "Säkerhetskopiera nu",
      failed: "Den senaste säkerhetskopieringen misslyckades",
    },
    steps: {
      hermes: "Säkerhetskopierar Botarna",
      database: "Säkerhetskopierar Novogents data",
      memory: "Säkerhetskopierar minnet",
      archive: "Krypterar säkerhetskopian",
      folder: "Kopierar den till mappen",
      s3: "Laddar upp den till lagringen",
    },
    problems: {
      off: "Säkerhetskopiorna har ingen återställningsnyckel än.",
      notInstalled: "Den här servern gör inga säkerhetskopior.",
      busy: "En annan säkerhetskopiering eller återställning pågår. Försök igen när den är klar.",
      hermes:
        "Hermes kunde inte säkerhetskopieras. Kontrollera att Hermes är igång och försök igen.",
      database: "Novogents data gick inte att läsa.",
      archive:
        "Säkerhetskopian gick inte att skriva. Kontrollera det lediga diskutrymmet på servern.",
    },
    missingMachines:
      "I den senaste säkerhetskopian saknas data från minst en parkopplad dator. Anslut datorerna och säkerhetskopiera igen innan du återställer arbetsytan.",
    missingMemory:
      "Minnets databas finns inte med i den senaste säkerhetskopian, eftersom minnestjänsten inte var igång. Se Inställningar > Minne.",
    missingHermesFiles:
      "Hermes utelämnade några filer ur den senaste säkerhetskopian. Resten finns med.",
    folderFailed: "Den senaste säkerhetskopian gick inte att kopiera till mappen.",
    s3Failed: "Den senaste säkerhetskopian gick inte att ladda upp till lagringen.",
    kept: {
      title: "På servern",
      footer_one: "Finns i {{location}} på servern. Varje plats behåller bara den senaste.",
      footer_other: "Finns i {{location}} på servern. Varje plats behåller de {{count}} senaste.",
      incomplete: "Ofullständig säkerhetskopia",
      memory: "med minne",
      beforeRestore: "gjord före en återställning",
      download: "Ladda ner säkerhetskopian från {{date}}",
      none: "Den första säkerhetskopian visas här när den är klar.",
    },
    schedule: {
      title: "När",
      shortcuts: "Snabbval",
      nightly: "Varje natt kl. 04:00",
      sixHours: "Var sjätte timme",
      hourly: "Varje timme",
      weekly: "Söndagar kl. 04:00",
      label: "Cron-uttryck",
      hint: "Minut, timme, dag i månaden, månad och veckodag, enligt serverns klocka ({{zone}}).",
      next: "Nästa: {{runs}}.",
      invalid:
        "Det schemat går inte att köra. Skriv fem fält, till exempel 0 4 * * * för varje natt kl. 04:00.",
      save: "Spara",
      footer:
        "En säkerhetskopia som servern missade medan den var avstängd görs så fort den är igång igen. Med Säkerhetskopiera nu gör du en när du vill.",
    },
    keep: {
      title: "Behåll",
      label: "Antal säkerhetskopior på varje plats",
      roomLabel: "Högsta utrymme på varje plats, i GB",
      roomHint:
        "Lämna tomt om du inte vill ha någon gräns. De äldsta raderas först, och den nyaste blir kvar även om den är större.",
      roomInvalid: "Skriv ett helt antal GB eller lämna tomt.",
      hint: "Den äldsta raderas när en ny görs.",
      invalid: "Skriv ett heltal från 1 till {{max}}.",
      save: "Spara",
    },
    folder: {
      title: "Kopiera till en mapp",
      footer:
        "En mapp på serverns dator, till exempel på en annan disk eller en som en synkapp laddar upp. Varje säkerhetskopia kopieras också dit.",
      label: "Mapp",
      hint: "Hela sökvägen till en mapp som finns, till exempel /mnt/backup/novogent",
      none: "Ingen",
      save: "Spara",
      remove: "Sluta kopiera",
      unwritable:
        "Novogent kan inte skriva till mappen. Kontrollera att den finns och att servern får skriva i den.",
    },
    s3: {
      title: "Kopiera till S3-lagring",
      footer:
        "Amazon S3, Cloudflare R2, Backblaze B2 eller annan lagring med S3-API. Varje säkerhetskopia laddas också upp dit, krypterad.",
      endpoint: "Endpoint",
      endpointHint:
        "Till exempel https://<account>.r2.cloudflarestorage.com eller https://s3.eu-central-1.amazonaws.com",
      region: "Region",
      regionHint: "auto för Cloudflare R2",
      bucket: "Bucket",
      prefix: "Mapp i bucketen",
      prefixHint: "Valfritt, ska sluta med /, till exempel novogent/",
      accessKeyId: "Access key ID",
      secretAccessKey: "Secret access key",
      secretKept: "Lämna tomt för att behålla den sparade",
      save: "Kontrollera och spara",
      remove: "Sluta ladda upp",
      refused:
        "Lagringen godtog inte nycklarna ({{code}}). Kontrollera bucketen och nyckelns behörigheter.",
      unreachable: "Lagringen gick inte att nå. Kontrollera endpointen.",
      needsSecret: "Fyll i Secret access key.",
    },
    recovery: {
      title: "Återställningsnyckel",
      newKey: "Skapa en ny återställningsnyckel",
      newKeyHint: "Om någon annan kan ha sett den gamla",
    },
    turnOff: "Stäng av säkerhetskopiering",
    restore: {
      title: "Återställning",
      footer:
        "Novogent säkerhetskopierar servern först, så att du kan ångra återställningen. Återställningen ersätter arbetsytans data och loggar ut alla. En Bot som någon har blivit av med efter säkerhetskopian får personen inte tillbaka. På en ny dator behåller till en början bara ägarna sina Botar. Ångra under ”Senaste ändringarna i organisationen” på sidan Organisation, så får alla tillbaka sina på en gång.",
      pairing:
        "Öppna Novogents datorapp på varje parkopplad dator. Använd datorns eget arkiv från den återställda säkerhetskopian och en ny parkopplingskod från arbetsytan.",
      start: "Återställ en säkerhetskopia",
      startHint: "Från servern, mappen, lagringen eller en fil på den här enheten",
      noService: {
        title: "Servern kan inte starta om sig själv",
        body: "Novogent stannar för att lägga in en säkerhetskopia, och här finns ingen bakgrundstjänst som startar det igen. Kör novogent restore med säkerhetskopians fil på serverns dator.",
      },
      last: "Senaste återställningen",
      stages: {
        fetching: "Laddar ner säkerhetskopian från lagringen",
        opening: "Öppnar säkerhetskopian",
        undoPoint: "Säkerhetskopierar det som finns här nu, så att återställningen går att ångra",
        stopping: "Stoppar Novogent och Botarna",
        hermes: "Återställer Botarna",
        database: "Återställer Novogents data",
        workspace: "Återställer arbetsmappen",
        memory: "Återställer minnet",
        starting: "Startar Novogent igen",
      },
      restarting:
        "Novogent är stoppat medan säkerhetskopian läggs in. Sidan fortsätter av sig själv när det är igång igen.",
      done: "Servern har återställts från säkerhetskopian från {{date}}.",
      undo: "För att ångra återställer du säkerhetskopian som gjordes strax innan ({{backup}}) med samma återställningsnyckel.",
      changedUndo:
        "En del av säkerhetskopian är på plats. För att gå tillbaka återställer du säkerhetskopian som gjordes strax innan ({{backup}}) med samma återställningsnyckel.",
      hermesNote: "Hermes utelämnade några filer.",
      hermesSays: "Hermes svarade",
      workspaceAside: "Arbetsmappen som fanns här ligger nu i {{folder}} på servern.",
      memoryFailed: "Minnet gick inte att återställa. Inställningar > Minne visar vad som behövs.",
      signIn:
        "Novogent är igång igen med kontona från säkerhetskopian. Logga in med ett av dem, med uppgifterna som gällde då, för att se hur återställningen gick.",
      signInAction: "Logga in",
      notBack:
        "Novogent är inte igång igen än. Ladda om sidan om några minuter. Om det inte hjälper startar du Novogent på serverns dator.",
      problems: {
        notInstalled: "Den här servern har ingen installation att återställa.",
        noService:
          "Ingen bakgrundstjänst startar servern igen efter en återställning. Kör novogent restore på serverns dator.",
        busy: "En säkerhetskopiering eller en annan återställning pågår. Försök igen när den är klar.",
        updating: "Hermes uppdateras. Återställ när uppdateringen är klar.",
        noFile: "Säkerhetskopian finns inte kvar där den låg. Välj den igen.",
        fetch:
          "Säkerhetskopian gick inte att ladda ner från lagringen. Kontrollera Kopiera till S3-lagring och försök igen.",
        wrongKey: "Återställningsnyckeln öppnar inte säkerhetskopian.",
        notABackup:
          "Novogent kunde inte verifiera säkerhetskopian. Välj en annan fullständig säkerhetskopia.",
        undoPoint:
          "Det som finns här nu gick inte att säkerhetskopiera först, så inget har återställts.",
        hermesRefused:
          "Hermes godtog inte säkerhetskopian och återställde inget. Novogent är oförändrat.",
        failed: "Återställningen avbröts innan den var klar.",
        lost: "Återställningen tog slut utan besked om hur den gick.",
      },
      sheet: {
        title: "Återställ en säkerhetskopia",
        description: "Säkerhetskopian du väljer ersätter arbetsytans data på servern.",
        backup: "Säkerhetskopia",
        choose: "Välj en säkerhetskopia",
        loadFailed: "Det går inte att visa säkerhetskopiorna just nu.",
        none: "Inga säkerhetskopior här än. Ladda upp en från den här enheten.",
        incomplete:
          "Arbetsytan kan bara återställas från en fullständig säkerhetskopia. Välj en annan eller ladda upp en fil.",
        unverified: "Inte verifierad",
        checkOnOpen:
          "Filen har inte verifierats. Novogent kontrollerar den med din återställningsnyckel innan data ersätts.",
        places: {
          here: "På servern",
          folder: "I mappen",
          s3: "I lagringen",
        },
        unread: {
          folder:
            "Mappen som säkerhetskopiorna kopieras till gick inte att läsa, så de som finns där visas inte.",
          s3: "Lagringen gick inte att nå, så säkerhetskopiorna där visas inte.",
        },
        upload: "Ladda upp en säkerhetskopia",
        uploading: "Laddar upp {{name}}: {{percent}}",
        uploaded: "Från den här enheten: {{name}}",
        uploadFailed: "Uppladdningen avbröts. Försök igen.",
        uploadNoRoom:
          "Säkerhetskopian får inte plats på serverns disk. Frigör utrymme och försök igen.",
        cancelUpload: "Avbryt uppladdningen",
        key: "Återställningsnyckel",
        keyHint:
          "Nyckeln du sparade när säkerhetskopieringen slogs på. Den börjar med AGE-SECRET-KEY-PQ-1.",
        warning:
          "Novogent säkerhetskopierar nuvarande data, ersätter dem och loggar ut alla. Efter omstarten loggar du in med ett konto från säkerhetskopian.",
        run: "Återställ",
      },
    },
    moving: {
      title: "Flytta till en annan dator",
      steps:
        "Gör en fullständig säkerhetskopia och stäng av den gamla servern, så att Botarna bara körs på ett ställe. Installera Novogent på den nya datorn. Öppna Inställningar > Säkerhetskopior och ladda upp filen, eller välj mappen eller lagringen där den finns. Återställ med din återställningsnyckel.",
    },
  },
  remoteAccess: {
    title: "Fjärråtkomst",
    intro: "Så når telefoner och andra datorer Novogent, hemma, på kontoret eller var som helst.",
    now: "Nu",
    alsoAt: "Svarar också på {{addresses}}.",
    choose: "Ändra till",
    kinds: {
      local: "Bara den här datorn",
      lan: "Lokalt nätverk",
      cloudflare: "Cloudflare Tunnel",
      cloudflareToken: "Cloudflare Tunnel med token",
      tailscale: "Tailscale",
      proxy: "Egen domän och omvänd proxy",
    },
    hints: {
      local: "Öppnas bara på den här datorn, på {{address}}.",
      lan: "Enheter i samma nätverk öppnar {{address}}. Lösennycklar och notiser kräver HTTPS, så logga in med lösenord där.",
      lanNone: "Datorn har ingen adress i det lokala nätverket.",
      cloudflare:
        "Rekommenderas för åtkomst var du än är: en fast https-adress på din egen domän, utan öppna portar. Kräver ett Cloudflare-konto där domänen finns.",
      cloudflareToken:
        "För en tunnel som du skapar i Cloudflares kontrollpanel. Klistra in tunnelns token här.",
      tailscaleReady: "Dina enheter i tailnetet öppnar https://{{name}} när Tailscale är på.",
      tailscaleStopped: "Tailscale är installerat på datorn men inte anslutet.",
      tailscaleMissing: "Tailscale är inte installerat på datorn.",
      proxy: "Caddy, nginx eller en annan omvänd proxy som du kör framför den här datorn.",
    },
    hostname: "Adress på din domän",
    hostnameHint:
      "Till exempel novogent.example.com, utan https://. Domänen måste finnas i ditt Cloudflare-konto.",
    signedIn: "Datorn är inloggad på Cloudflare.",
    signInFirst:
      "Du behöver logga in på Cloudflare först: en länk visas här, och där väljer du domän och godkänner.",
    tokenSteps:
      "Öppna Zero Trust, Networks, Tunnels i Cloudflares kontrollpanel och skapa en tunnel (Cloudflared). Lägg till ett public hostname med tjänsten http://127.0.0.1:{{port}}. Kopiera tokenen från installationskommandot som visas där: den långa texten efter --token.",
    tokenStepsSocket:
      "Öppna Zero Trust, Networks, Tunnels i Cloudflares kontrollpanel och skapa en tunnel (Cloudflared). Lägg till ett public hostname med tjänsten unix:{{socket}}. Kopiera tokenen från installationskommandot som visas där: den långa texten efter --token.",
    token: "Tunnelns token",
    tokenHint: "Den stannar på datorn och kan bara läsas av Novogent.",
    proxyUrl: "Adressen där Novogent öppnas",
    proxyUrlHint: "Till exempel https://novogent.example.com.",
    remoteProxy: "Proxyn körs på en annan dator",
    remoteProxyHint: "Då lyssnar Novogent på nätverket, inte bara på den här datorn.",
    proxyAddress: "IP-adress till proxyns dator",
    proxyAddressHint:
      "Till exempel 192.168.1.10. Novogent begränsar antalet inloggningsförsök per besökare och litar bara på den här adressen när det gäller vem besökaren är.",
    leaving:
      "Sidans adress, {{address}}, slutar fungera efter ändringen. Öppna {{next}} efteråt. På den här datorn fungerar alltid http://localhost:{{port}}.",
    passkeys:
      "En lösennyckel fungerar bara på adressen där den skapades. Logga in en gång med lösenord på den nya adressen och lägg till en lösennyckel där.",
    apply: "Använd",
    applying: "Ändrar…",
    stop: "Stoppa",
    stopped: "Stoppat. Inget har ändrats.",
    steps: {
      download: "Laddar ner cloudflared",
      signIn: "Väntar på inloggningen på Cloudflare",
      tunnel: "Ställer in tunneln",
      route: "Pekar adressen mot tunneln",
      serve: "Slår på adressen i tailnetet",
    },
    starting: "Startar",
    signInTitle: "Logga in på Cloudflare",
    signInBody:
      "Öppna inloggningen, välj domän och godkänn. Sidan går vidare av sig själv när du har godkänt. Länken fungerar på alla enheter.",
    signInOpen: "Öppna Cloudflares inloggning",
    restarting: "Sparat. Novogent startar om med den nya adressen…",
    back: "Fjärråtkomsten har ändrats. Novogent svarar på {{address}}.",
    elsewhere: "Sparat. Den här adressen slutar fungera nu. Öppna Novogent på den nya adressen.",
    openNew: "Öppna {{address}}",
    later: "Sparat. Det börjar gälla nästa gång Novogent startar.",
    timeout: "Novogent är inte igång igen än. Vänta en stund och ladda om sidan.",
    proxySettings:
      "Lägg in de här inställningarna i din proxy. De finns också sparade i {{folder}}.",
    done: "Klar",
    tryAgain: "Försök igen",
    replaceRecord: "Peka den hit",
    notInstalled:
      "Novogent körs här utan installationsprogrammet, till exempel i en container, så adressen ställs in där det körs.",
    answersAt: "Det svarar på {{addresses}}.",
    problems: {
      busy: "En annan ändring pågår. Försök igen när den är klar.",
      notInstalled:
        "Novogent körs här utan installationsprogrammet, så adressen ställs in där det körs.",
      hostname: "Skriv en adress, till exempel novogent.example.com, utan https://.",
      token: "Det ser inte ut som en tunneltoken.",
      proxyUrl: "Skriv en fullständig adress, till exempel https://novogent.example.com.",
      proxyAddress: "Skriv en IP-adress, till exempel 192.168.1.10.",
      noLanAddress: "Datorn har ingen adress i det lokala nätverket.",
      download:
        "Det gick inte att ladda ner cloudflared. Kontrollera datorns uppkoppling och försök igen.",
      signIn:
        "Inloggningen på Cloudflare blev inte klar. Försök igen och godkänn på sidan som öppnas.",
      tunnel: "Cloudflare kunde inte ställa in tunneln. Försök igen om en stund.",
      recordExists:
        "{{host}} pekar redan någon annanstans. Vill du peka den mot den här tunneln i stället?",
      route:
        "Cloudflare skapade inte adressen. Kontrollera att domänen finns i Cloudflare-kontot du loggade in med.",
      tailscaleMissing:
        "Tailscale är inte installerat på datorn. Installera det från tailscale.com, anslut det och försök igen.",
      tailscaleStopped: "Tailscale är installerat men inte anslutet. Anslut det och försök igen.",
      addressUsed: "En annan arbetsyta använder den här adressen. Välj ett annat värdnamn.",
      tailscaleServe:
        "Tailscale öppnade inte adressen. HTTPS kan behöva slås på för tailnetet i Tailscales administratörskonsol.",
      failed: "Det gick inte att ändra fjärråtkomsten. Försök igen.",
    },
  },
  keepAwake: {
    title: "Håll datorn vaken",
    off: "Av",
    offHint: "Datorn går in i viloläge som vanligt, även medan Botar jobbar.",
    working: "Medan Botar jobbar",
    workingHint: "Datorn håller sig vaken så länge någon Bot på den jobbar.",
    always: "Alltid",
    alwaysHint: "Datorn håller sig vaken så länge Novogent är igång.",
    holding: "Hålls vaken just nu.",
    resting: "Hålls inte vaken just nu.",
    lid: "En bärbar dator går ändå in i viloläge när du stänger locket.",
    notHere:
      "Novogent körs i en container här och kan inte hålla datorn vaken. Ställ in viloläget på datorn som kör containern.",
    failed: "Det gick inte att ändra. Försök igen.",
  },
  health: {
    title: "Systemstatus",
    logs: "Loggar",
    logsLine: "Vad Hermes och servern har skrivit ner under arbetet",
    hermesLogs: "Vad Hermes har loggat på den här datorn",
    issues: "Problem i inställningarna",
    issuesNone: "Hermes hittar inga fel i Botarnas inställningar på den här datorn.",
    issuesCount_one: "{{count}} problem",
    issuesCount_other: "{{count}} problem",
    issuesFailed: "Det gick inte att läsa problemen i inställningarna.",
    codex:
      "Med OpenAI-modeller är det Codex som svarar för den här Boten i stället för Hermes. Novogent stöder inte det: Boten kan då varken använda sitt minne eller Novogents verktyg.",
    codexLeave: "Använd Hermes",
    codexLeaveFor: "Använd Hermes för {{name}}",
    codexLeft: "Hermes svarar för {{name}} från och med nästa svar",
    codexFailed: "Det gick inte att ändra. Försök igen.",
    error: "Fel",
    warning: "Varning",
    audit: "Säkerhetskontroll",
    auditRun: "Kontrollera nu",
    auditRunning: "Kontrollerar paketen som Hermes använder…",
    auditNever: "Inte kontrollerat än",
    auditClean_one: "Inga kända sårbarheter i {{count}} paket",
    auditClean_other: "Inga kända sårbarheter i {{count}} paket",
    auditFound_one: "{{count}} känd sårbarhet, {{components}} paket kontrollerade",
    auditFound_other: "{{count}} kända sårbarheter, {{components}} paket kontrollerade",
    auditAt: "Kontrollerat {{day}} kl. {{time}}",
    auditFailed: "Kontrollen blev inte klar. Hermes svarade:",
    auditStartFailed: "Det gick inte att starta kontrollen. Försök igen.",
    auditPrivacy:
      "Hermes kontrollerar paketen som Hermes, tilläggen och standardbotens anslutningar använder på den här datorn. Bara paketens namn och versioner skickas till OSV.dev, en offentlig databas över sårbarheter.",
    fixedIn: "Åtgärdat i {{versions}}",
    noFix: "Ingen åtgärdad version än",
    severity: {
      critical: "Kritisk",
      high: "Hög",
      moderate: "Måttlig",
      low: "Låg",
      unknown: "Inte bedömd",
    },
  },
  logs: {
    title: "Loggar",
    intro:
      "De senaste raderna, med den nyaste sist. De kan innehålla sådant en Bot har läst eller skrivit, så bara du ser dem.",
    source: "Logg",
    bot: "Bot",
    level: "Nivå",
    search: "Sök",
    searchHint: "Visar bara rader som innehåller orden.",
    refresh: "Uppdatera",
    sources: {
      errors: "Fel",
      agent: "Botarnas arbete",
      gateway: "Gateway",
      mcp: "Anslutningar",
      update: "Hermes-uppdateringar",
      server: "Novogents server",
    },
    levels: {
      all: "Alla",
      info: "Info",
      warning: "Varningar",
      error: "Fel",
    },
    lines: "Loggrader",
    empty: "Inga rader matchar.",
    noServerLog:
      "Servern är inte installerad som en bakgrundstjänst här, så loggen finns där Novogent startades.",
    failed: "Det gick inte att läsa loggen.",
  },
  server: {
    title: "Server",
    intro: "Så mår Hermes på den här datorn.",
    status: "Status",
    healthy: "Fungerar bra",
    degraded: "Behöver ses över",
    hermes: "Hermes",
    plugin: "Novogents tillägg",
    pluginOff: "Inte påslaget",
    pluginStopped:
      "Arbetsytans funktioner är dolda tills tillägget är på. Be {{name}} i chatten att slå på tillägget novogent i Hermes.",
    background: "Meddelandeappar och rutiner",
    running: "Igång",
    stopped: "Stoppat",
    backgroundStopped:
      "Rutiner och meddelandeappar väntar tills det är igång igen. Be {{name}} i chatten att starta det.",
    storage: "Lagring",
    storageOk: "Fungerar bra",
    storageDegraded: "Behöver ses över",
    unknown: "Okänt",
    apps: "Meddelandeappar",
    appsCount: "{{connected}} av {{configured}} anslutna",
    memory: "Arbetsminne",
    disk: "Disk",
    free: "{{free}} ledigt av {{total}}",
    memoryElevated: "Arbetsminnet börjar ta slut. Botarna kan bli långsammare.",
    memoryCritical: "Arbetsminnet är nästan fullt. Hermes kan stanna tills minne frigörs.",
    diskElevated: "Diskutrymmet börjar ta slut.",
    diskCritical: "Disken är nästan full. Nytt arbete kanske inte sparas förrän utrymme frigörs.",
    data: "Här sparar Hermes sina data",
    dataLine: "Hermes sparar datorns chattar, minne, rutiner och uppgiftstavla här.",
    update: "Hermes-uppdateringar",
    checking: "Kontrollerar…",
    upToDate: "Senaste versionen",
    updateAvailable: "Det finns en nyare version av Hermes",
    behind_one: "Ligger {{count}} ändring efter",
    behind_other: "Ligger {{count}} ändringar efter",
    updateUnknown: "Det går inte att söka efter uppdateringar just nu.",
  },
  workspaces: {
    title: "Andra arbetsytor på servern",
    refresh: "Uppdatera arbetsytor",
    loadFailed: "Det gick inte att ladda arbetsytorna. Prova att uppdatera listan.",
    empty: "Det här är den enda arbetsytan på servern.",
    name: "Namn på den nya arbetsytan",
    hint: "Varje arbetsyta har egna konton, Botar och filer.",
    invalid: "Skriv ett namn på 1 till 80 tecken.",
    create: "Skapa arbetsyta",
    making:
      "Det kan ta ungefär en minut, sedan öppnas den av sig själv. Om du lämnar sidan fortsätter förberedelsen, och du kan öppna arbetsytan från Inställningar.",
    steps: {
      hermes: "En egen plats i Hermes",
      plugin: "Anslutningen mellan Hermes och Novogent",
      start: "Databasen och den första starten",
    },
    createFailed:
      "Det gick inte att bekräfta att arbetsytan skapades. Kontrollera listan innan du försöker igen.",
    open: "Öppna",
    openNamed: "Öppna {{name}}",
    openFailed: "Det gick inte att öppna arbetsytan. Försök igen.",
    unavailable: "Inte tillgänglig. Uppdatera listan för att kontrollera igen.",
  },
  machines: {
    title: "Datorer med Hermes",
    primary: "Den här servern",
    unnamed: "Dator {{id}}",
    add: "Parkoppla en ny dator",
    empty: "Inga parkopplade datorer än.",
    refresh: "Uppdatera datorer",
    loadFailed: "Det gick inte att ladda datorerna som hör till arbetsytan.",
    state: {
      online: "Online",
      pending: "Väntar på kontroll",
      offline: "Offline",
      paused: "Pausad",
      unpaired: "Behöver parkopplas",
    },
    pending:
      "Arbetet väntar tills Novogent har kontrollerat arbetsytans regler, budgetar, tillägg och filåtkomst.",
    paused: "Återanslut för att datorn ska nå arbetsytan igen.",
    unpaired: "Skapa en ny parkopplingskod för att ansluta datorn igen.",
    address: "Datorns adress",
    version: "Hermes-version",
    identity: "Installations-ID för Hermes",
    seen: "Senast ansluten",
    never: "Aldrig",
    capabilities: "Rapporterade funktioner",
    pluginFailed: "Det gick inte att kontrollera Novogents tillägg.",
    noModules: "Inga moduler",
    roster: "Lista över Botar",
    busyInput: "Meddelanden medan en Bot jobbar",
    none: "Inga rapporterade",
    name: "Datorns namn",
    invalid:
      "Använd 1 till 64 tecken: bokstäver, siffror, mellanslag, punkter, understreck, bindestreck och parenteser.",
    create: "Skapa parkopplingskod",
    pairHelp:
      "Öppna installationsprogrammet för hjälpappen på den andra datorn. Skriv arbetsytans HTTPS-adress och den här engångskoden.",
    expires: "Koden går ut kl. {{time}} och försvinner när du stänger fönstret.",
    expired: "Koden har gått ut. Stäng fönstret och skapa en ny.",
    pairFailed:
      "Det gick inte att skapa en kod. Kontrollera listan över datorer innan du försöker igen.",
    rename: "Byt namn",
    save: "Spara namn",
    test: "Testa anslutningen",
    testing: "Testar anslutningen…",
    testOk: "Datorn svarade.",
    testFailed: "Inget svar. Kontrollera att hjälpappen är igång och försök igen.",
    disconnect: "Pausa anslutningen",
    reconnect: "Återanslut",
    rotate: "Byt parkopplingsnyckel",
    recoveryId: "Datorns ID för återställning från säkerhetskopia",
    rotateWarning:
      "När du skapar en kod slutar den nuvarande nyckeln gälla direkt. Datorn måste parkopplas igen innan den kan återansluta.",
    revoke: "Återkalla åtkomst",
    revokeWarning:
      "Datorn förlorar sin åtkomst till arbetsytan för gott. Det går inte att ångra. Data på den andra datorn finns kvar där.",
    saving: "Sparar ändringar…",
    failed:
      "Det gick inte att bekräfta ändringen. Uppdatera listan över datorer innan du försöker igen.",
  },
  maintenanceRisk:
    "Underhållet kan också avbryta arbetet på {{names}}. Återanslut datorer som är offline och samordna uppdateringen eller reparationen på datorer som delar Hermes.",
  unknownMachine: "okänd dator",
  updates: {
    title: "Novogent-uppdateringar",
    notSetUp:
      "Automatiska uppdateringar är inte inställda i den här versionen. Den söker inte efter nya versioner av sig själv.",
    neverChecked: "Inte kontrollerat än",
    checked: "Senaste versionen. Kontrollerades senast: {{time}}.",
    checkedWaiting: "Kontrollerades senast: {{time}}",
    check: "Sök nu",
    checking: "Söker…",
    checkFailed: "Det gick inte att söka efter uppdateringar. Försök igen.",
    loadFailed: "Det gick inte att ladda Novogents uppdateringar.",
    problem: {
      unreachable:
        "Den senaste sökningen fick inget svar. Novogent försöker igen inom ungefär en timme.",
      refused:
        "Den senaste sökningen hittade något som inte är signerat av Novogents utvecklare. Det användes inte, och den här versionen är fortfarande igång.",
      tooNew:
        "Det finns en ny version som den här inte kan läsa. Kör novogent update på servern eller installera den senaste datorappen.",
      older:
        "Den senaste sökningen hittade en version som är äldre än den senast kända. Den användes inte.",
    },
    quiet: {
      unreached:
        "Novogent har inte nått sin uppdateringsadress på två veckor och kan därför sakna säkerhetsuppdateringar. Kontrollera serverns internetuppkoppling.",
      old: "Novogent har inte sett något nytt på flera månader. Om du känner till en nyare version kan det bero på att servern inte når den.",
    },
    waitingTitle: "Novogent {{version}}",
    urgency: {
      urgent: "Brådskande säkerhetsuppdatering",
      security: "Säkerhetsuppdatering",
      ordinary: "Ny version",
    },
    when: "Installeras av sig själv tidigast {{from}}, när dina Botar har jobbat klart, och senast {{latest}}.",
    postponed: "Uppskjuten. Installeras av sig själv tidigast {{from}} och senast {{latest}}.",
    hold: {
      ordinary: "Den installeras när du vill.",
      hermes:
        "Den kräver Hermes {{hermes}} eller senare. Uppdatera Hermes här nedanför först. En uppdatering av Hermes går inte att ångra, så Novogent gör det inte på egen hand.",
      shared:
        "Ett annat Novogent på serverns dator använder samma Hermes, så versionen installeras inte av sig själv. Välj ett tillfälle som passar och installera den här.",
      off: "Automatisk installation är avstängd, så versionen väntar på dig.",
      takenBack:
        "Någon gick tillbaka till versionen före den här, så den installeras inte av sig själv.",
      failed:
        "Installationen har misslyckats flera gånger, så Novogent försöker inte igen på egen hand.",
    },
    way: {
      container:
        "Novogent körs här från en Docker-avbildning. Uppdatera avbildningen där du kör den för att få nya versioner.",
      noService:
        "Servern har ingen bakgrundstjänst och kan därför inte starta om sig själv. Kör novogent update på servern för att få nya versioner.",
      development: "Det här är en utvecklingskopia. Nya versioner kommer med koden.",
      workspace:
        "Den första arbetsytan på servern sköter uppdateringarna för alla arbetsytor där. Öppna inställningarna i den arbetsytan för att se dem.",
    },
    notes: "Det här ändras",
    install: "Installera nu",
    postpone: "Skjut upp en dag",
    installHint:
      "Novogent är borta en minut eller två under installationen. Dina Botar fortsätter att jobba.",
    failedAction: "Det gick inte. Sidan visar nu hur läget är.",
    running: {
      starting: "Installerar Novogent {{version}}. Förbereder…",
      downloading: "Installerar Novogent {{version}}. Laddar ner…",
      checking: "Installerar Novogent {{version}}. Kontrollerar den nedladdade filen…",
      installing: "Installerar Novogent {{version}}. Novogent är borta en minut eller två…",
    },
    lastDone: "Novogent {{version}} installerades {{time}}.",
    lastFailed: "Installationen av Novogent {{version}} misslyckades {{time}}. {{why}}",
    why: {
      busy: "En säkerhetskopiering eller en annan ändring pågick. Novogent försöker igen.",
      download: "Nedladdningen blev inte klar.",
      refused: "Den nedladdade filen var inte den signerade versionen, så den användes inte.",
      hermes: "Hermes är äldre än vad versionen kräver.",
      update: "Den tidigare versionen är fortfarande igång.",
      interrupted: "Installationen avbröts, och den tidigare versionen är fortfarande igång.",
    },
    automatic: "Installera säkerhetsuppdateringar automatiskt",
    automaticHint:
      "Du får ett meddelande före och efter varje uppdatering. Andra uppdateringar väntar tills du installerar dem.",
    automaticFailed: "Det gick inte att ändra. Försök igen.",
    tell: {
      willTitle: "Novogent {{version}} åtgärdar ett säkerhetsproblem",
      willBody:
        "Versionen installeras av sig själv tidigast {{from}}, när dina Botar har jobbat klart, och senast {{latest}}. Du kan skjuta upp den under Inställningar > Server.\n\n{{notes}}",
      newTitle: "Novogent {{version}} är här",
      newBody: "Installera versionen under Inställningar > Server när det passar dig.\n\n{{notes}}",
      needsTitle: "Novogent {{version}} åtgärdar ett säkerhetsproblem och väntar på dig",
      needs: {
        hermes:
          "Versionen kräver Hermes {{hermes}} eller senare. En uppdatering av Hermes går inte att ångra. Uppdatera därför Hermes först under Inställningar > Server och installera Novogent där efteråt.",
        shared:
          "Ett annat Novogent på serverns dator använder samma Hermes, så versionen installeras inte av sig själv. Välj ett tillfälle som passar och installera den under Inställningar > Server.",
        off: "Automatisk installation är avstängd. Installera versionen under Inställningar > Server.",
        container:
          "Novogent körs här från en Docker-avbildning. Uppdatera avbildningen där du kör den.",
        noService: "Kör novogent update på servern för att installera versionen.",
      },
      doneTitle: "Novogent {{version}} har installerats",
      doneBody: "Den ersatte version {{from}}. Allt är igång igen.",
      failedTitle: "Novogent {{version}} gick inte att installera",
      failedBody:
        "Version {{from}} är fortfarande igång, och Novogent försöker inte igen på egen hand. Under Inställningar > Server ser du vad som hände.",
      failedAgain:
        "Version {{from}} är fortfarande igång. Novogent försöker igen på egen hand. Under Inställningar > Server ser du vad som hände.",
      quietTitle: "Novogent kan sakna uppdateringar",
      quietBody:
        "Det var länge sedan servern fick ny information om uppdateringar. Under Inställningar > Server ser du varför.",
    },
  },
  hermesUpdate: {
    start: "Uppdatera",
    startUntested: "Uppdatera ändå",
    untested:
      "Hermes {{version}} finns ute men är inte testad med den här versionen av Novogent än",
    untestedAny:
      "En nyare version av Hermes finns ute men är inte testad med den här versionen av Novogent än",
    untestedHint:
      "Den testade versionen kommer med en uppdatering av Novogent. Om du uppdaterar Hermes nu kan delar av Novogent sluta fungera, och Novogent kan inte gå tillbaka till den gamla versionen av Hermes.",
    ahead: "Hermes {{version}} är nyare än versionerna som Novogent har testats med",
    aheadFine:
      "Allt som Novogent anropar finns kvar. Om Hermes beter sig annorlunda syns det däremot inte här.",
    aheadUnknown: "Novogent kunde inte kontrollera om allt det anropar finns kvar.",
    aheadAffected:
      "De här delarna kanske inte fungerar förrän Novogent uppdateras: {{parts}}. Hermes erbjuder inte längre något som de anropar.",
    part: {
      connection: "anslutningen till Hermes",
      plugin: "Novogents tillägg i Hermes",
      chat: "chatt",
      bots: "Botar",
      groups: "grupper",
      models: "modeller och konton",
      connections: "anslutningar",
      passwords: "lösenord och nycklar",
      abilities: "förmågor",
      tasks: "uppgifter",
      routines: "rutiner",
      memory: "minne",
      files: "filer",
      messaging: "meddelandeappar",
      computer: "Botarnas dator",
      voice: "röst",
      apps: "appar",
      settings: "serverinställningar",
    },
    starting: "Startar uppdateringen…",
    waiting: "Väntar tills {{names}} har jobbat klart. Hermes ändrar inget förrän dess.",
    waitingAnyone: "Väntar på att pågående arbete ska bli klart. Hermes ändrar inget förrän dess.",
    waitLeft_one:
      "Om arbetet pågår i mer än {{count}} minut stoppas uppdateringen utan att något ändras.",
    waitLeft_other:
      "Om arbetet pågår i mer än {{count}} minuter stoppas uppdateringen utan att något ändras.",
    stopWork: "Avbryt arbetet och uppdatera nu",
    cancel: "Avbryt uppdateringen",
    cancelling: "Avbryter uppdateringen…",
    updating: "Uppdaterar Hermes…",
    fitting: "Hermes är uppdaterat. Novogent gör sig redo att använda den nya versionen…",
    steps: "Stegen i Hermes",
    passed: "Det valet finns inte längre.",
    restarting: "Nya Hermes är på plats. Novogent startar om för att använda den…",
    restartingVersion: "Hermes {{version}} är på plats. Novogent startar om för att använda den…",
    done: "Nya Hermes är redo, och dina Botar går att nå igen.",
    doneVersion: "Hermes {{version}} är redo, och dina Botar går att nå igen.",
    note: "Hermes lämnade en sak åt dig att göra:",
    notReached:
      "Hermes har uppdaterats, men Novogent når det inte än. Reparera anslutningen så kommer det tillbaka.",
    failed: "Uppdateringen blev inte klar. Reparera anslutningen om en Bot inte svarar.",
    refused: "Hermes startade inte uppdateringen.",
    lost: "Novogent tappade kontakten med uppdateringen. Titta igen om en stund och reparera anslutningen om en Bot inte svarar.",
    cancelled: "Uppdateringen avbröts. Inget har ändrats.",
    notInstalled:
      "Servern körs inte från en installation som Novogent kan uppdatera, så Hermes uppdateras där det installerades.",
    elsewhere:
      "Hermes uppdateras här tillsammans med det som kör det, till exempel containeravbildningen, inte från den här sidan.",
    hermesSays: "Hermes svarade",
  },
  whatsNew: {
    title: "Nyheter",
    heading: "Nytt i Novogent {{version}}",
    intro: "Novogent har uppdaterats. Det här är nytt.",
    row: "Nyheter",
    rowHint: "Det här är nytt i din version av Novogent",
    done: "Jag förstår",
    open: "Öppna",
    notes: {
      makingBot: {
        title: "Se en ny Bot bli till",
        body: "Medan Hermes gör i ordning en ny Bot visar Botens sida varje steg som blir klart. Du kan lämna sidan. Boten skapas ändå.",
      },
      languageLook: {
        title: "Ditt språk och utseende från start",
        body: "Den som är ny får först välja språk och utseende för sin enhet. Språket är från början enhetens eget, annars engelska.",
      },
      securityUpdates: {
        title: "Säkerhetsuppdateringar installeras av sig själva",
        body: "Novogent installerar nu sina egna säkerhetsuppdateringar och meddelar ägaren. Där det inte går, till exempel i Docker, visas ett meddelande för ägaren om vad som behöver göras. Ägaren kan stänga av automatisk installation under Inställningar > Server.",
      },
      botsCall: {
        title: "Botar kan ringa dig",
        body: "En Bot kan ringa dig i Novogent när du har bett om det eller när det gäller något viktigt. Du väljer vilka Botar som får ringa och när.",
      },
      setupInChat: {
        title: "Kom igång genom att chatta med en Bot",
        body: "Huvudboten guidar ägaren genom inställningarna i chatten och gör det mesta på egen hand när ägaren har sagt ja.",
      },
      designedCards: {
        title: "Snyggare kort från dina Botar",
        body: "Det en Bot ritar i ett svar ligger nu på ett kort med luft runt kanterna och med egna typsnitt och ikoner. Botarna utgår från femton färdiga designer och får veta när texten var svår att läsa eller hamnade utanför kortet.",
      },
      cardsEverywhere: {
        title: "Ritade kort väntar inte på något utifrån",
        body: "Ett kort som en Bot ritar väntar inte längre på typsnitt eller stilar från en annan webbplats. Det visas också när du öppnar Novogent på en adress utan https.",
      },
      repliesStay: {
        title: "Svaren stannar där de är",
        body: "Ett svar, eller en sida du har öppnat från det i helskärm, stängs eller försvinner inte längre för ett ögonblick när Botens nästa svar börjar direkt efteråt.",
      },
      onAMac: {
        title: "Testat på Mac",
        body: "Novogent har nu körts på en Mac med Apple-chip: datorappen, servern i bakgrunden, uppdateringarna och Cloudflare Tunnel.",
      },
      pullToRefresh: {
        title: "Dra för att uppdatera på telefonen",
        body: "Har du lagt till appen på telefonens hemskärm kan du dra nedåt högst upp på en sida för att ladda om den med den senaste versionen.",
      },
      pagesAfterUpdate: {
        title: "Sidor öppnas efter en uppdatering",
        body: "En sida som var öppen före en uppdatering laddar den nya versionen av sig själv i stället för att fastna på ett fel.",
      },
      memoryCap: {
        title: "Minnet fungerar med fler modeller",
        body: "Minnet ber nu varje modell om svar på det sätt modellen förväntar sig, så att även modeller som DeepSeek kan ta vara på det som sägs i konversationerna.",
      },
      notePlaces: {
        title: "Notiser öppnar rätt ställe",
        body: "En notis om en Bots svar öppnar chatten vid just det svaret, även i appen på telefonens hemskärm. En begäran om att ta över en dator öppnar den begäran.",
      },
      memoryFormat: {
        title: "Minnet lär sig med fler modeller",
        body: "En minnesmodell som inte godtar svarsformatet som minnet ber om svarar nu utan det, så att minnet kan ta vara på det som sägs i konversationerna.",
      },
      liveChat: {
        title: "Svar du kan följa",
        body: "Svaret visas medan Boten skriver det, även på telefonen. Ett redigerat meddelande visas direkt, och texten i Botens steg går att kopiera.",
      },
      pauseAll: {
        title: "Pausa allt arbete",
        body: "Ett reglage pausar alla Botar: rutiner och nya svar väntar tills någon återupptar dem, och det som redan pågår körs klart.",
      },
      forYou: {
        title: "För dig som en lista",
        body: "Det som väntar på dig finns i en enda lista med det nyaste först. Varje sak öppnas bredvid listan, där du svarar och kan ångra.",
      },
      views: {
        title: "Vyer för en Bots data",
        body: "Botar kan återanvända en sparad vy för att visa resultat i sina svar. Öppna Vyer för att se eller ta bort arbetsytans vyer.",
      },
      calls: {
        title: "Samtal som hör dig direkt",
        body: "I ett samtal hör Boten dig medan du pratar, svarar på ditt språk och börjar tala medan ljudet fortfarande skapas.",
      },
      planBudget: {
        title: "Så mycket är kvar av abonnemanget",
        body: "För en Bot som går på ett abonnemang visar sidan Budget hur mycket av det som är kvar.",
      },
      restoreBackup: {
        title: "Återställ en säkerhetskopia i appen",
        body: "Du eller en Bot kan återställa arbetsytan från en säkerhetskopia på sidan Säkerhetskopior.",
      },
      usageHistory: {
        title: "Användningshistorik",
        body: "Vad Botarna har kostat och hur många tokens de har använt, per tjänst, modell och Bot, under 7, 30 eller 90 dagar.",
      },
      pageLinks: {
        title: "Länkar till rätt sida",
        body: "När en Bot hänvisar dig till en inställning öppnar länken den sidan i appen. Står länken ensam visas den som ett kort.",
      },
      reviews: {
        title: "Granska en Bots förslag ett i taget",
        body: "Godkänn, ändra med en anteckning eller hoppa över varje alternativ som en Bot ber dig granska, och skicka sedan allt på en gång.",
      },
      tasksLine: {
        title: "Botens öppna uppgifter ovanför chatten",
        body: "En rad ovanför meddelandefältet visar vad Boten har kvar att göra, och därifrån öppnar du varje uppgift.",
      },
      learning: {
        title: "Välj hur en Bot lär sig",
        body: "På sidan för Botens minne väljer du om Boten ska lära sig på egen hand, eller fråga innan den sparar något.",
      },
      filePanel: {
        title: "Filer öppnas bredvid chatten",
        body: "En fil som en Bot lämnar över öppnas i sidopanelen, så att du kan läsa den utan att lämna konversationen.",
      },
    },
  },
  about: {
    title: "Om",
    versionRow: "Version",
    hermes: "Hermes",
    connection: "Anslutning",
    connected: "Ansluten",
    notConnected: "Inte ansluten",
    chats: "Här finns dina chattar",
    chatsLine: "I Hermes på den här servern.",
    license: "Licens",
    licenseLine:
      "PolyForm Noncommercial 1.0.0. Kommersiell användning kräver en kommersiell licens från Novogent.",
    diagnostics: "Ladda ner en diagnosfil",
    diagnosticsPreparing: "Förbereder…",
    diagnosticsFooter:
      "Versioner och inställningar för support. Nycklar visas bara som angivna eller inte angivna, och filen innehåller inga meddelanden, minnen eller filer. Inget skickas någonstans.",
    diagnosticsFailed: "Det gick inte att skapa diagnosfilen. Försök igen.",
  },
};
