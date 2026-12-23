import type { Translated } from "../../translation";

export const settings: Translated = {
  title: "Ustawienia",
  loadError: "Teraz nie można połączyć się z serwerem. Sprawdź, czy działa, i spróbuj ponownie.",
  hermesOffline: "Brak połączenia z Hermesem. Sprawdź, czy działa, i spróbuj ponownie.",
  repair: {
    intro:
      "Naprawa odnajdzie Hermesa, zaktualizuje jego usługę gateway i sprawdzi połączenie. Dane obszaru roboczego się nie zmienią.",
    start: "Napraw połączenie",
    running: "Naprawianie…",
    reason: "Co zgłasza Hermes",
    done: "Naprawiono. Novogent znów ma połączenie z Hermesem.",
    restarting: "Naprawiono. Novogent uruchamia się ponownie, żeby zastosować zmiany…",
    notDone:
      "Novogent nadal nie może połączyć się z Hermesem. Przyczynę widać w ostatnich krokach powyżej.",
    failed: "Naprawa zatrzymała się przed końcem. Spróbuj ponownie.",
    notInstalled: "Ten serwer nie działa z instalacji, którą Novogent może naprawić.",
  },
  readOnly: "Może to zmienić tylko osoba, która zainstalowała Novogent.",
  mainBot: {
    fallback: "Główny Bot",
  },
  sections: {
    label: "Sekcje ustawień",
    setup: "Konfiguracja",
    account: "Konto",
    company: "Obszar roboczy",
    models: "Modele",
    notifications: "Powiadomienia",
    security: "Bezpieczeństwo",
    remoteAccess: "Dostęp zdalny",
    backups: "Kopie zapasowe",
    memory: "Pamięć",
    server: "Serwer",
    about: "Informacje",
  },
  frame: {
    person: "{{name}}, {{title}}",
    line: "{{company}} · {{person}}",
  },
  index: {
    titleEmail: "{{title}} · {{email}}",
    companyAndBots: "Obszar roboczy i Boty",
    access: "Dostęp i bezpieczeństwo",
    services_one: "{{count}} usługa",
    services_few: "{{count}} usługi",
    services_many: "{{count}} usług",
    services_other: "{{count}} usługi",
    quiet: "Cisza {{start}}–{{end}}",
    devices_one: "{{count}} urządzenie",
    devices_few: "{{count}} urządzenia",
    devices_many: "{{count}} urządzeń",
    devices_other: "{{count}} urządzenia",
    version: "Wersja {{version}}",
    serverHealthy: "Działa prawidłowo",
    serverDegraded: "Wymaga uwagi",
    serverUnreachable: "Brak połączenia z Hermesem",
  },
  account: {
    title: "Konto",
    intro: "Osoby w tym obszarze roboczym widzą twoje imię i zdjęcie.",
  },
  company: {
    title: "Obszar roboczy",
    intro: "Wszyscy w tym obszarze roboczym widzą tę samą nazwę, kolor i logo.",
    name: "Nazwa",
    nameHint: "Widać ją obok ikony obszaru roboczego, w menu i na stronie „Obszar roboczy”.",
    nameFailed: "Nie udało się zapisać nazwy. Spróbuj ponownie.",
    saveName: "Zapisz nazwę",
    timeZone: "Strefa czasowa",
    timeZoneNote:
      "Według niej działają nowe rutyny i raporty tygodniowe. Dotychczasowe rutyny zachowują swoją strefę.",
    timeZoneFailed: "Nie udało się zapisać strefy czasowej. Spróbuj ponownie.",
    contents: "W tym obszarze roboczym",
    teams: "Zespoły",
    budget: "Budżet",
    monthlyLimit: "Limit miesięczny",
    noLimit: "Brak",
    spent: "Wydano w tym miesiącu",
    spentShare: "{{spent}} · {{share}}%",
  },
  rows: {
    models: "Modele",
    modelsNone: "Jeszcze brak",
    bots: "Boty",
    people: "Osoby",
    transfer: "Przenoszenie i przekazywanie",
    server: "Serwer",
    remoteAccess: "Dostęp zdalny",
    backups: "Kopie zapasowe",
    backupsOn: "Włączone",
    backupsOff: "Wyłączone",
    security: "Logowanie i bezpieczeństwo",
    changes: "Historia zmian",
    about: "Informacje",
  },
  chat: {
    title: "Czat",
    steps: "Pokazuj kroki, gdy Bot pracuje",
    stepsNote:
      "Gdy ta opcja jest wyłączona, widać tylko ostatni krok. Dotknij go, żeby zobaczyć wszystkie.",
    lookout: "Pokazuj uwagi na marginesie, gdy Bot pracuje",
    lookoutNote:
      "Gdy Bot skończy dłuższą pracę dla ciebie, szybki przegląd czatu może wskazać jedną rzecz, którą szkoda byłoby przeoczyć. Korzysta z modelu tego Bota.",
  },
  appearance: {
    title: "Wygląd",
    theme: "Motyw",
    system: "Systemowy",
    light: "Jasny",
    dark: "Ciemny",
    sample: "A",
    textSize: "Rozmiar tekstu",
    small: "Mały tekst",
    default: "Domyślny rozmiar tekstu",
    large: "Duży tekst",
    larger: "Większy tekst",
    largest: "Największy tekst",
    note: "To ustawienie należy do konta, więc Novogent wygląda tak samo na każdym urządzeniu, na którym się zalogujesz.",
    companyColour: "Kolor obszaru roboczego",
    companyColourNote:
      "W tym kolorze wszyscy widzą ikonę u góry menu. Wybierz taki, który ułatwi ci odróżnianie obszarów roboczych.",
    companyColourFailed: "Nie udało się zmienić koloru. Spróbuj ponownie.",
    companyLogo: "Logo obszaru roboczego",
    companyLogoNote:
      "Wszyscy widzą to logo po lewej stronie szerokiego ekranu, na karcie przeglądarki i na liście obszarów roboczych w aplikacji na komputer.",
    companyLogoFailed: "Nie udało się zmienić logo. Spróbuj ponownie.",
  },
  picture: {
    choose: "Wybierz obraz",
    change: "Zmień",
    remove: "Usuń",
    unreadable:
      "Novogent nie może odczytać tego pliku jako obrazu. Wybierz plik PNG, JPEG, WebP lub SVG.",
  },
  profile: {
    title: "Profil",
    picture: "Twoje zdjęcie",
    pictureNote: "Wszyscy w tym obszarze roboczym widzą je obok twojego imienia.",
    pictureFailed: "Nie udało się zmienić zdjęcia. Spróbuj ponownie.",
    name: "Imię",
    nameHint: "Pod tym imieniem widzą cię osoby w tym obszarze roboczym.",
    nameEmpty: "Wpisz imię.",
    nameFailed: "Nie udało się zmienić imienia. Spróbuj ponownie.",
    save: "Zapisz",
    email: "E-mail",
  },
  language: {
    title: "Język",
    beta: "{{name}} (beta)",
  },
  timeZone: {
    title: "Strefa czasowa",
    note: "W tej strefie widzisz i ustawiasz godziny.",
    device: "Automatycznie ({{zone}})",
    server: "Czas serwera",
    company: "Czas obszaru roboczego",
  },
  signOut: "Wyloguj się",
  signingOut: "Wylogowywanie…",
  signOutFailed: "Nie udało się wylogować. Sprawdź połączenie i spróbuj ponownie.",
  backups: {
    title: "Kopie zapasowe",
    intro:
      "Novogent według twojego harmonogramu tworzy kopię zapasową rekordów, kont, folderu roboczego i pamięci obszaru roboczego. Obejmuje ona też Boty, rozmowy i rutyny z każdego połączonego komputera.",
    unavailable:
      "Ten serwer działa bez folderu instalacji, więc nie tworzy kopii zapasowych. Kopię folderu z danymi zrób tam, gdzie go uruchomiono.",
    unavailableRestore:
      "Żeby wrócić do wcześniejszego stanu, zatrzymaj kontener, przywróć jego wolumen danych z kopii, którą przechowuje platforma (Docker, Coolify), i uruchom go ponownie.",
    off: {
      title: "Twórz kopie zapasowe według harmonogramu",
      body: "Każda kopia jest zaszyfrowana kluczem odzyskiwania, który masz tylko ty. Bez niego nikt jej nie otworzy, nawet Novogent.",
      start: "Włącz kopie zapasowe",
    },
    key: {
      title: "Twój klucz odzyskiwania",
      body: "Zapisz go w menedżerze haseł albo wydrukuj i schowaj w bezpiecznym miejscu. Otwiera każdą kopię utworzoną od tej chwili. Novogent go nie przechowuje i nie pokaże go drugi raz.",
      replacing:
        "Wcześniejsze kopie nadal otworzysz tylko starym kluczem. Zachowaj go, dopóki te kopie nie znikną.",
      copy: "Kopiuj",
      copied: "Skopiowano",
      save: "Zapisz jako plik",
      fileName: "novogent-klucz-odzyskiwania.txt",
      fileText:
        "# Klucz odzyskiwania Novogent\n# Otwiera kopie zapasowe utworzone z jego użyciem: novogent restore --key-file <ten plik> albo age -d -i <ten plik>.\n{{key}}\n",
      saved: "Klucz odzyskiwania jest zapisany",
      turnOn: "Włącz kopie zapasowe",
      useNew: "Użyj nowego klucza",
      failed: "Nie udało się utworzyć klucza. Spróbuj ponownie.",
    },
    status: {
      title: "Stan",
      last: "Ostatnia kopia",
      never: "Jeszcze brak",
      next: "Następna kopia",
      soon: "Za kilka minut",
      running: "Tworzenie kopii",
      now: "Utwórz kopię teraz",
      failed: "Nie udało się utworzyć ostatniej kopii zapasowej",
    },
    steps: {
      hermes: "Tworzenie kopii Botów",
      database: "Tworzenie kopii rekordów Novogent",
      memory: "Tworzenie kopii pamięci",
      archive: "Szyfrowanie kopii",
      folder: "Kopiowanie do folderu",
      s3: "Przesyłanie do magazynu S3",
    },
    problems: {
      off: "Kopie zapasowe nie mają jeszcze klucza odzyskiwania.",
      notInstalled: "Ten serwer nie tworzy kopii zapasowych.",
      busy: "Trwa tworzenie lub przywracanie innej kopii. Spróbuj ponownie, gdy się skończy.",
      hermes:
        "Hermes nie mógł utworzyć swojej kopii zapasowej. Sprawdź, czy działa, i spróbuj ponownie.",
      database: "Nie udało się odczytać rekordów Novogent.",
      archive: "Nie udało się zapisać kopii zapasowej. Sprawdź wolne miejsce na dysku serwera.",
    },
    missingMachines:
      "W ostatniej kopii brakuje danych z co najmniej jednego sparowanego komputera. Zanim przywrócisz obszar roboczy, połącz te komputery ponownie i utwórz nową kopię.",
    missingMemory:
      "W ostatniej kopii nie ma bazy danych pamięci, bo usługa pamięci nie działała. Jej stan sprawdzisz tutaj: Ustawienia > Pamięć.",
    missingHermesFiles: "Hermes pominął kilka plików w ostatniej kopii. Pozostałe są zapisane.",
    folderFailed: "Nie udało się skopiować ostatniej kopii zapasowej do folderu.",
    s3Failed: "Nie udało się przesłać ostatniej kopii zapasowej do magazynu S3.",
    kept: {
      title: "Na serwerze",
      footer_one:
        "Na serwerze, w folderze {{location}}. W każdym miejscu zostaje tylko najnowsza kopia.",
      footer_few:
        "Na serwerze, w folderze {{location}}. W każdym miejscu zostają {{count}} najnowsze kopie.",
      footer_many:
        "Na serwerze, w folderze {{location}}. W każdym miejscu zostaje {{count}} najnowszych kopii.",
      footer_other:
        "Na serwerze, w folderze {{location}}. W każdym miejscu zostaje {{count}} najnowszej kopii.",
      incomplete: "Niepełna kopia",
      memory: "z pamięcią",
      beforeRestore: "sprzed przywracania",
      download: "Pobierz kopię: {{date}}",
      none: "Pierwsza kopia pojawi się tutaj, gdy będzie gotowa.",
    },
    schedule: {
      title: "Kiedy",
      shortcuts: "Skróty",
      nightly: "Codziennie o 04:00",
      sixHours: "Co 6 godzin",
      hourly: "Co godzinę",
      weekly: "W niedziele o 04:00",
      label: "Wyrażenie cron",
      hint: "Minuta, godzina, dzień miesiąca, miesiąc i dzień tygodnia według zegara serwera ({{zone}}).",
      next: "Następne: {{runs}}.",
      invalid:
        "Taki harmonogram nigdy się nie uruchomi. Wpisz pięć pól: 0 4 * * * to na przykład codziennie o 04:00.",
      save: "Zapisz",
      footer:
        "Jeśli serwer był wyłączony w porze kopii, utworzy ją od razu po włączeniu. Przycisk „Utwórz kopię teraz” działa o każdej porze.",
    },
    keep: {
      title: "Przechowywanie",
      label: "Liczba kopii w każdym miejscu",
      roomLabel: "Łączny limit rozmiaru w każdym miejscu (GB)",
      roomHint:
        "Zostaw puste, jeśli nie chcesz limitu. Najpierw znikają najstarsze kopie, a najnowsza zostaje, nawet jeśli jest większa.",
      roomInvalid: "Wpisz liczbę całkowitą w GB albo zostaw puste.",
      hint: "Nowa kopia zastępuje najstarszą.",
      invalid: "Wpisz liczbę całkowitą od 1 do {{max}}.",
      save: "Zapisz",
    },
    folder: {
      title: "Kopiuj do folderu",
      footer:
        "Folder na komputerze serwera, na przykład na innym dysku albo taki, który synchronizuje się z chmurą. Trafi tam każda kopia zapasowa.",
      label: "Folder",
      hint: "Pełna ścieżka istniejącego folderu, na przykład /mnt/backup/novogent",
      none: "Brak",
      save: "Zapisz",
      remove: "Przestań kopiować",
      unwritable:
        "Novogent nie może zapisywać w tym folderze. Sprawdź, czy folder istnieje i czy serwer ma prawo zapisu.",
    },
    s3: {
      title: "Kopiuj do magazynu S3",
      footer:
        "Amazon S3, Cloudflare R2, Backblaze B2 lub dowolny magazyn z API S3. Trafi tam każda kopia zapasowa, w postaci zaszyfrowanej.",
      endpoint: "Adres usługi",
      endpointHint:
        "Na przykład https://<account>.r2.cloudflarestorage.com lub https://s3.eu-central-1.amazonaws.com",
      region: "Region",
      regionHint: "Dla Cloudflare R2 wpisz auto",
      bucket: "Bucket",
      prefix: "Folder w buckecie",
      prefixHint: "Opcjonalnie, z / na końcu, na przykład novogent/",
      accessKeyId: "ID klucza (Access Key ID)",
      secretAccessKey: "Tajny klucz (Secret Access Key)",
      secretKept: "Zostaw puste, żeby zachować zapisany klucz",
      save: "Sprawdź i zapisz",
      remove: "Przestań przesyłać",
      refused: "Magazyn odrzucił klucze ({{code}}). Sprawdź bucket i uprawnienia klucza.",
      unreachable: "Brak połączenia z magazynem. Sprawdź adres usługi.",
      needsSecret: "Wpisz tajny klucz.",
    },
    recovery: {
      title: "Klucz odzyskiwania",
      newKey: "Utwórz nowy klucz odzyskiwania",
      newKeyHint: "Gdy obecny klucz mógł zobaczyć ktoś inny",
    },
    turnOff: "Wyłącz kopie zapasowe",
    restore: {
      title: "Przywracanie",
      footer:
        "Novogent najpierw tworzy kopię tego serwera, żeby przywracanie dało się cofnąć. Przywrócenie zastępuje dane obszaru roboczego i wylogowuje wszystkich. Bot odebrany komuś po utworzeniu kopii nie wróci do tej osoby. Na nowym komputerze na początku tylko właściciele zachowują swoje Boty. Cofnij to w sekcji „Ostatnie zmiany w strukturze” na stronie „Struktura zespołu”, a wszyscy od razu odzyskają swoje.",
      pairing:
        "Na każdym sparowanym komputerze otwórz aplikację Novogent. Użyj archiwum tego komputera z przywróconej kopii i nowego kodu parowania z obszaru roboczego.",
      start: "Przywróć kopię zapasową",
      startHint: "Z serwera, folderu, magazynu S3 lub pliku na tym urządzeniu",
      noService: {
        title: "Ten serwer nie może sam uruchomić się ponownie",
        body: "Novogent zatrzymuje się na czas przywracania kopii, a tutaj żadna usługa nie uruchomi go ponownie. Na komputerze serwera uruchom novogent restore z plikiem kopii.",
      },
      last: "Ostatnie przywracanie",
      stages: {
        fetching: "Pobieranie kopii z magazynu S3",
        opening: "Otwieranie kopii",
        undoPoint: "Tworzenie kopii obecnego stanu, żeby dało się go odzyskać",
        stopping: "Zatrzymywanie Novogent i jego Botów",
        hermes: "Przywracanie Botów",
        database: "Przywracanie rekordów Novogent",
        workspace: "Przywracanie folderu roboczego",
        memory: "Przywracanie pamięci",
        starting: "Ponowne uruchamianie Novogent",
      },
      restarting:
        "Na czas przywracania kopii Novogent jest zatrzymany. Gdy wróci, ta strona sama przejdzie dalej.",
      done: "Przywrócono ten serwer z kopii zapasowej: {{date}}.",
      undo: "Żeby to cofnąć, przywróć poprzednią kopię ({{backup}}) tym samym kluczem odzyskiwania.",
      changedUndo:
        "Przywrócono tylko część kopii. Żeby wrócić do poprzedniego stanu, przywróć wcześniejszą kopię ({{backup}}) tym samym kluczem odzyskiwania.",
      hermesNote: "Hermes pominął niektóre pliki.",
      hermesSays: "Odpowiedź Hermesa",
      workspaceAside: "Poprzedni folder roboczy jest teraz na serwerze tutaj: {{folder}}.",
      memoryFailed:
        "Nie udało się przywrócić pamięci. Czego potrzebuje, sprawdzisz tutaj: Ustawienia > Pamięć.",
      signIn:
        "Novogent wrócił z kontami z kopii zapasowej. Zaloguj się na jedno z nich danymi z tamtego czasu, żeby zobaczyć wynik przywracania.",
      signInAction: "Zaloguj się",
      notBack:
        "Novogent jeszcze nie wrócił. Odśwież tę stronę za kilka minut. Jeśli to nie pomoże, uruchom Novogent na komputerze serwera.",
      problems: {
        notInstalled: "Na tym serwerze nie ma instalacji, którą można przywrócić.",
        noService:
          "Żadna usługa nie uruchomi tego serwera po przywróceniu. Uruchom novogent restore na komputerze serwera.",
        busy: "Trwa tworzenie lub przywracanie innej kopii. Spróbuj ponownie, gdy się skończy.",
        updating: "Trwa aktualizacja Hermesa. Przywróć kopię, gdy się skończy.",
        noFile: "Tej kopii nie ma już w tym samym miejscu. Wybierz ją jeszcze raz.",
        fetch:
          "Nie udało się pobrać kopii z magazynu. Sprawdź sekcję „Kopiuj do magazynu S3” i spróbuj ponownie.",
        wrongKey: "Ten klucz odzyskiwania nie otwiera tej kopii.",
        notABackup: "Novogent nie mógł zweryfikować tej kopii. Wybierz inną, pełną kopię.",
        undoPoint:
          "Nie udało się najpierw utworzyć kopii obecnego stanu, więc niczego nie przywrócono.",
        hermesRefused:
          "Hermes odrzucił kopię i niczego nie przywrócił. W aplikacji Novogent nic się nie zmieniło.",
        failed: "Przywracanie zatrzymało się przed końcem.",
        lost: "Przywracanie się skończyło, ale nie wiadomo, z jakim wynikiem.",
      },
      sheet: {
        title: "Przywróć kopię zapasową",
        description: "Wybrana kopia zastąpi dane obszaru roboczego na tym serwerze.",
        backup: "Kopia zapasowa",
        choose: "Wybierz kopię",
        loadFailed: "Teraz nie można wczytać listy kopii.",
        none: "Nie ma tu jeszcze kopii zapasowych. Prześlij jedną z tego urządzenia.",
        incomplete:
          "Do przywrócenia obszaru roboczego potrzebna jest pełna kopia. Wybierz inną lub prześlij plik.",
        unverified: "Niezweryfikowana",
        checkOnOpen:
          "Ten plik nie jest jeszcze zweryfikowany. Zanim Novogent zastąpi jakiekolwiek dane, sprawdzi go twoim kluczem odzyskiwania.",
        places: {
          here: "Na serwerze",
          folder: "W folderze",
          s3: "W magazynie S3",
        },
        unread: {
          folder: "Nie udało się odczytać folderu z kopiami, więc nie ma ich na liście.",
          s3: "Brak połączenia z magazynem S3, więc jego kopii nie ma na liście.",
        },
        upload: "Prześlij plik kopii zapasowej",
        uploading: "Przesyłanie {{name}}: {{percent}}",
        uploaded: "Z tego urządzenia: {{name}}",
        uploadFailed: "Przerwano przesyłanie. Spróbuj ponownie.",
        uploadNoRoom:
          "Na dysku serwera nie ma miejsca na tę kopię. Zwolnij trochę miejsca i spróbuj ponownie.",
        cancelUpload: "Anuluj przesyłanie",
        key: "Klucz odzyskiwania",
        keyHint:
          "Klucz zapisany przy włączaniu kopii zapasowych. Zaczyna się od AGE-SECRET-KEY-PQ-1.",
        warning:
          "Novogent utworzy kopię obecnych danych, zastąpi je i wyloguje wszystkich. Po ponownym uruchomieniu zaloguj się na konto z kopii zapasowej.",
        run: "Przywróć",
      },
    },
    moving: {
      title: "Przenoszenie na inny komputer",
      steps:
        "Utwórz pełną kopię i wyłącz stary serwer, żeby Boty działały tylko w jednym miejscu. Zainstaluj Novogent na nowym komputerze. W ustawieniach otwórz „Kopie zapasowe” i prześlij plik albo wskaż jego folder lub magazyn S3. Przywróć kopię swoim kluczem odzyskiwania.",
    },
  },
  remoteAccess: {
    title: "Dostęp zdalny",
    intro:
      "Jak telefony i inne komputery łączą się z tą instalacją Novogent: w domu, w biurze i wszędzie indziej.",
    now: "Teraz",
    alsoAt: "Działa też pod adresami: {{addresses}}.",
    choose: "Zmień na",
    kinds: {
      local: "Tylko ten komputer",
      lan: "Sieć lokalna",
      cloudflare: "Cloudflare Tunnel",
      cloudflareToken: "Cloudflare Tunnel z tokenem",
      tailscale: "Tailscale",
      proxy: "Własna domena i reverse proxy",
    },
    hints: {
      local: "Otwiera się tylko na tym komputerze, pod adresem {{address}}.",
      lan: "Urządzenia w tej samej sieci otwierają {{address}}. Klucze dostępu i powiadomienia wymagają HTTPS, więc tam zaloguj się hasłem.",
      lanNone: "Ten komputer nie ma adresu w sieci lokalnej.",
      cloudflare:
        "Zalecane, jeśli chcesz łączyć się z dowolnego miejsca: stały adres https w twojej domenie, bez otwierania portów. Potrzebne jest konto Cloudflare z tą domeną.",
      cloudflareToken: "Dla tunelu utworzonego w panelu Cloudflare. Wklej tutaj jego token.",
      tailscaleReady:
        "Gdy Tailscale jest włączony, urządzenia w twojej sieci tailnet otwierają https://{{name}}.",
      tailscaleStopped: "Tailscale jest zainstalowany na tym komputerze, ale nie ma połączenia.",
      tailscaleMissing: "Na tym komputerze nie ma Tailscale.",
      proxy: "Caddy, nginx lub inne reverse proxy, które działa przed tym komputerem.",
    },
    hostname: "Adres w twojej domenie",
    hostnameHint:
      "Na przykład novogent.example.com, bez https://. Domena musi być na twoim koncie Cloudflare.",
    signedIn: "Ten komputer jest zalogowany do Cloudflare.",
    signInFirst:
      "Najpierw trzeba zalogować się do Cloudflare. Pojawi się tu link, a po jego otwarciu wybierzesz domenę i potwierdzisz.",
    tokenSteps:
      "W panelu Cloudflare otwórz Zero Trust, Networks, Tunnels i utwórz tunel (Cloudflared). Dodaj public hostname z usługą http://127.0.0.1:{{port}}, a potem skopiuj token z wyświetlonego polecenia instalacji: to długi tekst po --token.",
    tokenStepsSocket:
      "W panelu Cloudflare otwórz Zero Trust, Networks, Tunnels i utwórz tunel (Cloudflared). Dodaj public hostname z usługą unix:{{socket}}, a potem skopiuj token z wyświetlonego polecenia instalacji: to długi tekst po --token.",
    token: "Token tunelu",
    tokenHint: "Zostaje na tym komputerze i może go odczytać tylko Novogent.",
    proxyUrl: "Adres, który otwierają ludzie",
    proxyUrlHint: "Na przykład https://novogent.example.com.",
    remoteProxy: "Proxy działa na innym komputerze",
    remoteProxyHint:
      "Novogent będzie wtedy przyjmować połączenia z sieci, a nie tylko z tego komputera.",
    proxyAddress: "Adres IP komputera z proxy",
    proxyAddressHint:
      "Na przykład 192.168.1.10. Novogent ogranicza liczbę prób logowania każdego odwiedzającego, a rozpoznaje go tylko dzięki temu adresowi.",
    leaving:
      "Po zmianie adres tej strony, {{address}}, przestanie działać. Otwórz wtedy {{next}}. Na tym komputerze zawsze działa http://localhost:{{port}}.",
    passkeys:
      "Klucz dostępu działa tylko pod adresem, pod którym powstał. Pod nowym adresem zaloguj się raz hasłem i dodaj tam nowy klucz dostępu.",
    apply: "Zastosuj",
    applying: "Stosowanie zmian…",
    stop: "Zatrzymaj",
    stopped: "Zatrzymano. Nic się nie zmieniło.",
    steps: {
      download: "Pobieranie cloudflared",
      signIn: "Oczekiwanie na logowanie do Cloudflare",
      tunnel: "Konfigurowanie tunelu",
      route: "Kierowanie adresu do tunelu",
      serve: "Włączanie adresu w sieci tailnet",
    },
    starting: "Uruchamianie",
    signInTitle: "Zaloguj się do Cloudflare",
    signInBody:
      "Otwórz stronę logowania, wybierz domenę i potwierdź. Ta strona sama przejdzie wtedy dalej. Link działa na każdym urządzeniu.",
    signInOpen: "Otwórz logowanie do Cloudflare",
    restarting: "Zapisano. Novogent uruchamia się ponownie z nowym adresem…",
    back: "Zmieniono dostęp zdalny. Novogent działa pod adresem {{address}}.",
    elsewhere: "Zapisano. Ten adres przestaje teraz działać. Otwórz Novogent pod nowym adresem.",
    openNew: "Otwórz {{address}}",
    later: "Zapisano. Zmiana zadziała po następnym uruchomieniu Novogent.",
    timeout: "Novogent jeszcze nie wrócił. Poczekaj chwilę i odśwież tę stronę.",
    proxySettings: "Wpisz te ustawienia w swoim proxy. Są też zapisane w folderze {{folder}}.",
    done: "Gotowe",
    tryAgain: "Spróbuj ponownie",
    replaceRecord: "Skieruj tutaj",
    notInstalled:
      "Novogent działa tu bez instalatora, na przykład w kontenerze, więc jego adres ustawia się tam, gdzie go uruchomiono.",
    answersAt: "Działa pod adresami: {{addresses}}.",
    problems: {
      busy: "Trwa inna zmiana. Spróbuj ponownie, gdy się skończy.",
      notInstalled:
        "Novogent działa tu bez instalatora, więc jego adres ustawia się tam, gdzie go uruchomiono.",
      hostname: "Podaj adres taki jak novogent.example.com, bez https://.",
      token: "To nie wygląda na token tunelu.",
      proxyUrl: "Podaj pełny adres, na przykład https://novogent.example.com.",
      proxyAddress: "Podaj adres IP, na przykład 192.168.1.10.",
      noLanAddress: "Ten komputer nie ma adresu w sieci lokalnej.",
      download:
        "Nie udało się pobrać cloudflared. Sprawdź połączenie tego komputera z internetem i spróbuj ponownie.",
      signIn:
        "Nie dokończono logowania do Cloudflare. Spróbuj ponownie i potwierdź na stronie, która się otworzy.",
      tunnel: "Cloudflare nie utworzył tunelu. Spróbuj ponownie za chwilę.",
      recordExists: "{{host}} prowadzi już gdzie indziej. Skierować ten adres do tego tunelu?",
      route:
        "Cloudflare nie utworzył adresu. Sprawdź, czy domena jest na koncie Cloudflare, na które się logujesz.",
      tailscaleMissing:
        "Na tym komputerze nie ma Tailscale. Zainstaluj go z tailscale.com, połącz i spróbuj ponownie.",
      tailscaleStopped:
        "Tailscale jest zainstalowany, ale nie ma połączenia. Połącz go i spróbuj ponownie.",
      addressUsed: "Tego adresu używa inny obszar roboczy. Wybierz inną nazwę hosta.",
      tailscaleServe:
        "Tailscale nie otworzył adresu. Być może trzeba włączyć HTTPS dla sieci tailnet w konsoli administratora Tailscale.",
      failed: "Nie udało się zmienić dostępu zdalnego. Spróbuj ponownie.",
    },
  },
  keepAwake: {
    title: "Nie usypiaj tego komputera",
    off: "Wyłączone",
    offHint:
      "Komputer przechodzi w stan uśpienia według własnych ustawień, nawet gdy Boty pracują.",
    working: "Gdy Boty pracują",
    workingHint: "Komputer nie przejdzie w stan uśpienia, dopóki pracuje na nim choć jeden Bot.",
    always: "Zawsze",
    alwaysHint: "Komputer nie przejdzie w stan uśpienia, dopóki działa Novogent.",
    holding: "Usypianie jest teraz zablokowane.",
    resting: "Usypianie nie jest teraz zablokowane.",
    lid: "Zamknięcie pokrywy laptopa i tak go uśpi.",
    notHere:
      "Novogent działa tu w kontenerze, więc nie może zablokować usypiania. Ustaw to na komputerze, na którym działa kontener.",
    failed: "Nie udało się tego zmienić. Spróbuj ponownie.",
  },
  health: {
    title: "Stan techniczny",
    logs: "Logi",
    logsLine: "Co Hermes i ten serwer zapisują podczas pracy",
    hermesLogs: "Co Hermes zapisuje na tym komputerze",
    issues: "Problemy w ustawieniach",
    issuesNone: "Hermes nie widzi na tym komputerze żadnych problemów w ustawieniach Botów.",
    issuesCount_one: "{{count}} problem",
    issuesCount_few: "{{count}} problemy",
    issuesCount_many: "{{count}} problemów",
    issuesCount_other: "{{count}} problemu",
    issuesFailed: "Nie udało się odczytać problemów w ustawieniach.",
    codex:
      "Na modelach OpenAI odpowiedzi tego Bota tworzy Codex, a nie Hermes. Novogent tego nie obsługuje: Bot nie może wtedy korzystać ze swojej pamięci ani z narzędzi Novogent.",
    codexLeave: "Użyj Hermesa",
    codexLeaveFor: "Użyj Hermesa dla Bota {{name}}",
    codexLeft: "Od następnej odpowiedzi {{name}} korzysta z Hermesa",
    codexFailed: "Nie udało się tego zmienić. Spróbuj ponownie.",
    error: "Błąd",
    warning: "Ostrzeżenie",
    audit: "Kontrola bezpieczeństwa",
    auditRun: "Sprawdź teraz",
    auditRunning: "Sprawdzanie pakietów, z których korzysta Hermes…",
    auditNever: "Jeszcze nie sprawdzono",
    auditClean_one: "Brak znanych luk w {{count}} pakiecie",
    auditClean_few: "Brak znanych luk w {{count}} pakietach",
    auditClean_many: "Brak znanych luk w {{count}} pakietach",
    auditClean_other: "Brak znanych luk w {{count}} pakietu",
    auditFound_one: "{{count}} znana luka, sprawdzone pakiety: {{components}}",
    auditFound_few: "{{count}} znane luki, sprawdzone pakiety: {{components}}",
    auditFound_many: "{{count}} znanych luk, sprawdzone pakiety: {{components}}",
    auditFound_other: "{{count}} znanej luki, sprawdzone pakiety: {{components}}",
    auditAt: "Sprawdzono: {{day}}, {{time}}",
    auditFailed: "Kontrola nie dobiegła końca. Odpowiedź Hermesa:",
    auditStartFailed: "Nie udało się rozpocząć kontroli. Spróbuj ponownie.",
    auditPrivacy:
      "Hermes sprawdza na tym komputerze pakiety, z których korzysta on sam, jego wtyczki i połączenia domyślnego Bota. Do OSV.dev, publicznej bazy luk w zabezpieczeniach, wysyła tylko nazwy i wersje pakietów.",
    fixedIn: "Naprawiono w {{versions}}",
    noFix: "Nie ma jeszcze poprawionej wersji",
    severity: {
      critical: "Krytyczna",
      high: "Wysoka",
      moderate: "Średnia",
      low: "Niska",
      unknown: "Bez oceny",
    },
  },
  logs: {
    title: "Logi",
    intro:
      "Ostatnie wiersze, najnowsze na końcu. Mogą zawierać to, co Bot czytał lub pisał, więc widzisz je tylko ty.",
    source: "Log",
    bot: "Bot",
    level: "Poziom",
    search: "Szukaj",
    searchHint: "Pokazuje tylko wiersze z tymi słowami.",
    refresh: "Odśwież",
    sources: {
      errors: "Błędy",
      agent: "Praca Botów",
      gateway: "Gateway",
      mcp: "Połączenia",
      update: "Aktualizacje Hermesa",
      server: "Serwer Novogent",
    },
    levels: {
      all: "Wszystkie",
      info: "Informacje",
      warning: "Ostrzeżenia",
      error: "Błędy",
    },
    lines: "Wiersze logu",
    empty: "Brak pasujących wierszy.",
    noServerLog:
      "Ten serwer nie jest tu zainstalowany jako usługa, więc jego log jest tam, gdzie uruchomiono Novogent.",
    failed: "Nie udało się odczytać logu.",
  },
  server: {
    title: "Serwer",
    intro: "Jak działa Hermes na tym komputerze.",
    status: "Stan",
    healthy: "Działa prawidłowo",
    degraded: "Wymaga uwagi",
    hermes: "Hermes",
    plugin: "Wtyczka Novogent",
    pluginOff: "Niewłączona",
    pluginStopped:
      "Funkcje obszaru roboczego są ukryte, dopóki wtyczka jest wyłączona. Napisz na czacie do Bota {{name}}, żeby włączyć wtyczkę novogent w Hermesie.",
    background: "Komunikatory i rutyny",
    running: "Działają",
    stopped: "Nie działają",
    backgroundStopped:
      "Rutyny i komunikatory czekają na ponowne uruchomienie. Żeby je uruchomić, napisz na czacie do Bota {{name}}.",
    storage: "Zapis danych",
    storageOk: "Działa prawidłowo",
    storageDegraded: "Wymaga uwagi",
    unknown: "Brak danych",
    apps: "Komunikatory",
    appsCount: "Połączone: {{connected}} z {{configured}}",
    memory: "Pamięć RAM",
    disk: "Dysk",
    free: "Wolne: {{free}} z {{total}}",
    memoryElevated: "Kończy się pamięć RAM. Boty mogą działać wolniej.",
    memoryCritical:
      "Pamięć RAM jest prawie pełna. Hermes może się zatrzymać, dopóki nie zwolni się jej trochę.",
    diskElevated: "Kończy się miejsce na dysku.",
    diskCritical:
      "Dysk jest prawie pełny. Dopóki nie zwolnisz miejsca, nowe wyniki pracy mogą się nie zapisywać.",
    data: "Gdzie Hermes przechowuje dane",
    dataLine: "Tutaj Hermes trzyma czaty, pamięć, rutyny i tablicę zadań z tego komputera.",
    update: "Aktualizacje Hermesa",
    checking: "Sprawdzanie…",
    upToDate: "Aktualna wersja",
    updateAvailable: "Jest nowsza wersja Hermesa",
    behind_one: "{{count}} nowa zmiana",
    behind_few: "{{count}} nowe zmiany",
    behind_many: "{{count}} nowych zmian",
    behind_other: "{{count}} nowej zmiany",
    updateUnknown: "Teraz nie można sprawdzić aktualizacji.",
  },
  workspaces: {
    title: "Inne obszary robocze na tym serwerze",
    refresh: "Odśwież obszary robocze",
    loadFailed: "Nie udało się wczytać listy obszarów roboczych. Spróbuj ją odświeżyć.",
    empty: "To jedyny obszar roboczy na tym serwerze.",
    name: "Nazwa nowego obszaru roboczego",
    hint: "Każdy obszar roboczy ma własne konta, Boty i pliki.",
    invalid: "Wpisz nazwę, która ma od 1 do 80 znaków.",
    create: "Utwórz obszar roboczy",
    making:
      "To może potrwać około minuty, potem obszar otworzy się sam. Jeśli opuścisz tę stronę, przygotowanie będzie trwać dalej, a obszar roboczy otworzysz z Ustawień.",
    steps: {
      hermes: "Własne miejsce w Hermesie",
      plugin: "Połączenie między Hermesem a Novogentem",
      start: "Baza danych i pierwsze uruchomienie",
    },
    createFailed:
      "Nie wiadomo, czy obszar roboczy powstał. Zanim spróbujesz ponownie, sprawdź listę.",
    open: "Otwórz",
    openNamed: "Otwórz: {{name}}",
    openFailed: "Nie udało się otworzyć tego obszaru roboczego. Spróbuj ponownie.",
    unavailable: "Niedostępny. Odśwież listę, żeby sprawdzić ponownie.",
  },
  machines: {
    title: "Komputery z Hermesem",
    primary: "Ten serwer",
    unnamed: "Komputer {{id}}",
    add: "Sparuj kolejny komputer",
    empty: "Nie ma jeszcze sparowanych komputerów.",
    refresh: "Odśwież komputery",
    loadFailed: "Nie udało się wczytać komputerów połączonych z tym obszarem roboczym.",
    state: {
      online: "Online",
      pending: "Czeka na sprawdzenie",
      offline: "Offline",
      paused: "Wstrzymany",
      unpaired: "Wymaga sparowania",
    },
    pending:
      "Praca czeka, aż Novogent sprawdzi zasady obszaru roboczego, budżety, wtyczki i dostęp do plików.",
    paused: "Połącz ponownie, żeby ten komputer znów miał dostęp do obszaru roboczego.",
    unpaired: "Utwórz nowy kod parowania, żeby ponownie połączyć ten komputer.",
    address: "Adres komputera",
    version: "Wersja Hermesa",
    identity: "ID instalacji Hermesa",
    seen: "Ostatnie połączenie",
    never: "Nigdy",
    capabilities: "Zgłoszone funkcje",
    pluginFailed: "Nie udało się sprawdzić wtyczki Novogent.",
    noModules: "Brak modułów",
    roster: "Lista Botów",
    busyInput: "Wiadomości, gdy Bot pracuje",
    none: "Brak zgłoszonych",
    name: "Nazwa komputera",
    invalid:
      "Wpisz od 1 do 64 znaków. Możesz użyć liter, cyfr, spacji, kropek, podkreśleń, łączników i nawiasów.",
    create: "Pobierz kod parowania",
    pairHelp:
      "Otwórz instalator aplikacji towarzyszącej na drugim komputerze. Wpisz adres HTTPS swojego obszaru roboczego i ten jednorazowy kod.",
    expires: "Ten kod jest ważny do {{time}} i zniknie po zamknięciu okna.",
    expired: "Kod wygasł. Zamknij to okno i pobierz nowy.",
    pairFailed: "Nie udało się pobrać kodu. Zanim spróbujesz ponownie, sprawdź listę komputerów.",
    rename: "Zmień nazwę",
    save: "Zapisz nazwę",
    test: "Sprawdź połączenie",
    testing: "Sprawdzanie połączenia…",
    testOk: "Komputer odpowiada.",
    testFailed: "Brak odpowiedzi. Sprawdź, czy aplikacja towarzysząca działa, i spróbuj ponownie.",
    disconnect: "Wstrzymaj połączenie",
    reconnect: "Połącz ponownie",
    rotate: "Zmień klucz parowania",
    recoveryId: "ID komputera do odzyskiwania z kopii zapasowej",
    rotateWarning:
      "Utworzenie kodu od razu unieważnia obecny klucz. Zanim ten komputer znów się połączy, trzeba go sparować ponownie.",
    revoke: "Odbierz dostęp",
    revokeWarning:
      "Ten komputer na stałe straci dostęp do tego obszaru roboczego. Tego nie można cofnąć. Dane na nim pozostaną.",
    saving: "Zapisywanie zmian…",
    failed:
      "Nie wiadomo, czy zmiana się powiodła. Zanim spróbujesz ponownie, odśwież listę komputerów.",
  },
  maintenanceRisk:
    "To może przerwać pracę także tutaj: {{names}}. Połącz ponownie komputery, które są offline, a aktualizację lub naprawę zaplanuj wspólnie dla wszystkich komputerów, które korzystają z tego samego Hermesa.",
  unknownMachine: "nierozpoznany komputer",
  updates: {
    title: "Aktualizacje Novogent",
    notSetUp:
      "W tej wersji nie skonfigurowano automatycznych aktualizacji. Novogent sam nie szuka nowych wersji.",
    neverChecked: "Jeszcze nie sprawdzano",
    checked: "Aktualna wersja. Ostatnie sprawdzenie: {{time}}.",
    checkedWaiting: "Ostatnie sprawdzenie: {{time}}",
    check: "Sprawdź teraz",
    checking: "Sprawdzanie…",
    checkFailed: "Nie udało się sprawdzić aktualizacji. Spróbuj ponownie.",
    loadFailed: "Nie udało się wczytać aktualizacji Novogent.",
    problem: {
      unreachable:
        "Przy ostatnim sprawdzeniu nie było odpowiedzi. Novogent spróbuje ponownie mniej więcej w ciągu godziny.",
      refused:
        "Przy ostatnim sprawdzeniu znaleziono coś bez podpisu twórców Novogent. Nie użyto tego, a obecna wersja działa dalej.",
      tooNew:
        "Jest nowa wersja, której obecna nie potrafi odczytać. Uruchom novogent update na serwerze albo zainstaluj najnowszą aplikację na komputer.",
      older:
        "Przy ostatnim sprawdzeniu znaleziono wersję starszą niż ta, którą Novogent już widział. Nie użyto jej.",
    },
    quiet: {
      unreached:
        "Od dwóch tygodni Novogent nie może połączyć się z adresem aktualizacji, więc może mu brakować aktualizacji zabezpieczeń. Sprawdź połączenie serwera z internetem.",
      old: "Od miesięcy Novogent nie widzi niczego nowego. Jeśli wiesz o nowszej wersji, być może ten serwer nie ma do niej dostępu.",
    },
    waitingTitle: "Novogent {{version}}",
    urgency: {
      urgent: "Pilna aktualizacja zabezpieczeń",
      security: "Aktualizacja zabezpieczeń",
      ordinary: "Nowa wersja",
    },
    when: "Ta wersja zainstaluje się sama, gdy twoje Boty skończą pracę. Najwcześniej: {{from}}. Najpóźniej: {{latest}}.",
    postponed:
      "Instalacja odłożona. Ta wersja zainstaluje się potem sama. Najwcześniej: {{from}}. Najpóźniej: {{latest}}.",
    hold: {
      ordinary: "Zainstalujesz ją, kiedy zechcesz.",
      hermes:
        "Potrzebny jest Hermes {{hermes}} lub nowszy. Najpierw zaktualizuj Hermesa poniżej. Aktualizacji Hermesa nie można cofnąć, więc Novogent nie robi tego sam.",
      shared:
        "Inna instalacja Novogent na tym komputerze korzysta z tego samego Hermesa, więc ta wersja nie zainstaluje się sama. Wybierz dogodną chwilę i zainstaluj ją tutaj.",
      off: "Automatyczna instalacja jest wyłączona, więc ta wersja czeka na ciebie.",
      takenBack: "Ktoś przywrócił poprzednią wersję, więc ta nie zainstaluje się sama.",
      failed: "Kilka razy nie udało się jej zainstalować, więc Novogent nie spróbuje już sam.",
    },
    way: {
      container:
        "Ten Novogent działa z obrazu Dockera. Żeby dostawać nowe wersje, aktualizuj obraz tam, gdzie go hostujesz.",
      noService:
        "Ten serwer nie ma usługi w tle, więc sam nie uruchomi się ponownie. Żeby dostać nową wersję, uruchom na serwerze novogent update.",
      development: "To kopia deweloperska. Nowe wersje dostaje razem z kodem.",
      workspace:
        "Aktualizacjami wszystkich obszarów roboczych na tym serwerze zajmuje się pierwszy z nich. Zobaczysz je w jego ustawieniach.",
    },
    notes: "Co się zmienia",
    install: "Zainstaluj teraz",
    postpone: "Odłóż o dzień",
    installHint:
      "Podczas instalacji Novogent będzie niedostępny przez minutę lub dwie. Boty nie przerwą swojej pracy.",
    failedAction: "Nie udało się. Strona pokazuje teraz aktualny stan.",
    running: {
      starting: "Instalowanie Novogent {{version}}. Przygotowywanie…",
      downloading: "Instalowanie Novogent {{version}}. Pobieranie…",
      checking: "Instalowanie Novogent {{version}}. Sprawdzanie pobranego pliku…",
      installing:
        "Instalowanie Novogent {{version}}. Novogent będzie niedostępny przez minutę lub dwie…",
    },
    lastDone: "Zainstalowano Novogent {{version}} ({{time}}).",
    lastFailed: "Nie udało się zainstalować Novogent {{version}} ({{time}}). {{why}}",
    why: {
      busy: "Trwało tworzenie kopii zapasowej albo inna zmiana. Novogent spróbuje ponownie.",
      download: "Nie udało się dokończyć pobierania.",
      refused: "Pobrany plik nie był podpisaną wersją, więc go nie użyto.",
      hermes: "Ta wersja wymaga nowszego Hermesa.",
      update: "Nadal działa poprzednia wersja.",
      interrupted: "Instalacja się urwała i nadal działa poprzednia wersja.",
    },
    automatic: "Instaluj aktualizacje zabezpieczeń automatycznie",
    automaticHint:
      "Przed każdą z nich i po niej dostaniesz wiadomość. Inne aktualizacje czekają, aż je zainstalujesz.",
    automaticFailed: "Nie udało się tego zmienić. Spróbuj ponownie.",
    tell: {
      willTitle: "Novogent {{version}} usuwa lukę w zabezpieczeniach",
      willBody:
        "Ta wersja zainstaluje się sama, gdy twoje Boty skończą pracę. Najwcześniej: {{from}}. Najpóźniej: {{latest}}. Możesz ją odłożyć na stronie Ustawienia > Serwer.\n\n{{notes}}",
      newTitle: "Jest już Novogent {{version}}",
      newBody:
        "Zainstaluj nową wersję w dogodnej chwili na stronie Ustawienia > Serwer.\n\n{{notes}}",
      needsTitle: "Novogent {{version}} usuwa lukę w zabezpieczeniach i czeka na ciebie",
      needs: {
        hermes:
          "Potrzebny jest Hermes {{hermes}} lub nowszy. Aktualizacji Hermesa nie można cofnąć. Na stronie Ustawienia > Serwer zaktualizuj najpierw Hermesa, a potem zainstaluj Novogent.",
        shared:
          "Inna instalacja Novogent na tym komputerze korzysta z tego samego Hermesa, więc ta wersja nie zainstaluje się sama. Wybierz dogodną chwilę i zainstaluj ją na stronie Ustawienia > Serwer.",
        off: "Automatyczna instalacja jest wyłączona. Zainstaluj tę wersję na stronie Ustawienia > Serwer.",
        container:
          "Ten Novogent działa z obrazu Dockera. Zaktualizuj obraz tam, gdzie go hostujesz.",
        noService: "Żeby zainstalować tę wersję, uruchom na serwerze novogent update.",
      },
      doneTitle: "Zainstalowano Novogent {{version}}",
      doneBody: "Nowa wersja zastąpiła wersję {{from}}. Wszystko znów działa.",
      failedTitle: "Nie udało się zainstalować Novogent {{version}}",
      failedBody:
        "Nadal działa wersja {{from}}, a Novogent nie spróbuje już sam. Co się stało, zobaczysz na stronie Ustawienia > Serwer.",
      failedAgain:
        "Nadal działa wersja {{from}}. Novogent sam spróbuje ponownie. Co się stało, zobaczysz na stronie Ustawienia > Serwer.",
      quietTitle: "Do Novogent mogą nie docierać aktualizacje",
      quietBody:
        "Ten serwer od dawna nie dostał nowych informacji o aktualizacjach. Powód znajdziesz na stronie Ustawienia > Serwer.",
    },
  },
  hermesUpdate: {
    start: "Zaktualizuj",
    startUntested: "Zaktualizuj mimo to",
    untested: "Jest już Hermes {{version}}, ale nie był jeszcze testowany z tą wersją Novogent",
    untestedAny: "Jest już nowszy Hermes, ale nie był jeszcze testowany z tą wersją Novogent",
    untestedHint:
      "Przetestowana wersja pojawi się razem z aktualizacją Novogent. Jeśli zaktualizujesz Hermesa teraz, część funkcji może przestać działać, a Novogent nie przywróci jego poprzedniej wersji.",
    ahead: "Hermes {{version}} jest nowszy niż wersja, z którą testowano ten Novogent",
    aheadFine:
      "Wszystko, z czego korzysta Novogent, nadal jest dostępne. Zmian w samym działaniu Hermesa tutaj nie widać.",
    aheadUnknown:
      "Novogent nie mógł sprawdzić, czy wszystko, z czego korzysta, nadal jest dostępne.",
    aheadAffected:
      "Do czasu aktualizacji Novogent mogą nie działać: {{parts}}. Hermes nie udostępnia już czegoś, czego potrzebują.",
    part: {
      connection: "połączenie z Hermesem",
      plugin: "wtyczka Novogent w Hermesie",
      chat: "czat",
      bots: "Boty",
      groups: "grupy",
      models: "modele i konta",
      connections: "połączenia",
      passwords: "hasła i klucze",
      abilities: "możliwości",
      tasks: "zadania",
      routines: "rutyny",
      memory: "pamięć",
      files: "pliki",
      messaging: "komunikatory",
      computer: "komputer Botów",
      voice: "głos",
      apps: "aplikacje",
      settings: "ustawienia serwera",
    },
    starting: "Rozpoczynanie aktualizacji…",
    waiting: "Oczekiwanie na koniec pracy: {{names}}. Do tego czasu Hermes niczego nie zmieni.",
    waitingAnyone:
      "Oczekiwanie na koniec trwającej pracy. Do tego czasu Hermes niczego nie zmieni.",
    waitLeft_one:
      "Jeśli praca potrwa dłużej niż {{count}} minutę, aktualizacja zatrzyma się bez żadnych zmian.",
    waitLeft_few:
      "Jeśli praca potrwa dłużej niż {{count}} minuty, aktualizacja zatrzyma się bez żadnych zmian.",
    waitLeft_many:
      "Jeśli praca potrwa dłużej niż {{count}} minut, aktualizacja zatrzyma się bez żadnych zmian.",
    waitLeft_other:
      "Jeśli praca potrwa dłużej niż {{count}} minuty, aktualizacja zatrzyma się bez żadnych zmian.",
    stopWork: "Zatrzymaj pracę i zaktualizuj teraz",
    cancel: "Anuluj aktualizację",
    cancelling: "Anulowanie aktualizacji…",
    updating: "Aktualizowanie Hermesa…",
    fitting: "Hermes jest zaktualizowany. Novogent przygotowuje się do pracy z nową wersją…",
    steps: "Kroki Hermesa",
    passed: "Ta opcja nie jest już dostępna.",
    restarting:
      "Zainstalowano nowego Hermesa. Novogent uruchamia się ponownie, żeby z niego korzystać…",
    restartingVersion:
      "Zainstalowano: Hermes {{version}}. Novogent uruchamia się ponownie, żeby z niego korzystać…",
    done: "Nowy Hermes jest gotowy, a twoje Boty są znów dostępne.",
    doneVersion: "Hermes {{version}} jest gotowy, a twoje Boty są znów dostępne.",
    note: "Hermes zostawił ci jedną rzecz do zrobienia:",
    notReached:
      "Hermes jest zaktualizowany, ale Novogent nie może się jeszcze z nim połączyć. Pomoże naprawa połączenia.",
    failed:
      "Nie udało się dokończyć aktualizacji. Jeśli któryś Bot nie odpowiada, napraw połączenie.",
    refused: "Hermes nie rozpoczął aktualizacji.",
    lost: "Novogent stracił kontakt z aktualizacją. Sprawdź ponownie za chwilę, a jeśli któryś Bot nie odpowiada, napraw połączenie.",
    cancelled: "Anulowano aktualizację. Nic się nie zmieniło.",
    notInstalled:
      "Ten serwer nie działa z instalacji, którą Novogent może zaktualizować, więc Hermesa aktualizuje się tam, gdzie go zainstalowano.",
    elsewhere:
      "Tego Hermesa aktualizuje się razem z tym, w czym działa, na przykład z obrazem kontenera, a nie tutaj.",
    hermesSays: "Co zgłasza Hermes",
  },
  whatsNew: {
    title: "Co nowego",
    heading: "Nowości w Novogent {{version}}",
    intro: "Zaktualizowano Novogent. Oto, co się pojawiło.",
    row: "Co nowego",
    rowHint: "Nowości w tej wersji Novogent",
    done: "Rozumiem",
    open: "Otwórz",
    notes: {
      makingBot: {
        title: "Zobacz, jak powstaje nowy Bot",
        body: "Gdy Hermes przygotowuje nowego Bota, na jego stronie widać każdy ukończony krok. Możesz z niej wyjść, a Bot i tak powstanie.",
      },
      languageLook: {
        title: "Twój język i wygląd od samego początku",
        body: "Nowa osoba najpierw wybiera język i wygląd na swoim urządzeniu. Na początku Novogent używa języka urządzenia, a jeśli go nie zna, angielskiego.",
      },
      securityUpdates: {
        title: "Aktualizacje zabezpieczeń instalują się same",
        body: "Novogent sam instaluje teraz swoje aktualizacje zabezpieczeń i informuje o tym właściciela. Tam, gdzie to niemożliwe, na przykład w Dockerze, właściciel widzi komunikat z informacją, co zrobić. Może też wyłączyć automatyczną instalację na stronie Ustawienia > Serwer.",
      },
      botsCall: {
        title: "Boty mogą do ciebie dzwonić",
        body: "Bot może zadzwonić do ciebie w aplikacji Novogent, gdy o to poprosisz albo gdy ma ważną sprawę. To ty wybierasz, które Boty mogą dzwonić i kiedy.",
      },
      setupInChat: {
        title: "Konfiguracja w rozmowie z Botem",
        body: "Główny Bot prowadzi właściciela przez konfigurację na czacie, a gdy dostanie zgodę, większość rzeczy robi sam.",
      },
      designedCards: {
        title: "Ładniejsze karty od Botów",
        body: "To, co Bot rysuje w odpowiedzi, jest teraz na karcie z marginesami, własnymi czcionkami i ikonami. Boty mają do wyboru piętnaście gotowych projektów i dowiadują się, gdy tekst był nieczytelny albo nie zmieścił się na karcie.",
      },
      cardsEverywhere: {
        title: "Karty nie czekają na nic z zewnątrz",
        body: "Karta narysowana przez Bota nie czeka już na czcionki ani style z innej strony. Widać ją też wtedy, gdy otwierasz Novogent pod adresem bez https.",
      },
      repliesStay: {
        title: "Odpowiedzi zostają na miejscu",
        body: "Odpowiedź lub strona otwarta z niej na pełnym ekranie nie zamyka się już ani nie znika na moment, gdy Bot zaraz potem zaczyna następną.",
      },
      onAMac: {
        title: "Sprawdzone na Macu",
        body: "Novogent działa już na Macu z układem Apple: aplikacja na komputer, serwer w tle, jego aktualizacje i Cloudflare Tunnel.",
      },
      pullToRefresh: {
        title: "Pociągnij, żeby odświeżyć",
        body: "W aplikacji dodanej do ekranu początkowego telefonu pociągnij stronę w dół od samej góry, a wczyta się w najnowszej wersji.",
      },
      pagesAfterUpdate: {
        title: "Strony działają po aktualizacji",
        body: "Strona otwarta jeszcze przed aktualizacją sama wczytuje nową wersję, zamiast zatrzymać się na błędzie.",
      },
      memoryCap: {
        title: "Pamięć działa z większą liczbą modeli",
        body: "Pamięć pyta teraz każdy model w sposób, jakiego ten oczekuje, więc modele takie jak DeepSeek też potrafią wyciągać z rozmów to, co warto zapamiętać.",
      },
      notePlaces: {
        title: "Powiadomienia prowadzą na miejsce",
        body: "Powiadomienie o odpowiedzi Bota otwiera czat dokładnie na niej, także w aplikacji dodanej do ekranu początkowego telefonu, a prośba o przejęcie sterowania komputerem otwiera tę prośbę.",
      },
      memoryFormat: {
        title: "Pamięć uczy się z większą liczbą modeli",
        body: "Model pamięci, który nie przyjmuje wymaganego formatu odpowiedzi, odpowiada teraz bez niego, więc pamięć zachowuje to, czego uczy się z rozmów.",
      },
      liveChat: {
        title: "Odpowiedzi na żywo",
        body: "Odpowiedź widać już w trakcie pisania, także na telefonie. Zmieniona wiadomość pojawia się od razu, a tekst kroków Bota można skopiować.",
      },
      pauseAll: {
        title: "Wstrzymaj wszystko",
        body: "Jeden przełącznik wstrzymuje wszystkie Boty: rutyny i nowe odpowiedzi czekają, aż ktoś wznowi pracę, a to, co już trwa, dobiegnie końca.",
      },
      forYou: {
        title: "„Dla ciebie” jako lista",
        body: "Wszystko, co na ciebie czeka, jest na jednej liście, od najnowszych. Każda sprawa otwiera się obok, tam na nią odpowiadasz i w razie czego cofasz odpowiedź.",
      },
      views: {
        title: "Widoki dla danych Bota",
        body: "Boty mogą pokazywać wyniki w odpowiedziach w zapisanych widokach. Otwórz „Widoki”, żeby je zobaczyć lub usunąć z obszaru roboczego.",
      },
      calls: {
        title: "Rozmowy, które słyszą cię na żywo",
        body: "Podczas rozmowy głosowej Bot słucha cię na bieżąco, odpowiada w twoim języku i zaczyna mówić, zanim powstanie całe nagranie.",
      },
      planBudget: {
        title: "Ile zostało z planu",
        body: "Gdy Bot korzysta z planu, na stronie „Budżet” widać, ile z niego zostało.",
      },
      restoreBackup: {
        title: "Przywracanie kopii w aplikacji",
        body: "Ty lub Bot możecie przywrócić obszar roboczy z kopii na stronie „Kopie zapasowe”.",
      },
      usageHistory: {
        title: "Historia zużycia",
        body: "Koszt Botów i zużyte tokeny według usługi, modelu i Bota z 7, 30 lub 90 dni.",
      },
      pageLinks: {
        title: "Linki do właściwej strony",
        body: "Gdy Bot wskazuje ci ustawienie, jego link otwiera tę stronę w aplikacji, a gdy stoi osobno, wygląda jak karta.",
      },
      reviews: {
        title: "Oceniaj propozycje Bota po kolei",
        body: "Zatwierdź, zmień z komentarzem lub pomiń każdą propozycję, którą Bot daje ci do oceny, a potem wyślij wszystko razem.",
      },
      tasksLine: {
        title: "Otwarte zadania Bota nad czatem",
        body: "Wiersz nad polem wiadomości pokazuje, co Bot ma jeszcze do zrobienia. Każde zadanie otworzysz prosto z niego.",
      },
      learning: {
        title: "Zdecyduj, jak uczy się Bot",
        body: "Na stronie pamięci Bota włącz lub wyłącz samodzielną naukę albo ustaw, żeby pytał, zanim coś zapamięta.",
      },
      filePanel: {
        title: "Pliki otwierają się obok czatu",
        body: "Plik od Bota otwiera się w panelu bocznym, więc czytasz go bez wychodzenia z rozmowy.",
      },
    },
  },
  about: {
    title: "Informacje",
    versionRow: "Wersja",
    hermes: "Hermes",
    connection: "Połączenie",
    connected: "Połączono",
    notConnected: "Brak połączenia",
    chats: "Gdzie są twoje czaty",
    chatsLine: "W Hermesie na tym serwerze.",
    license: "Licencja",
    licenseLine:
      "PolyForm Noncommercial 1.0.0. Użytek komercyjny wymaga licencji komercyjnej od Novogent.",
    diagnostics: "Pobierz plik diagnostyczny",
    diagnosticsPreparing: "Przygotowywanie…",
    diagnosticsFooter:
      "Wersje i ustawienia dla pomocy technicznej. Plik pokazuje tylko, które klucze są ustawione, i nie zawiera wiadomości, pamięci ani plików. Nic nie jest nigdzie wysyłane.",
    diagnosticsFailed: "Nie udało się przygotować pliku diagnostycznego. Spróbuj ponownie.",
  },
};
