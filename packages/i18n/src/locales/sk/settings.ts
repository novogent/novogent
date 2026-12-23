import type { Translated } from "../../translation";

export const settings: Translated = {
  title: "Nastavenia",
  loadError: "So serverom sa teraz nedá spojiť. Skontrolujte, či beží, a skúste to znova.",
  hermesOffline: "S Hermesom sa teraz nedá spojiť. Skontrolujte, či beží, a skúste to znova.",
  repair: {
    intro:
      "Oprava znova vyhľadá Hermes, aktualizuje jeho službu gateway a skontroluje pripojenie. Údaje pracovného priestoru sa nezmenia.",
    start: "Opraviť pripojenie",
    running: "Opravuje sa…",
    reason: "Odpoveď Hermesu",
    done: "Opravené. Novogent má znova spojenie s Hermesom.",
    restarting: "Opravené. Novogent sa reštartuje, aby sa oprava prejavila…",
    notDone:
      "Novogent sa stále nevie spojiť s Hermesom. Dôvod nájdete v posledných krokoch vyššie.",
    failed: "Oprava sa zastavila skôr, než skončila. Skúste to znova.",
    notInstalled: "Tento server nebeží z inštalácie, ktorú by Novogent vedel opraviť.",
  },
  readOnly: "Toto môže zmeniť iba ten, kto nainštaloval Novogent.",
  mainBot: {
    fallback: "Váš hlavný Bot",
  },
  sections: {
    label: "Sekcie nastavení",
    setup: "Nastavenie",
    account: "Účet",
    company: "Pracovný priestor",
    models: "Modely",
    notifications: "Upozornenia",
    security: "Zabezpečenie",
    remoteAccess: "Vzdialený prístup",
    backups: "Zálohy",
    memory: "Pamäť",
    server: "Server",
    about: "Informácie",
  },
  frame: {
    person: "{{name}}, {{title}}",
    line: "{{company}} · {{person}}",
  },
  index: {
    titleEmail: "{{title}} · {{email}}",
    companyAndBots: "Pracovný priestor a Boty",
    access: "Prístup a zabezpečenie",
    services_one: "{{count}} služba",
    services_few: "{{count}} služby",
    services_many: "{{count}} služby",
    services_other: "{{count}} služieb",
    quiet: "Tiché hodiny {{start}} – {{end}}",
    devices_one: "{{count}} zariadenie",
    devices_few: "{{count}} zariadenia",
    devices_many: "{{count}} zariadenia",
    devices_other: "{{count}} zariadení",
    version: "Verzia {{version}}",
    serverHealthy: "Všetko funguje",
    serverDegraded: "Vyžaduje pozornosť",
    serverUnreachable: "Nedá sa spojiť s Hermesom",
  },
  account: {
    title: "Účet",
    intro: "Vaše meno a fotku vidia ľudia v tomto pracovnom priestore.",
  },
  company: {
    title: "Pracovný priestor",
    intro: "Všetci v tomto pracovnom priestore vidia rovnaký názov, farbu aj logo.",
    name: "Názov",
    nameHint:
      "Zobrazuje sa vedľa ikony pracovného priestoru, v ponukách a na stránke „Pracovný priestor“.",
    nameFailed: "Názov sa neuložil. Skúste to znova.",
    saveName: "Uložiť názov",
    timeZone: "Časové pásmo",
    timeZoneNote:
      "Riadia sa ním nové rutiny a týždenné reporty. Rutiny, ktoré už máte, si nechajú svoje.",
    timeZoneFailed: "Časové pásmo sa neuložilo. Skúste to znova.",
    contents: "V tomto pracovnom priestore",
    teams: "Tímy",
    budget: "Rozpočet",
    monthlyLimit: "Mesačný limit",
    noLimit: "Žiadny",
    spent: "Minuté tento mesiac",
    spentShare: "{{spent}} · {{share}} %",
  },
  rows: {
    models: "Modely",
    modelsNone: "Zatiaľ žiadne",
    bots: "Boty",
    people: "Ľudia",
    transfer: "Presun a odovzdanie",
    server: "Server",
    remoteAccess: "Vzdialený prístup",
    backups: "Zálohy",
    backupsOn: "Zapnuté",
    backupsOff: "Vypnuté",
    security: "Prihlásenie a zabezpečenie",
    changes: "História zmien",
    about: "Informácie",
  },
  chat: {
    title: "Čet",
    steps: "Zobrazovať kroky, keď Bot pracuje",
    stepsNote: "Keď je to vypnuté, vidíte iba posledný krok. Klepnutím naň zobrazíte všetky.",
    lookout: "Poznámky na okraj, keď Bot pracuje",
    lookoutNote:
      "Keď pre vás Bot dokončí dlhšiu prácu, čet sa krátko skontroluje a poznámka vás môže upozorniť na jednu vec, ktorú by bola škoda prehliadnuť. Kontrola beží na modeli daného Bota.",
  },
  appearance: {
    title: "Vzhľad",
    theme: "Motív",
    system: "Systém",
    light: "Svetlý",
    dark: "Tmavý",
    sample: "A",
    textSize: "Veľkosť textu",
    small: "Malý text",
    default: "Predvolená veľkosť textu",
    large: "Väčší text",
    larger: "Veľký text",
    largest: "Najväčší text",
    note: "Ukladá sa k účtu, takže to na každom zariadení, kde sa prihlásite, bude vyzerať rovnako.",
    companyColour: "Farba pracovného priestoru",
    companyColourNote:
      "Touto farbou sa všetkým zobrazuje ikona v hornej časti ponuky. Vyberte takú, podľa ktorej svoje pracovné priestory ľahko rozoznáte.",
    companyColourFailed: "Farba sa nezmenila. Skúste to znova.",
    companyLogo: "Logo pracovného priestoru",
    companyLogoNote:
      "Toto logo vidia všetci na širokej obrazovke vľavo, na karte prehliadača a v zozname pracovných priestorov v aplikácii pre počítač.",
    companyLogoFailed: "Logo sa nezmenilo. Skúste to znova.",
  },
  picture: {
    choose: "Vybrať obrázok",
    change: "Zmeniť",
    remove: "Odobrať",
    unreadable:
      "Novogent tento súbor nevie načítať ako obrázok. Vyberte PNG, JPEG, WebP alebo SVG.",
  },
  profile: {
    title: "Profil",
    picture: "Vaša fotka",
    pictureNote: "Všetci v tomto pracovnom priestore ju vidia vedľa vášho mena.",
    pictureFailed: "Fotka sa nezmenila. Skúste to znova.",
    name: "Meno",
    nameHint: "Meno, ktoré vidia ľudia v tomto pracovnom priestore.",
    nameEmpty: "Napíšte meno.",
    nameFailed: "Meno sa nezmenilo. Skúste to znova.",
    save: "Uložiť",
    email: "E-mail",
  },
  language: {
    title: "Jazyk",
    beta: "{{name}} (beta)",
  },
  timeZone: {
    title: "Časové pásmo",
    note: "V tomto pásme sa časy zobrazujú aj nastavujú.",
    device: "Automaticky ({{zone}})",
    server: "Podľa servera",
    company: "Podľa pracovného priestoru",
  },
  signOut: "Odhlásiť sa",
  signingOut: "Odhlasuje sa…",
  signOutFailed: "Nepodarilo sa odhlásiť. Skontrolujte pripojenie a skúste to znova.",
  backups: {
    title: "Zálohy",
    intro:
      "Novogent podľa vášho harmonogramu zálohuje záznamy, účty, pracovný priečinok a pamäť pracovného priestoru. Na každom pripojenom počítači zálohuje aj Boty, konverzácie a rutiny.",
    unavailable:
      "Tento server beží bez inštalačného priečinka, takže zálohy nevytvára. Zálohujte priečinok s údajmi tam, kde server beží.",
    unavailableRestore:
      "Ak sa chcete vrátiť k staršiemu stavu, zastavte kontajner, obnovte jeho dátový zväzok zo zálohy platformy, na ktorej beží (Docker, Coolify), a znova ho spustite.",
    off: {
      title: "Zálohujte pracovný priestor pravidelne",
      body: "Každá záloha sa zašifruje kľúčom na obnovenie, ktorý máte iba vy. Bez neho zálohu nikto neotvorí, ani Novogent.",
      start: "Zapnúť zálohovanie",
    },
    key: {
      title: "Váš kľúč na obnovenie",
      body: "Uložte si ho do správcu hesiel alebo si ho vytlačte a dobre odložte. Otvorí každú zálohu, ktorá odteraz vznikne. Novogent si ho neukladá a znova ho už nezobrazí.",
      replacing:
        "Staršie zálohy sa budú dať otvoriť iba starým kľúčom. Nechajte si ho, kým tieto zálohy existujú.",
      copy: "Kopírovať",
      copied: "Skopírované",
      save: "Uložiť ako súbor",
      fileName: "novogent-kluc-na-obnovenie.txt",
      fileText:
        "# Kľúč na obnovenie pre Novogent\n# Otvára zálohy, ktoré s ním vznikli: novogent restore --key-file <tento súbor> alebo age -d -i <tento súbor>.\n{{key}}\n",
      saved: "Kľúč na obnovenie mám uložený",
      turnOn: "Zapnúť zálohovanie",
      useNew: "Použiť nový kľúč",
      failed: "Nepodarilo sa vytvoriť kľúč. Skúste to znova.",
    },
    status: {
      title: "Stav",
      last: "Posledná záloha",
      never: "Zatiaľ žiadna",
      next: "Ďalšia záloha",
      soon: "O pár minút",
      running: "Zálohuje sa",
      now: "Zálohovať teraz",
      failed: "Posledná záloha zlyhala",
    },
    steps: {
      hermes: "Zálohujú sa Boty",
      database: "Zálohujú sa záznamy Novogentu",
      memory: "Zálohuje sa pamäť",
      archive: "Záloha sa šifruje",
      folder: "Kopíruje sa do priečinka",
      s3: "Nahráva sa do úložiska",
    },
    problems: {
      off: "Zálohy zatiaľ nemajú kľúč na obnovenie.",
      notInstalled: "Tento server nevytvára zálohy.",
      busy: "Práve prebieha iné zálohovanie alebo obnovenie. Keď skončí, skúste to znova.",
      hermes: "Hermes sa nedokázal zálohovať. Skontrolujte, či beží, a skúste to znova.",
      database: "Záznamy Novogentu sa nepodarilo prečítať.",
      archive: "Zálohu sa nepodarilo zapísať. Skontrolujte voľné miesto na disku servera.",
    },
    missingMachines:
      "V poslednej zálohe chýbajú údaje aspoň z jedného spárovaného počítača. Skôr než pracovný priestor obnovíte, znova pripojte všetky počítače a spustite zálohovanie.",
    missingMemory:
      "V poslednej zálohe chýba databáza pamäti, lebo jej služba nebežala. Stav nájdete v časti Nastavenia > Pamäť.",
    missingHermesFiles:
      "Hermes do poslednej zálohy nezahrnul niekoľko súborov. Všetko ostatné v nej je.",
    folderFailed: "Poslednú zálohu sa nepodarilo skopírovať do priečinka.",
    s3Failed: "Poslednú zálohu sa nepodarilo nahrať do úložiska.",
    kept: {
      title: "Na serveri",
      footer_one:
        "Na serveri v priečinku {{location}}. Na každom mieste ostáva {{count}} najnovšia záloha.",
      footer_few:
        "Na serveri v priečinku {{location}}. Na každom mieste ostávajú {{count}} najnovšie zálohy.",
      footer_many:
        "Na serveri v priečinku {{location}}. Na každom mieste ostáva {{count}} najnovšej zálohy.",
      footer_other:
        "Na serveri v priečinku {{location}}. Na každom mieste ostáva {{count}} najnovších záloh.",
      incomplete: "Neúplná záloha",
      memory: "s pamäťou",
      beforeRestore: "vytvorená pred obnovením",
      download: "Stiahnuť zálohu: {{date}}",
      none: "Prvá záloha sa tu zobrazí, keď bude hotová.",
    },
    schedule: {
      title: "Kedy",
      shortcuts: "Skratky",
      nightly: "Každú noc o 4:00",
      sixHours: "Každých 6 hodín",
      hourly: "Každú hodinu",
      weekly: "V nedeľu o 4:00",
      label: "Výraz cron",
      hint: "Minúta, hodina, deň v mesiaci, mesiac a deň v týždni, podľa času servera ({{zone}}).",
      next: "Ďalšie: {{runs}}",
      invalid:
        "Podľa tohto harmonogramu sa nič nespustí. Napíšte päť polí, napríklad 0 4 * * * pre každú noc o 4:00.",
      save: "Uložiť",
      footer:
        "Zálohu, ktorú server zmeškal, lebo bol vypnutý, vytvorí hneď po zapnutí. Tlačidlom „Zálohovať teraz“ môžete zálohovať kedykoľvek.",
    },
    keep: {
      title: "Uchovávanie",
      label: "Počet záloh na každom mieste",
      roomLabel: "Maximálna veľkosť záloh na každom mieste, v GB",
      roomHint:
        "Ak nechcete limit, nechajte pole prázdne. Najprv sa odstraňujú najstaršie. Najnovšia ostane, aj keď je väčšia.",
      roomInvalid: "Zadajte celé číslo v GB alebo nechajte pole prázdne.",
      hint: "Keď pribudne nová, najstaršia sa odstráni.",
      invalid: "Zadajte celé číslo od 1 do {{max}}.",
      save: "Uložiť",
    },
    folder: {
      title: "Kopírovať do priečinka",
      footer:
        "Priečinok na počítači servera, napríklad na inom disku alebo taký, ktorý nahráva synchronizačná aplikácia. Každá záloha sa skopíruje aj tam.",
      label: "Priečinok",
      hint: "Úplná cesta k existujúcemu priečinku, napríklad /mnt/zaloha/novogent",
      none: "Žiadny",
      save: "Uložiť",
      remove: "Prestať kopírovať",
      unwritable:
        "Novogent nemôže zapisovať do tohto priečinka. Skontrolujte, či existuje a či doň server smie zapisovať.",
    },
    s3: {
      title: "Kopírovať do úložiska S3",
      footer:
        "Amazon S3, Cloudflare R2, Backblaze B2 alebo iné úložisko s rozhraním S3 API. Každá záloha sa zašifrovaná nahrá aj tam.",
      endpoint: "Adresa služby",
      endpointHint:
        "Napríklad https://<account>.r2.cloudflarestorage.com alebo https://s3.eu-central-1.amazonaws.com",
      region: "Región",
      regionHint: "Pre Cloudflare R2 zadajte auto",
      bucket: "Bucket",
      prefix: "Priečinok v buckete",
      prefixHint: "Nepovinné, končí sa znakom /, napríklad novogent/",
      accessKeyId: "Access key ID",
      secretAccessKey: "Secret access key",
      secretKept: "Ak pole necháte prázdne, ostane uložený kľúč",
      save: "Skontrolovať a uložiť",
      remove: "Prestať nahrávať",
      refused: "Úložisko kľúče odmietlo ({{code}}). Skontrolujte bucket a oprávnenia kľúča.",
      unreachable: "S úložiskom sa nepodarilo spojiť. Skontrolujte adresu služby.",
      needsSecret: "Zadajte Secret access key.",
    },
    recovery: {
      title: "Kľúč na obnovenie",
      newKey: "Vytvoriť nový kľúč na obnovenie",
      newKeyHint: "Ak ten doterajší mohol vidieť niekto iný",
    },
    turnOff: "Vypnúť zálohovanie",
    restore: {
      title: "Obnovenie",
      footer:
        "Novogent najprv zálohuje tento server, aby sa obnovenie dalo vrátiť späť. Obnovenie nahradí údaje pracovného priestoru a všetkých odhlási. Ak ste niekomu po vytvorení zálohy odobrali Bota, znova ho nedostane. Na novom počítači ostanú Boty spočiatku iba vlastníkom. Keď na stránke „Štruktúra tímu“ v časti „Posledné zmeny v štruktúre“ zvolíte „Vrátiť späť“, všetci dostanú svoje Boty naraz.",
      pairing:
        "Na každom spárovanom počítači otvorte aplikáciu Novogent pre počítač. Použite archív daného počítača z obnovenej zálohy a nový párovací kód z pracovného priestoru.",
      start: "Obnoviť zo zálohy",
      startHint: "Zo servera, z priečinka, z úložiska alebo zo súboru v tomto zariadení",
      noService: {
        title: "Tento server sa nedokáže sám reštartovať",
        body: "Pri obnovovaní zálohy sa Novogent zastaví a tu ho žiadna služba znova nespustí. Na počítači servera spustite príkaz novogent restore so súborom zálohy.",
      },
      last: "Posledné obnovenie",
      stages: {
        fetching: "Záloha sa sťahuje z úložiska",
        opening: "Záloha sa otvára",
        undoPoint: "Zálohuje sa súčasný stav, aby sa obnovenie dalo vrátiť späť",
        stopping: "Zastavuje sa Novogent a jeho Boty",
        hermes: "Obnovujú sa Boty",
        database: "Obnovujú sa záznamy Novogentu",
        workspace: "Obnovuje sa pracovný priečinok",
        memory: "Obnovuje sa pamäť",
        starting: "Novogent sa znova spúšťa",
      },
      restarting:
        "Kým sa záloha obnovuje, Novogent nebeží. Keď znova nabehne, táto stránka bude sama pokračovať.",
      done: "Server je obnovený zo zálohy: {{date}}",
      undo: "Ak to chcete vrátiť späť, obnovte zálohu vytvorenú tesne predtým ({{backup}}) tým istým kľúčom na obnovenie.",
      changedUndo:
        "Obnovila sa iba časť zálohy. Ak sa chcete vrátiť, obnovte zálohu vytvorenú tesne predtým ({{backup}}) tým istým kľúčom na obnovenie.",
      hermesNote: "Hermes niektoré súbory vynechal.",
      hermesSays: "Odpoveď Hermesu",
      workspaceAside: "Pôvodný pracovný priečinok nájdete na serveri tu: {{folder}}",
      memoryFailed:
        "Pamäť sa nepodarilo obnoviť. Čo potrebuje, zistíte v časti Nastavenia > Pamäť.",
      signIn:
        "Novogent znova beží, s účtami zo zálohy. Prihláste sa údajmi, ktoré platili v čase zálohy, a uvidíte, ako obnovenie dopadlo.",
      signInAction: "Prihlásiť sa",
      notBack:
        "Novogent ešte nenabehol. O pár minút načítajte túto stránku znova. Ak nenabehne ani potom, spustite ho na počítači servera.",
      problems: {
        notInstalled: "Na tomto serveri nie je inštalácia, ktorá by sa dala obnoviť.",
        noService:
          "Po obnovení tento server žiadna služba znova nespustí. Na počítači servera spustite príkaz novogent restore.",
        busy: "Práve prebieha zálohovanie alebo iné obnovenie. Keď skončí, skúste to znova.",
        updating: "Hermes sa práve aktualizuje. Obnovenie spustite, keď aktualizácia skončí.",
        noFile: "Záloha už nie je tam, kde bola. Vyberte ju znova.",
        fetch:
          "Zálohu sa nepodarilo stiahnuť z úložiska. Skontrolujte časť „Kopírovať do úložiska S3“ a skúste to znova.",
        wrongKey: "Tento kľúč na obnovenie zálohu neotvorí.",
        notABackup: "Novogent nedokázal túto zálohu overiť. Vyberte inú úplnú zálohu.",
        undoPoint: "Súčasný stav sa nepodarilo najprv zálohovať, preto sa nič neobnovilo.",
        hermesRefused: "Hermes zálohu odmietol a nič neobnovil. Tento Novogent sa nezmenil.",
        failed: "Obnovenie sa zastavilo skôr, než skončilo.",
        lost: "Obnovenie skončilo, ale nevie sa, s akým výsledkom.",
      },
      sheet: {
        title: "Obnoviť zo zálohy",
        description: "Vybraná záloha nahradí údaje pracovného priestoru na tomto serveri.",
        backup: "Záloha",
        choose: "Vyberte zálohu",
        loadFailed: "Zoznam záloh sa teraz nedá načítať.",
        none: "Zatiaľ tu nie je žiadna záloha. Nahrajte ju z tohto zariadenia.",
        incomplete:
          "Na obnovenie pracovného priestoru potrebujete úplnú zálohu. Vyberte inú alebo nahrajte súbor.",
        unverified: "Neoverené",
        checkOnOpen:
          "Tento súbor ešte nie je overený. Skôr než Novogent nahradí akékoľvek údaje, skontroluje ho vaším kľúčom na obnovenie.",
        places: {
          here: "Na serveri",
          folder: "V priečinku",
          s3: "V úložisku",
        },
        unread: {
          folder:
            "Priečinok, do ktorého sa zálohy kopírujú, sa nepodarilo prečítať, preto jeho zálohy v zozname chýbajú.",
          s3: "S úložiskom sa nepodarilo spojiť, preto jeho zálohy v zozname chýbajú.",
        },
        upload: "Nahrať súbor zálohy",
        uploading: "Nahráva sa {{name}}: {{percent}}",
        uploaded: "Z tohto zariadenia: {{name}}",
        uploadFailed: "Nahrávanie sa zastavilo. Skúste to znova.",
        uploadNoRoom:
          "Na disku servera nie je pre túto zálohu miesto. Uvoľnite ho a skúste to znova.",
        cancelUpload: "Zrušiť nahrávanie",
        key: "Kľúč na obnovenie",
        keyHint:
          "Kľúč, ktorý ste si uložili pri zapnutí zálohovania. Začína sa na AGE-SECRET-KEY-PQ-1.",
        warning:
          "Novogent zálohuje súčasné údaje, nahradí ich a všetkých odhlási. Po reštarte sa prihláste účtom zo zálohy.",
        run: "Obnoviť",
      },
    },
    moving: {
      title: "Presun na iný počítač",
      steps:
        "Vytvorte úplnú zálohu a starý server vypnite, aby Boty nebežali na dvoch miestach. Na novom počítači nainštalujte Novogent. V nastaveniach otvorte „Zálohy“ a nahrajte súbor alebo vyberte jeho priečinok či úložisko. Zálohu obnovte svojím kľúčom na obnovenie.",
    },
  },
  remoteAccess: {
    title: "Vzdialený prístup",
    intro:
      "Ako sa k tomuto Novogentu dostanú telefóny a iné počítače, doma, v kancelárii aj kdekoľvek inde.",
    now: "Teraz",
    alsoAt: "Dostupné aj na adresách: {{addresses}}",
    choose: "Zmeniť na",
    kinds: {
      local: "Iba tento počítač",
      lan: "Miestna sieť",
      cloudflare: "Cloudflare Tunnel",
      cloudflareToken: "Cloudflare Tunnel s tokenom",
      tailscale: "Tailscale",
      proxy: "Vlastná doména a reverse proxy",
    },
    hints: {
      local: "Otvára sa iba na tomto počítači, na adrese {{address}}.",
      lan: "Zariadenia v tej istej sieti otvárajú {{address}}. Prístupové kľúče a upozornenia vyžadujú HTTPS, preto sa tam prihlasujte heslom.",
      lanNone: "Tento počítač nemá adresu v miestnej sieti.",
      cloudflare:
        "Odporúčané pre prístup odkiaľkoľvek: stála adresa https na vašej doméne, bez otvoreného portu. Potrebujete účet Cloudflare, v ktorom je táto doména.",
      cloudflareToken: "Pre tunel, ktorý si vytvoríte v paneli Cloudflare: sem vložte jeho token.",
      tailscaleReady:
        "Kým je Tailscale zapnutý, vaše zariadenia v sieti tailnet otvárajú https://{{name}}.",
      tailscaleStopped: "Tailscale je na tomto počítači nainštalovaný, ale nie je pripojený.",
      tailscaleMissing: "Tailscale nie je na tomto počítači nainštalovaný.",
      proxy: "Caddy, nginx alebo iný reverse proxy, ktorý prevádzkujete pred týmto počítačom.",
    },
    hostname: "Adresa na vašej doméne",
    hostnameHint:
      "Napríklad novogent.example.com, bez https://. Doména musí byť vo vašom účte Cloudflare.",
    signedIn: "Tento počítač je prihlásený do Cloudflare.",
    signInFirst:
      "Cloudflare vás najprv požiada o prihlásenie: zobrazí sa tu odkaz, vyberiete doménu a schválite prístup.",
    tokenSteps:
      "V paneli Cloudflare otvorte Zero Trust, Networks, Tunnels a vytvorte tunel (Cloudflared). Pridajte public hostname so službou http://127.0.0.1:{{port}} a potom z inštalačného príkazu, ktorý sa tam zobrazí, skopírujte token: dlhý text za --token.",
    tokenStepsSocket:
      "V paneli Cloudflare otvorte Zero Trust, Networks, Tunnels a vytvorte tunel (Cloudflared). Pridajte public hostname so službou unix:{{socket}} a potom z inštalačného príkazu, ktorý sa tam zobrazí, skopírujte token: dlhý text za --token.",
    token: "Token tunela",
    tokenHint: "Ostáva na tomto počítači a prečíta ho iba Novogent.",
    proxyUrl: "Adresa, ktorú budú ľudia otvárať",
    proxyUrlHint: "Napríklad https://novogent.example.com",
    remoteProxy: "Proxy beží na inom počítači",
    remoteProxyHint: "Novogent potom počúva v celej sieti, nielen na tomto počítači.",
    proxyAddress: "IP adresa počítača s proxy",
    proxyAddressHint:
      "Napríklad 192.168.1.10. Novogent obmedzuje počet pokusov o prihlásenie pre každého návštevníka a kto ním je, zistí iba z tejto adresy.",
    leaving:
      "Adresa tejto stránky, {{address}}, prestane po zmene fungovať. Potom otvorte {{next}}. Na tomto počítači bude vždy fungovať http://localhost:{{port}}.",
    passkeys:
      "Prístupový kľúč funguje iba na adrese, na ktorej vznikol. Na novej adrese sa raz prihláste heslom a pridajte si tam nový.",
    apply: "Použiť",
    applying: "Nastavuje sa…",
    stop: "Zastaviť",
    stopped: "Zastavené. Nič sa nezmenilo.",
    steps: {
      download: "Sťahuje sa cloudflared",
      signIn: "Čaká sa na prihlásenie do Cloudflare",
      tunnel: "Nastavuje sa tunel",
      route: "Adresa sa smeruje na tunel",
      serve: "Zapína sa adresa v sieti tailnet",
    },
    starting: "Spúšťa sa",
    signInTitle: "Prihláste sa do Cloudflare",
    signInBody:
      "Otvorte prihlásenie, vyberte doménu a schváľte prístup. Táto stránka potom bude sama pokračovať. Odkaz funguje na každom zariadení.",
    signInOpen: "Otvoriť prihlásenie do Cloudflare",
    restarting: "Uložené. Novogent sa reštartuje s novou adresou…",
    back: "Vzdialený prístup je zmenený. Novogent nájdete na adrese {{address}}.",
    elsewhere: "Uložené. Táto adresa už prestáva fungovať, otvorte Novogent na novej.",
    openNew: "Otvoriť {{address}}",
    later: "Uložené. Prejaví sa pri ďalšom spustení Novogentu.",
    timeout: "Novogent ešte nenabehol. Chvíľu počkajte a načítajte túto stránku znova.",
    proxySettings: "Tieto nastavenia vložte do svojho proxy. Uložené sú aj v priečinku {{folder}}.",
    done: "Hotovo",
    tryAgain: "Skúsiť znova",
    replaceRecord: "Nasmerovať sem",
    notInstalled:
      "Tento Novogent beží bez inštalátora, napríklad v kontajneri, takže jeho adresa sa nastavuje tam, kde beží.",
    answersAt: "Dostupné na adresách: {{addresses}}",
    problems: {
      busy: "Práve prebieha iná zmena. Keď skončí, skúste to znova.",
      notInstalled:
        "Tento Novogent beží bez inštalátora, takže jeho adresa sa nastavuje tam, kde beží.",
      hostname: "Zadajte adresu, napríklad novogent.example.com, bez https://.",
      token: "Toto nevyzerá ako token tunela.",
      proxyUrl: "Zadajte úplnú adresu, napríklad https://novogent.example.com.",
      proxyAddress: "Zadajte IP adresu, napríklad 192.168.1.10.",
      noLanAddress: "Tento počítač nemá adresu v miestnej sieti.",
      download:
        "Nepodarilo sa stiahnuť cloudflared. Skontrolujte pripojenie tohto počítača na internet a skúste to znova.",
      signIn:
        "Prihlásenie do Cloudflare sa nedokončilo. Skúste to znova a na stránke, ktorá sa otvorí, schváľte prístup.",
      tunnel: "Cloudflare tunel nenastavil. O chvíľu to skúste znova.",
      recordExists: "{{host}} už smeruje inam. Nasmerovať túto adresu na tento tunel?",
      route:
        "Cloudflare adresu nevytvoril. Skontrolujte, či je doména v účte Cloudflare, do ktorého ste sa prihlásili.",
      tailscaleMissing:
        "Tailscale nie je na tomto počítači nainštalovaný. Nainštalujte ho z tailscale.com, pripojte ho a skúste to znova.",
      tailscaleStopped:
        "Tailscale je nainštalovaný, ale nie je pripojený. Pripojte ho a skúste to znova.",
      addressUsed: "Túto adresu používa iný pracovný priestor. Vyberte inú.",
      tailscaleServe:
        "Tailscale adresu nesprístupnil. Možno treba v správcovskej konzole Tailscale zapnúť pre tailnet HTTPS.",
      failed: "Nepodarilo sa zmeniť vzdialený prístup. Skúste to znova.",
    },
  },
  keepAwake: {
    title: "Neuspávať tento počítač",
    off: "Vypnuté",
    offHint: "Počítač sa uspáva podľa vlastných nastavení, aj keď Boty pracujú.",
    working: "Keď Boty pracujú",
    workingHint: "Počítač sa neuspí, kým na ňom pracuje aspoň jeden Bot.",
    always: "Vždy",
    alwaysHint: "Počítač sa neuspí, kým beží Novogent.",
    holding: "Počítač sa teraz neuspí.",
    resting: "Počítač sa teraz môže uspať.",
    lid: "Keď zavriete notebook, uspí sa aj tak.",
    notHere:
      "Novogent tu beží v kontajneri, takže nedokáže zabrániť uspaniu počítača. Režim spánku nastavte na počítači, na ktorom kontajner beží.",
    failed: "Nepodarilo sa to zmeniť. Skúste to znova.",
  },
  health: {
    title: "Stav systému",
    logs: "Logy",
    logsLine: "Čo si Hermes a tento server počas práce zapísali",
    hermesLogs: "Čo si Hermes zapísal na tomto počítači",
    issues: "Problémy v nastaveniach",
    issuesNone: "Hermes na tomto počítači nenašiel v nastaveniach Botov žiadny problém.",
    issuesCount_one: "{{count}} problém",
    issuesCount_few: "{{count}} problémy",
    issuesCount_many: "{{count}} problému",
    issuesCount_other: "{{count}} problémov",
    issuesFailed: "Problémy v nastaveniach sa nepodarilo načítať.",
    codex:
      "Pri modeloch OpenAI odpovedá za tohto Bota Codex namiesto Hermesu. Novogent to nepodporuje: Bot tam nemôže používať svoju pamäť ani nástroje Novogentu.",
    codexLeave: "Použiť Hermes",
    codexLeaveFor: "Použiť Hermes pre Bota {{name}}",
    codexLeft: "Od ďalšej odpovede bude za Bota {{name}} odpovedať Hermes",
    codexFailed: "Nepodarilo sa to zmeniť. Skúste to znova.",
    error: "Chyba",
    warning: "Varovanie",
    audit: "Kontrola zabezpečenia",
    auditRun: "Skontrolovať teraz",
    auditRunning: "Kontrolujú sa balíky, na ktorých Hermes beží…",
    auditNever: "Zatiaľ neskontrolované",
    auditClean_one: "V {{count}} balíku nie je žiadna známa zraniteľnosť",
    auditClean_few: "V {{count}} balíkoch nie je žiadna známa zraniteľnosť",
    auditClean_many: "V {{count}} balíka nie je žiadna známa zraniteľnosť",
    auditClean_other: "V {{count}} balíkoch nie je žiadna známa zraniteľnosť",
    auditFound_one: "{{count}} známa zraniteľnosť, skontrolované balíky: {{components}}",
    auditFound_few: "{{count}} známe zraniteľnosti, skontrolované balíky: {{components}}",
    auditFound_many: "{{count}} známej zraniteľnosti, skontrolované balíky: {{components}}",
    auditFound_other: "{{count}} známych zraniteľností, skontrolované balíky: {{components}}",
    auditAt: "Skontrolované: {{day}}, {{time}}",
    auditFailed: "Kontrola sa nedokončila. Odpoveď Hermesu:",
    auditStartFailed: "Nepodarilo sa spustiť kontrolu. Skúste to znova.",
    auditPrivacy:
      "Hermes na tomto počítači kontroluje balíky, ktoré používa on sám, jeho doplnky a pripojenia predvoleného Bota. Do verejnej databázy zraniteľností OSV.dev posiela iba názvy a verzie balíkov.",
    fixedIn: "Opravené vo verzii: {{versions}}",
    noFix: "Opravená verzia zatiaľ neexistuje",
    severity: {
      critical: "Kritická",
      high: "Vysoká",
      moderate: "Stredná",
      low: "Nízka",
      unknown: "Bez hodnotenia",
    },
  },
  logs: {
    title: "Logy",
    intro:
      "Najnovšie riadky, posledný je na konci. Môže v nich byť aj to, čo Bot čítal alebo písal, preto ich vidíte iba vy.",
    source: "Log",
    bot: "Bot",
    level: "Úroveň",
    search: "Hľadať",
    searchHint: "Zobrazia sa iba riadky, ktoré obsahujú tieto slová.",
    refresh: "Načítať znova",
    sources: {
      errors: "Chyby",
      agent: "Práca Botov",
      gateway: "Služba gateway",
      mcp: "Pripojenia",
      update: "Aktualizácie Hermesu",
      server: "Server Novogentu",
    },
    levels: {
      all: "Všetko",
      info: "Informácie",
      warning: "Varovania",
      error: "Chyby",
    },
    lines: "Riadky logu",
    empty: "Nenašli sa žiadne riadky.",
    noServerLog:
      "Tento server tu nie je nainštalovaný ako služba, takže jeho log je tam, kde bol Novogent spustený.",
    failed: "Log sa nepodarilo načítať.",
  },
  server: {
    title: "Server",
    intro: "Ako beží Hermes na tomto počítači.",
    status: "Stav",
    healthy: "Všetko funguje",
    degraded: "Vyžaduje pozornosť",
    hermes: "Hermes",
    plugin: "Doplnok Novogent",
    pluginOff: "Nie je zapnutý",
    pluginStopped:
      "Kým doplnok nezapnete, funkcie pracovného priestoru ostanú skryté. V čete požiadajte Bota {{name}}, aby v Hermese zapol doplnok novogent.",
    background: "Komunikácia a rutiny",
    running: "Beží",
    stopped: "Zastavené",
    backgroundStopped:
      "Rutiny a komunikačné aplikácie čakajú, kým sa služba znova nespustí. V čete o to požiadajte Bota {{name}}.",
    storage: "Úložisko",
    storageOk: "V poriadku",
    storageDegraded: "Vyžaduje pozornosť",
    unknown: "Neznáme",
    apps: "Komunikačné aplikácie",
    appsCount: "Pripojené: {{connected}} z {{configured}}",
    memory: "Operačná pamäť",
    disk: "Disk",
    free: "Voľné: {{free}} z {{total}}",
    memoryElevated: "Operačnej pamäte je málo. Boty sa môžu spomaliť.",
    memoryCritical: "Operačná pamäť je takmer plná. Kým sa časť neuvoľní, Hermes sa môže zastaviť.",
    diskElevated: "Na disku ubúda miesto.",
    diskCritical: "Disk je takmer plný. Kým neuvoľníte miesto, nová práca sa nemusí uložiť.",
    data: "Kde má Hermes údaje",
    dataLine: "Hermes tu uchováva čety, pamäť, rutiny a nástenku úloh z tohto počítača.",
    update: "Aktualizácie Hermesu",
    checking: "Kontroluje sa…",
    upToDate: "Aktuálne",
    updateAvailable: "K dispozícii je novší Hermes",
    behind_one: "Zaostáva o {{count}} zmenu",
    behind_few: "Zaostáva o {{count}} zmeny",
    behind_many: "Zaostáva o {{count}} zmeny",
    behind_other: "Zaostáva o {{count}} zmien",
    updateUnknown: "Aktualizácie sa teraz nedajú skontrolovať.",
  },
  workspaces: {
    title: "Iné pracovné priestory na tomto serveri",
    refresh: "Znova načítať pracovné priestory",
    loadFailed: "Nepodarilo sa načítať zoznam pracovných priestorov. Skúste ho načítať znova.",
    empty: "Toto je jediný pracovný priestor na tomto serveri.",
    name: "Názov nového pracovného priestoru",
    hint: "Každý pracovný priestor má vlastné účty, Boty a súbory.",
    invalid: "Zadajte názov dlhý 1 až 80 znakov.",
    create: "Vytvoriť pracovný priestor",
    making:
      "Môže to trvať asi minútu, potom sa priestor otvorí sám. Ak túto stránku opustíš, príprava pokračuje a pracovný priestor môžeš otvoriť v Nastaveniach.",
    steps: {
      hermes: "Vlastné miesto v Hermese",
      plugin: "Spojenie medzi Hermesom a Novogentom",
      start: "Databáza a prvé spustenie",
    },
    createFailed:
      "Nepodarilo sa overiť, či nový pracovný priestor vznikol. Skôr než to skúsite znova, pozrite sa do zoznamu.",
    open: "Otvoriť",
    openNamed: "Otvoriť {{name}}",
    openFailed: "Pracovný priestor sa nepodarilo otvoriť. Skúste to znova.",
    unavailable: "Nedostupné. Načítajte zoznam znova a uvidíte, či sa to zmenilo.",
  },
  machines: {
    title: "Počítače s Hermesom",
    primary: "Tento server",
    unnamed: "Počítač {{id}}",
    add: "Spárovať ďalší počítač",
    empty: "Zatiaľ žiadne spárované počítače.",
    refresh: "Znova načítať počítače",
    loadFailed: "Nepodarilo sa načítať počítače prepojené s týmto pracovným priestorom.",
    state: {
      online: "Online",
      pending: "Čaká na kontrolu",
      offline: "Offline",
      paused: "Pozastavené",
      unpaired: "Treba spárovať",
    },
    pending:
      "Práca počká, kým Novogent skontroluje pravidlá pracovného priestoru, rozpočty, doplnky a prístup k súborom.",
    paused: "Pripojte tento počítač znova, aby sa dostal k pracovnému priestoru.",
    unpaired: "Ak chcete tento počítač znova pripojiť, vytvorte nový párovací kód.",
    address: "Adresa počítača",
    version: "Verzia Hermesu",
    identity: "ID inštalácie Hermesu",
    seen: "Naposledy pripojené",
    never: "Nikdy",
    capabilities: "Hlásené funkcie",
    pluginFailed: "Doplnok Novogent sa nepodarilo skontrolovať.",
    noModules: "Žiadne moduly",
    roster: "Zoznam Botov",
    busyInput: "Správy, keď Bot pracuje",
    none: "Žiadne",
    name: "Názov počítača",
    invalid:
      "Zadajte 1 až 64 znakov. Povolené sú písmená, čísla, medzery, bodky, podčiarkovníky, spojovníky a zátvorky.",
    create: "Získať párovací kód",
    pairHelp:
      "Na druhom počítači otvorte inštalátor sprievodnej aplikácie. Zadajte v ňom HTTPS adresu pracovného priestoru a tento jednorazový kód.",
    expires: "Kód platí do {{time}} a po zavretí tohto okna sa už nezobrazí.",
    expired: "Kód vypršal. Zavrite toto okno a vyžiadajte si nový.",
    pairFailed:
      "Nepodarilo sa získať kód. Skôr než to skúsite znova, pozrite sa do zoznamu počítačov.",
    rename: "Premenovať",
    save: "Uložiť názov",
    test: "Vyskúšať pripojenie",
    testing: "Skúša sa pripojenie…",
    testOk: "Počítač odpovedal.",
    testFailed:
      "Počítač neodpovedá. Skontrolujte, či na ňom beží sprievodná aplikácia, a skúste to znova.",
    disconnect: "Pozastaviť pripojenie",
    reconnect: "Znova pripojiť",
    rotate: "Vymeniť párovací kľúč",
    recoveryId: "ID počítača na obnovenie zo zálohy",
    rotateWarning:
      "Vytvorením kódu doterajší kľúč hneď prestane platiť. Počítač sa znova pripojí až po novom spárovaní.",
    revoke: "Odobrať prístup",
    revokeWarning:
      "Počítač natrvalo stratí prístup k tomuto pracovnému priestoru. Nedá sa to vrátiť späť. Údaje na druhom počítači tam ostanú.",
    saving: "Ukladajú sa zmeny…",
    failed:
      "Zmenu sa nepodarilo overiť. Skôr než to skúsite znova, načítajte znova zoznam počítačov.",
  },
  maintenanceRisk:
    "Údržba môže prerušiť aj prácu na ďalších počítačoch: {{names}}. Pripojte tie, ktoré sú offline, a ak niektoré používajú spoločný Hermes, aktualizáciu či opravu na nich zosúlaďte.",
  unknownMachine: "neznámy počítač",
  updates: {
    title: "Aktualizácie Novogentu",
    notSetUp:
      "V tejto verzii nie sú nastavené automatické aktualizácie, takže Novogent nové verzie sám nevyhľadáva.",
    neverChecked: "Zatiaľ neskontrolované",
    checked: "Aktuálna verzia. Posledná kontrola: {{time}}",
    checkedWaiting: "Posledná kontrola: {{time}}",
    check: "Skontrolovať",
    checking: "Kontroluje sa…",
    checkFailed: "Nepodarilo sa skontrolovať aktualizácie. Skúste to znova.",
    loadFailed: "Nepodarilo sa načítať aktualizácie Novogentu.",
    problem: {
      unreachable:
        "Pri poslednej kontrole neprišla odpoveď. Novogent to asi do hodiny skúsi znova.",
      refused:
        "Posledná kontrola našla niečo, čo tvorcovia Novogentu nepodpísali. Nepoužilo sa to a ďalej beží táto verzia.",
      tooNew:
        "Vyšla nová verzia, ktorú táto nevie prečítať. Spustite na serveri príkaz novogent update alebo si nainštalujte najnovšiu aplikáciu pre počítač.",
      older:
        "Posledná kontrola našla verziu staršiu ako tá, ktorú Novogent už videl. Nepoužila sa.",
    },
    quiet: {
      unreached:
        "Novogent sa už dva týždne nevie spojiť s adresou, z ktorej berie aktualizácie, takže mu môžu chýbať bezpečnostné aktualizácie. Skontrolujte pripojenie servera na internet.",
      old: "Novogent už niekoľko mesiacov nenašiel nič nové. Ak viete o novšej verzii, tento server sa k nej možno nevie dostať.",
    },
    waitingTitle: "Novogent {{version}}",
    urgency: {
      urgent: "Naliehavá bezpečnostná aktualizácia",
      security: "Bezpečnostná aktualizácia",
      ordinary: "Nová verzia",
    },
    when: "Nainštaluje sa sama, keď vaše Boty dokončia rozrobenú prácu. Najskôr: {{from}}. Najneskôr: {{latest}}.",
    postponed:
      "Aktualizácia je odložená, neskôr sa nainštaluje sama. Najskôr: {{from}}. Najneskôr: {{latest}}.",
    hold: {
      ordinary: "Nainštaluje sa, keď sa rozhodnete.",
      hermes:
        "Potrebuje Hermes {{hermes}} alebo novší. Najprv nižšie aktualizujte Hermes. Aktualizácia Hermesu sa nedá vrátiť späť, preto ju Novogent sám nerobí.",
      shared:
        "Ten istý Hermes používa na tomto počítači aj iný Novogent, preto sa aktualizácia nenainštaluje sama. Vyberte si vhodný čas a nainštalujte ju tu.",
      off: "Automatická inštalácia je vypnutá, preto čaká na vás.",
      takenBack: "Niekto sa vrátil k predchádzajúcej verzii, preto sa táto nenainštaluje sama.",
      failed: "Niekoľkokrát sa ju nepodarilo nainštalovať, preto to už Novogent sám skúšať nebude.",
    },
    way: {
      container:
        "Tento Novogent beží z obrazu Dockera. Nové verzie dostanete, keď obraz aktualizujete tam, kde ho prevádzkujete.",
      noService:
        "Tento server nebeží ako služba na pozadí, preto sa nedokáže sám reštartovať. Nové verzie nainštalujete na serveri príkazom novogent update.",
      development: "Toto je vývojová kópia. Nové verzie dostáva spolu s kódom.",
      workspace:
        "O aktualizácie všetkých pracovných priestorov na tomto serveri sa stará prvý z nich. Nájdete ich v jeho nastaveniach.",
    },
    notes: "Čo sa zmení",
    install: "Nainštalovať teraz",
    postpone: "Odložiť o deň",
    installHint:
      "Novogent bude počas inštalácie minútu či dve nedostupný. Vaše Boty pracujú ďalej.",
    failedAction: "Nepodarilo sa to. Stránka teraz ukazuje aktuálny stav.",
    running: {
      starting: "Inštaluje sa Novogent {{version}}. Pripravuje sa…",
      downloading: "Inštaluje sa Novogent {{version}}. Sťahuje sa…",
      checking: "Inštaluje sa Novogent {{version}}. Kontroluje sa stiahnutý súbor…",
      installing: "Inštaluje sa Novogent {{version}}. Minútu či dve bude nedostupný…",
    },
    lastDone: "Novogent {{version}} je nainštalovaný. Dokončené: {{time}}",
    lastFailed: "Novogent {{version}} sa nepodarilo nainštalovať ({{time}}). {{why}}",
    why: {
      busy: "Práve prebiehalo zálohovanie alebo iná zmena. Novogent to skúsi znova.",
      download: "Sťahovanie sa nedokončilo.",
      refused: "Stiahnutý súbor nebol podpísanou verziou, preto sa nepoužil.",
      hermes: "Hermes je starší, než táto verzia potrebuje.",
      update: "Ďalej beží predchádzajúca verzia.",
      interrupted: "Inštalácia sa prerušila a ďalej beží predchádzajúca verzia.",
    },
    automatic: "Inštalovať bezpečnostné aktualizácie automaticky",
    automaticHint:
      "Pred každou aj po nej dostanete správu. Ostatné aktualizácie počkajú, kým ich nenainštalujete.",
    automaticFailed: "Nepodarilo sa to zmeniť. Skúste to znova.",
    tell: {
      willTitle: "Novogent {{version}} opravuje bezpečnostný problém",
      willBody:
        "Aktualizácia sa nainštaluje sama, keď vaše Boty dokončia rozrobenú prácu. Najskôr: {{from}}. Najneskôr: {{latest}}. Odložiť ju môžete v časti Nastavenia > Server.\n\n{{notes}}",
      newTitle: "Vyšiel Novogent {{version}}",
      newBody:
        "Keď sa vám to bude hodiť, nainštalujte ho v časti Nastavenia > Server.\n\n{{notes}}",
      needsTitle: "Novogent {{version}} opravuje bezpečnostný problém a čaká na vás",
      needs: {
        hermes:
          "Potrebuje Hermes {{hermes}} alebo novší. Aktualizácia Hermesu sa nedá vrátiť späť, preto v časti Nastavenia > Server najprv aktualizujte Hermes a potom tam nainštalujte Novogent.",
        shared:
          "Ten istý Hermes používa na tomto počítači aj iný Novogent, preto sa aktualizácia nenainštaluje sama. Vyberte si vhodný čas a nainštalujte ju v časti Nastavenia > Server.",
        off: "Automatická inštalácia je vypnutá. Aktualizáciu nainštalujte v časti Nastavenia > Server.",
        container:
          "Tento Novogent beží z obrazu Dockera. Aktualizujte obraz tam, kde ho prevádzkujete.",
        noService: "Nainštalujete ho na serveri príkazom novogent update.",
      },
      doneTitle: "Novogent {{version}} je nainštalovaný",
      doneBody: "Nahradil verziu {{from}}. Všetko znova beží.",
      failedTitle: "Novogent {{version}} sa nepodarilo nainštalovať",
      failedBody:
        "Ďalej beží verzia {{from}} a Novogent to už sám skúšať nebude. Čo sa stalo, zistíte v časti Nastavenia > Server.",
      failedAgain:
        "Ďalej beží verzia {{from}}. Novogent to skúsi znova sám. Čo sa stalo, zistíte v časti Nastavenia > Server.",
      quietTitle: "Novogentu možno chýbajú aktualizácie",
      quietBody:
        "Tento server už dlho nedostal nové oznámenie o aktualizáciách. Dôvod nájdete v časti Nastavenia > Server.",
    },
  },
  hermesUpdate: {
    start: "Aktualizovať",
    startUntested: "Aj tak aktualizovať",
    untested: "Vyšiel Hermes {{version}}, s týmto Novogentom zatiaľ nevyskúšaný",
    untestedAny: "Vyšiel novší Hermes, s týmto Novogentom zatiaľ nevyskúšaný",
    untestedHint:
      "Vyskúšanú verziu prinesie aktualizácia Novogentu. Ak Hermes aktualizujete teraz, niektoré časti Novogentu môžu prestať fungovať a Novogent nevie vrátiť Hermes na staršiu verziu.",
    ahead: "Hermes {{version}} je novší než verzie, s ktorými bol tento Novogent vyskúšaný",
    aheadFine:
      "Všetko, čo Novogent z Hermesu používa, v ňom stále je. Ak sa však zmenilo správanie Hermesu, tu to neuvidíte.",
    aheadUnknown: "Novogent nedokázal skontrolovať, či v Hermese stále je všetko, čo používa.",
    aheadAffected:
      "Kým neaktualizujete Novogent, tieto časti nemusia fungovať: {{parts}}. Hermes už neponúka niečo, čo používajú.",
    part: {
      connection: "spojenie s Hermesom",
      plugin: "doplnok Novogentu v Hermese",
      chat: "čet",
      bots: "Boty",
      groups: "skupiny",
      models: "modely a účty",
      connections: "pripojenia",
      passwords: "heslá a kľúče",
      abilities: "schopnosti",
      tasks: "úlohy",
      routines: "rutiny",
      memory: "pamäť",
      files: "súbory",
      messaging: "komunikačné aplikácie",
      computer: "počítač Botov",
      voice: "hlas",
      apps: "aplikácie",
      settings: "nastavenia servera",
    },
    starting: "Spúšťa sa aktualizácia…",
    waiting: "Čaká sa, kým dokončia prácu: {{names}}. Dovtedy Hermes nič nezmení.",
    waitingAnyone: "Čaká sa na dokončenie rozbehnutej práce. Dovtedy Hermes nič nezmení.",
    waitLeft_one:
      "Ak bude práca trvať dlhšie ako {{count}} minútu, aktualizácia sa zastaví a nič nezmení.",
    waitLeft_few:
      "Ak bude práca trvať dlhšie ako {{count}} minúty, aktualizácia sa zastaví a nič nezmení.",
    waitLeft_many:
      "Ak bude práca trvať dlhšie ako {{count}} minúty, aktualizácia sa zastaví a nič nezmení.",
    waitLeft_other:
      "Ak bude práca trvať dlhšie ako {{count}} minút, aktualizácia sa zastaví a nič nezmení.",
    stopWork: "Zastaviť prácu a aktualizovať teraz",
    cancel: "Zrušiť aktualizáciu",
    cancelling: "Ruší sa aktualizácia…",
    updating: "Aktualizuje sa Hermes…",
    fitting: "Hermes je aktualizovaný. Novogent sa naň pripravuje…",
    steps: "Kroky Hermesu",
    passed: "Táto možnosť už nie je k dispozícii.",
    restarting: "Nový Hermes je nainštalovaný. Novogent sa reštartuje, aby ho začal používať…",
    restartingVersion:
      "Hermes {{version}} je nainštalovaný. Novogent sa reštartuje, aby ho začal používať…",
    done: "Nový Hermes je pripravený a vaše Boty sú znova dostupné.",
    doneVersion: "Hermes {{version}} je pripravený a vaše Boty sú znova dostupné.",
    note: "Hermes vám nechal na dokončenie jednu vec:",
    notReached:
      "Hermes je aktualizovaný, ale Novogent sa s ním zatiaľ nevie spojiť. Pomôže oprava pripojenia.",
    failed: "Aktualizácia sa nedokončila. Ak niektorý Bot neodpovedá, opravte pripojenie.",
    refused: "Hermes aktualizáciu nespustil.",
    lost: "Novogent stratil o aktualizácii prehľad. O chvíľu to znova skontrolujte, a ak niektorý Bot neodpovedá, opravte pripojenie.",
    cancelled: "Aktualizácia je zrušená. Nič sa nezmenilo.",
    notInstalled:
      "Tento server nebeží z inštalácie, ktorú by Novogent vedel aktualizovať, preto Hermes aktualizujte tam, kde je nainštalovaný.",
    elsewhere:
      "Tento Hermes sa neaktualizuje odtiaľto, ale spolu s tým, v čom beží, napríklad s obrazom kontajnera.",
    hermesSays: "Odpoveď Hermesu",
  },
  whatsNew: {
    title: "Čo je nové",
    heading: "Novinky v Novogente {{version}}",
    intro: "Novogent sa aktualizoval. Toto pribudlo.",
    row: "Čo je nové",
    rowHint: "Čo priniesla táto verzia Novogentu",
    done: "Rozumiem",
    open: "Otvoriť",
    notes: {
      makingBot: {
        title: "Sledujte, ako sa nový Bot pripravuje",
        body: "Kým Hermes nastavuje nového Bota, jeho stránka ukazuje každý dokončený krok. Môžete z nej aj odísť, Bot sa vytvorí tak či tak.",
      },
      languageLook: {
        title: "Váš jazyk a vzhľad hneď od začiatku",
        body: "Kto príde prvýkrát, najprv si vyberie jazyk a vzhľad na svojom zariadení. Predvolený je jazyk zariadenia, a ak ho Novogent nemá, angličtina.",
      },
      securityUpdates: {
        title: "Bezpečnostné aktualizácie sa inštalujú samy",
        body: "Novogent si už bezpečnostné aktualizácie inštaluje sám a dá o nich vedieť vlastníkovi. Kde to nejde, napríklad v Dockeri, vlastník uvidí oznámenie s postupom. Automatickú inštaláciu môže vypnúť v časti Nastavenia > Server.",
      },
      botsCall: {
        title: "Boty vám môžu zavolať",
        body: "Bot vám môže v Novogente zavolať, keď ho o to požiadate alebo keď ide o niečo dôležité. Vy rozhodujete, ktoré Boty môžu volať a kedy.",
      },
      setupInChat: {
        title: "Nastavenie v čete s Botom",
        body: "Hlavný Bot prevedie vlastníka nastavením priamo v čete a po jeho súhlase urobí väčšinu sám.",
      },
      designedCards: {
        title: "Krajšie karty od vašich Botov",
        body: "Čo Bot nakreslí v odpovedi, je teraz na karte s voľnými okrajmi, vlastným písmom a ikonami. Boty vychádzajú z pätnástich hotových návrhov a dozvedia sa, keď sa text zle čítal alebo sa na kartu nezmestil.",
      },
      cardsEverywhere: {
        title: "Nakreslené karty nečakajú na nič zvonka",
        body: "Karta, ktorú Bot nakreslí, už nečaká na písma ani štýly z iných stránok a zobrazí sa, aj keď Novogent otvoríte na adrese bez https.",
      },
      repliesStay: {
        title: "Odpovede ostávajú na mieste",
        body: "Odpoveď ani stránka, ktorú ste z nej otvorili na celú obrazovku, sa už nezavrie ani na chvíľu nezmizne, keď hneď po nej začne ďalšia odpoveď Bota.",
      },
      onAMac: {
        title: "Vyskúšané na Macu",
        body: "Novogent už beží aj na Macu s čipom Apple: aplikácia pre počítač, server na pozadí, jeho aktualizácie aj Cloudflare Tunnel.",
      },
      pullToRefresh: {
        title: "Potiahnutím načítate stránku znova",
        body: "V aplikácii pridanej na plochu telefónu potiahnite stránku zhora nadol a načíta sa znova, v najnovšej verzii.",
      },
      pagesAfterUpdate: {
        title: "Stránky sa po aktualizácii otvoria",
        body: "Stránka, ktorá ostala otvorená spred aktualizácie, sama načíta novú verziu a neskončí chybou.",
      },
      memoryCap: {
        title: "Pamäť funguje s viacerými modelmi",
        body: "Pamäť si teraz od každého modelu pýta odpoveď tak, ako to daný model očakáva. Poznatky z konverzácií tak dokážu získať aj modely ako DeepSeek.",
      },
      notePlaces: {
        title: "Upozornenia otvoria správne miesto",
        body: "Upozornenie na odpoveď Bota otvorí čet priamo pri nej, aj v aplikácii pridanej na plochu telefónu. Žiadosť o prevzatie počítača otvorí práve tú žiadosť.",
      },
      memoryFormat: {
        title: "Pamäť sa učí s viacerými modelmi",
        body: "Model pre pamäť, ktorý odmieta požadovaný formát odpovede, teraz odpovie aj bez neho. Pamäť si tak uchová, čo sa z konverzácií naučila.",
      },
      liveChat: {
        title: "Odpovede, ktoré môžete sledovať",
        body: "Odpoveď vidíte už počas toho, ako ju Bot píše, aj na telefóne. Upravená správa sa zobrazí hneď a texty z krokov Bota sa dajú skopírovať.",
      },
      pauseAll: {
        title: "Pozastaviť všetky",
        body: "Jeden prepínač pozastaví všetky Boty. Rutiny a nové odpovede počkajú, kým ich niekto znova nespustí, a rozbehnutá práca sa dokončí.",
      },
      forYou: {
        title: "„Pre vás“ ako zoznam",
        body: "Čo na vás čaká, je v jednom zozname, najnovšie hore. Každá vec sa otvorí vedľa neho, tam na ňu odpoviete a odpoveď môžete aj odvolať.",
      },
      views: {
        title: "Zobrazenia pre údaje Bota",
        body: "Boty môžu výsledky v odpovediach ukázať v uloženom zobrazení. Všetky zobrazenia pracovného priestoru nájdete na stránke „Zobrazenia“, kde ich môžete aj odstrániť.",
      },
      calls: {
        title: "Hovory, ktoré vás počúvajú naživo",
        body: "Bot vás v hovore počúva, už kým hovoríte, odpovedá vo vašom jazyku a začne rozprávať, ešte kým sa zvyšok zvuku pripravuje.",
      },
      planBudget: {
        title: "Koľko ostáva z plánu",
        body: "Pri Botovi, ktorý ide na plán, ukazuje stránka „Rozpočet“, koľko z plánu ešte ostáva.",
      },
      restoreBackup: {
        title: "Obnovenie zálohy v aplikácii",
        body: "Vy alebo Bot môžete pracovný priestor obnoviť zo zálohy na stránke „Zálohy“.",
      },
      usageHistory: {
        title: "História využitia",
        body: "Koľko stáli Boty a koľko tokenov minuli podľa služby, modelu a Bota za 7, 30 alebo 90 dní.",
      },
      pageLinks: {
        title: "Odkazy na správnu stránku",
        body: "Keď vás Bot nasmeruje na nejaké nastavenie, odkaz otvorí danú stránku v aplikácii. Ak stojí samostatne, zobrazí sa ako karta.",
      },
      reviews: {
        title: "Posúďte možnosti od Bota jednu po druhej",
        body: "Každú možnosť, ktorú vám Bot dá posúdiť, schváľte, zmeňte s poznámkou alebo preskočte. Potom ich odošlite naraz.",
      },
      tasksLine: {
        title: "Otvorené úlohy Bota nad četom",
        body: "Riadok nad poľom na správu ukazuje, čo má Bot ešte urobiť. Každú úlohu z neho aj otvoríte.",
      },
      learning: {
        title: "Vyberte, ako sa Bot učí",
        body: "Na stránke pamäti Bota môžete samostatné učenie zapnúť či vypnúť, alebo nastaviť, aby sa Bot pred uložením najprv opýtal.",
      },
      filePanel: {
        title: "Súbory sa otvárajú vedľa četu",
        body: "Súbor, ktorý vám Bot odovzdá, sa otvorí v bočnom paneli, takže pri čítaní neodídete z konverzácie.",
      },
    },
  },
  about: {
    title: "Informácie",
    versionRow: "Verzia",
    hermes: "Hermes",
    connection: "Pripojenie",
    connected: "Pripojené",
    notConnected: "Nepripojené",
    chats: "Kde sú vaše čety",
    chatsLine: "V Hermese na tomto serveri.",
    license: "Licencia",
    licenseLine:
      "PolyForm Noncommercial 1.0.0. Na komerčné používanie potrebujete komerčnú licenciu od Novogentu.",
    diagnostics: "Stiahnuť diagnostický súbor",
    diagnosticsPreparing: "Pripravuje sa…",
    diagnosticsFooter:
      "Verzie a nastavenia pre podporu. Pri kľúčoch je uvedené iba to, či sú nastavené. Správy, pamäť ani súbory v ňom nie sú. Nič sa nikam neposiela.",
    diagnosticsFailed: "Diagnostický súbor sa nepodarilo pripraviť. Skúste to znova.",
  },
};
