import type { Translated } from "../../translation";

export const installer: Translated = {
  common: {
    yes: "tak",
    no: "nie",
    cancelled:
      "Zatrzymano. Ukończone kroki pozostają bez zmian. Żeby kontynuować, uruchom polecenie ponownie.",
    needsAnswer:
      "Brak odpowiedzi na pytanie „{{question}}”. Uruchom polecenie w terminalu albo podaj odpowiedź jako opcję (novogent help).",
  },
  companion: {
    title: "Połącz Hermesa z istniejącym obszarem roboczym",
    origin:
      "Podaj adres HTTPS obszaru roboczego. Na samym serwerze możesz użyć http://127.0.0.1 z portem serwera.",
    name: "Nazwij instalację Hermesa na tym komputerze. Żeby połączyć ją ponownie, użyj tej samej nazwy.",
    invalidName:
      "Użyj od 1 do 32 znaków: małych liter od a do z, cyfr lub łączników. Zacznij od litery albo cyfry.",
    invalidOrigin: "Podaj sam adres obszaru roboczego. Połączenie zdalne wymaga HTTPS.",
    secret:
      "Podaj jednorazowy kod parowania ze strony Ustawienia > Serwer w swoim obszarze roboczym.",
    code: "Podaj cały kod parowania.",
    restore:
      "Przywrócić na tym komputerze utraconą instalację Hermesa z kopii zapasowej obszaru roboczego?",
    renewCode:
      "Na stronie Ustawienia > Serwer odnów kod utraconej instalacji i wpisz go tutaj. Kod wskazuje właściwy obszar roboczy.",
    backupFile: "Podaj pełną ścieżkę do pliku .age z kopią zapasową właściciela na tym komputerze.",
    invalidFile: "Podaj pełną ścieżkę do istniejącego pliku .age.",
    installation: "Skopiuj ID utraconej instalacji ze strony Ustawienia > Serwer i wpisz je tutaj.",
    invalidInstallation: "Podaj całe ID instalacji, razem z łącznikami.",
    restoring: "Przywracanie wybranej instalacji Hermesa",
    restoreFailed:
      "Nie udało się przywrócić tej instalacji. Sprawdź kopię zapasową, obszar roboczy i ID instalacji. Żeby przywrócić inną, użyj nowej nazwy.",
    incomplete:
      "W tym folderze są już dane. Żeby przywrócić kopię zapasową, zacznij od nowa z nieużywaną nazwą.",
    retry:
      "Ta instalacja czeka na sparowanie. Otwórz instalator, użyj tej samej nazwy i tego samego adresu obszaru roboczego, a na stronie Ustawienia > Serwer odnów kod tej instalacji.",
    foreign: "Ta nazwa należy do innego obszaru roboczego. Wybierz nową.",
    busy: "Trwa już parowanie albo konserwacja tej instalacji Hermesa. Poczekaj, aż się skończy.",
    protected:
      "W tym folderze są osobne instalacje Hermesa. Usuń Novogent bez usuwania jego danych.",
    options:
      "To połączenie można konserwować bez aktualizowania Hermesa i usuwania jego danych. Pomiń --hermes i --purge.",
    missing:
      "Nie znaleziono sparowanej instalacji o tej nazwie. Sprawdź nazwę albo sparuj Hermesa ponownie.",
    incompatible:
      "Ta instalacja wymaga Hermesa {{min}} lub nowszego i jego klienta gateway. Sprawdź wersję zainstalowaną na tym komputerze.",
    working:
      "Nie udało się potwierdzić, że Boty nie pracują. Sprawdź Hermesa i poczekaj, aż skończą się trwające zadania.",
    older:
      "Ten pakiet jest starszy niż zainstalowana wersja. Użyj polecenia rollback z tą samą nazwą instalacji.",
    affected: "Ta zmiana obejmie w instalacji {{name}} następujące Boty: {{bots}}.",
    maintained:
      "Instalacja {{name}} znów jest połączona z obszarem roboczym, w wersji Novogent {{version}}.",
    removed:
      "Usunięto usługę połączenia i zainstalowane wersje. Folder Hermesa, sparowanie i obszar roboczy pozostają nienaruszone.",
    maintenanceFailed:
      "Konserwacja się nie powiodła. Zanim spróbujesz ponownie, sprawdź pliki tej instalacji i połączenie z obszarem roboczym.",
    recovered: "Przywrócono poprzednią wersję. Żeby ponowić zmianę, uruchom polecenie jeszcze raz.",
    recoveryFailed:
      "Nie udało się dokończyć odzyskiwania. Sprawdź Hermesa i połączenie z obszarem roboczym, a potem uruchom polecenie repair z tą samą nazwą.",
    unavailable: "Na tym komputerze nie można uruchomić usługi działającej w tle.",
    pairing: "Sprawdzanie obszaru roboczego i instalacji Hermesa",
    failed:
      "Nie udało się potwierdzić połączenia. Sprawdź adres i poproś właściciela obszaru roboczego o nowy kod.",
    done: "Hermes jest sparowany. Wynik kontroli dostępu znajdziesz na stronie Ustawienia > Serwer.",
  },
  help: {
    companion: "Łączy osobną instalację Hermesa z istniejącym obszarem roboczym",
    usage: "Użycie: novogent <command> [opcje]",
    onboard: "Instaluje Novogent na tym komputerze albo uruchamia instalację ponownie",
    doctor: "Sprawdza ten komputer, jego Hermesa i instalację, niczego nie zmieniając",
    repair: "Odnajduje Hermesa na nowo i usuwa to, co blokuje połączenie z nim",
    status: "Pokazuje instalację i to, czy odpowiada",
    control: "Uruchamia, zatrzymuje albo uruchamia ponownie serwer (i jego tunel)",
    logs: "Pokazuje logi serwera; z -f na bieżąco, z --tunnel logi tunelu",
    update:
      "Instaluje tę wersję i uruchamia ją ponownie; najpierw aktualizuje Hermesa, jeśli ta wersja tego wymaga albo podasz --hermes",
    updateCheck:
      "Sprawdza aktualizację na kopii danych i mówi, co by zrobiła; działająca wersja pozostaje bez zmian",
    rollback: "Wraca do wersji zainstalowanej przed obecną",
    connect: "Zmienia sposób dostępu do aplikacji Novogent",
    quick: "Otwiera tymczasowy adres publiczny bez konta Cloudflare, do naciśnięcia Ctrl+C",
    serve: "Uruchamia serwer w tym terminalu (tego polecenia używa usługa)",
    uninstall: "Usuwa usługi i zainstalowane wersje; z --purge także dane",
    backup: "Tworzy teraz kopię zapasową całej instalacji, taką jak według harmonogramu",
    restore: "Zastępuje dane tej instalacji kopią zapasową; pyta o jej klucz odzyskiwania",
    options: "Opcje:",
    home: "Folder instalacji (domyślnie ~/.novogent)",
    lang: "Język tych komunikatów",
    yes: "O nic nie pyta i przyjmuje domyślne odpowiedzi",
    access: "Sposób dostępu do aplikacji Novogent, bez pytania",
    memory:
      "Przygotowanie Honcho w Dockerze na potrzeby pamięci albo pominięcie tego kroku, bez pytania",
  },
  system: {
    title: "Ten komputer",
    checking: "Sprawdzanie komputera",
    checked: "Komputer sprawdzony",
    lowMemory:
      "Ten komputer ma mniej niż 2 GB pamięci RAM. Boty mogą działać wolno albo się zatrzymywać.",
    lowDisk: "Na dysku jest mniej niż 5 GB wolnego miejsca.",
    inContainer:
      "To wygląda na kontener. W kontenerze prościej użyć obrazu Novogent (deploy/docker).",
  },
  node: {
    looking: "Szukanie Node dla serwera Novogent",
    hermes: "Node {{version}} z Hermesa",
    system: "Node {{version}} na tym komputerze ({{path}})",
    installing: "Instalowanie Node przez Hermesa",
    installFailed: "Hermes nie mógł zainstalować swojego Node (kod wyjścia {{code}}).",
    missing:
      "Ani Hermes, ani ten komputer nie ma Node {{min}} lub nowszego, a Hermes nie mógł go zainstalować.",
  },
  report: {
    os: "{{name}} ({{arch}})",
    memory: "Pamięć RAM: wolne {{free}} GB z {{total}} GB",
    disk: "Dysk: wolne {{free}} GB",
    service: "Usługi w tle: {{manager}}",
    serviceNone:
      "Brak menedżera usług w tle; Novogent działa tylko, dopóki jest otwarty w terminalu",
    linger:
      "Usługi użytkownika {{user}} zatrzymują się po wylogowaniu. Żeby Novogent działał dalej, uruchom jeden raz: sudo loginctl enable-linger {{user}}",
    container: "Działa w kontenerze",
    root: "Działa jako root. Dla Botów bezpieczniejsze jest zwykłe konto użytkownika.",
    tools: "Znaleziono: {{tools}}",
    hermesNone: "Na tym komputerze nie ma Hermesa",
    hermesBroken: "nie działa: {{error}}",
    hermesMethod: "zainstalowany przez {{method}} w {{dir}}",
    hermesOld: "starszy niż {{min}}, czyli najstarszy Hermes, z którym działa Novogent",
    hermesNoClient: "ten Hermes nie ma klienta gateway dla Node; zaktualizuj go",
    hermesDesktop: "Zainstalowana jest aplikacja Hermesa na komputer: {{path}}",
    hermesContainer: "Działa kontener z Hermesem: {{name}}",
    homeMissing: "{{path}} jeszcze nie istnieje",
    home: "{{path}}",
    homeProfiles_one: "{{count}} agent: {{names}}",
    homeProfiles_few: "{{count}} agentów: {{names}}",
    homeProfiles_many: "{{count}} agentów: {{names}}",
    homeProfiles_other: "{{count}} agenta: {{names}}",
    homeModel: "Model: {{model}} ({{provider}})",
    homeNoModel: "Nie wybrano jeszcze modelu",
    homeGatewayUp: "Gateway działa (v{{version}})",
    homeGatewayDown: "Gateway nie działa",
    homePluginOn: "Wtyczka Novogent jest włączona ({{target}})",
    homePluginOff: "Wtyczka Novogent jest podłączona, ale wyłączona ({{target}})",
    homeBotMode: "Są tu już Boty z aplikacji Novogent",
  },
  hermes: {
    title: "Hermes",
    looking: "Szukanie Hermesa",
    shared:
      "Zatrzymano, bo zmiana Hermesa mogłaby przerwać pracę w innych instalacjach: {{names}}. Zanim go zaktualizujesz albo naprawisz, sprawdź, które instalacje z niego korzystają.",
    unknown: "nierozpoznana lokalna instalacja",
    found_one: "Znaleziono {{count}} instalację Hermesa",
    found_few: "Znaleziono {{count}} instalacje Hermesa",
    found_many: "Znaleziono {{count}} instalacji Hermesa",
    found_other: "Znaleziono {{count}} instalacji Hermesa",
    oldQuestion: "Hermes {{version}} jest starszy niż {{min}}. Co zrobić?",
    update: "Zaktualizuj tego Hermesa",
    install: "Zainstaluj nowego Hermesa oficjalnym instalatorem",
    stop: "Zatrzymaj w tym miejscu",
    stopHint: "Zainstaluj Hermesa samodzielnie, a potem spróbuj ponownie",
    missingQuestion:
      "Na tym komputerze nie ma Hermesa, z którego Novogent może korzystać. Zainstalować go teraz?",
    namedBroken:
      "Hermes wybrany dla aplikacji Novogent nie działa ({{bin}}: {{problem}}). Niczego nie zmieniono. Napraw go albo wybierz innego, a potem spróbuj ponownie.",
    namedNoClient:
      "Hermes wybrany dla aplikacji Novogent ({{bin}}) nie ma potrzebnego klienta gateway. Niczego nie zmieniono. Zaktualizuj go albo wybierz innego, a potem spróbuj ponownie.",
    stopped: "Zatrzymano. Zainstaluj Hermesa ({{url}}), a potem ponownie uruchom novogent onboard.",
    stopped_app:
      "Zatrzymano. Zainstaluj Hermesa ({{url}}), a potem ponownie zainstaluj Novogent na tym komputerze.",
    updating: "Aktualizowanie Hermesa jego własnym aktualizatorem",
    updateFailed: "Aktualizacja Hermesa zakończyła się kodem {{code}}.",
    installing: "Uruchamianie instalatora Hermesa ({{url}})",
    installFailed: "Instalator Hermesa zakończył się kodem {{code}}.",
    installed: "Zainstalowano Hermesa",
    notSettled:
      "Mimo instalacji i aktualizacji nadal nie ma Hermesa, z którego Novogent może korzystać. Sprawdź przyczynę poleceniem novogent doctor.",
    notSettled_app:
      "Mimo instalacji i aktualizacji nadal nie ma Hermesa, z którego Novogent może korzystać. Wybierz w menu: Novogent na tym komputerze > Sprawdź ten komputer.",
    preparing: "Przygotowywanie Hermesa dla obszaru roboczego",
    prepared: "Hermes gotowy",
  },
  home: {
    title: "Foldery Hermesa",
    question: "Gdzie mają mieszkać Boty z tego obszaru roboczego?",
    separate: "W osobnym folderze Hermesa (zalecane)",
    separateHint: "{{path}}; twój Hermes pozostanie bez zmian",
    existing: "W twoim Hermesie",
    existingHint_one: "{{path}}; {{count}} agent stanie się Botem",
    existingHint_few: "{{path}}; {{count}} agentów stanie się Botami",
    existingHint_many: "{{path}}; {{count}} agentów stanie się Botami",
    existingHint_other: "{{path}}; {{count}} agenta stanie się Botami",
    existingNew: "{{path}}, powstanie teraz",
    sharedGateway: "Gateway twojego Hermesa działa, więc Novogent też z niego skorzysta.",
  },
  workspace: {
    question: "Folder na pliki i projekty Botów",
    absolute: "Podaj pełną ścieżkę: zaczynającą się od /, a w systemie Windows od litery dysku.",
    inRepository:
      "{{repository}} to repozytorium git. Boty, które w nim pracują, uznałyby je za swój projekt.",
  },
  port: {
    invalid: "{{port}} nie jest numerem portu (od 1 do 65535).",
    moved: "Port {{from}} jest zajęty, więc Novogent użyje portu {{to}}.",
    busy: "Portu {{port}} używa inny program.",
  },
  access: {
    question: "Skąd będzie można łączyć się z aplikacją Novogent?",
    addressUsed: "Tego adresu używa inny obszar roboczy. Wybierz inną nazwę hosta.",
    invalidHostname: "Podaj nazwę hosta, na przykład novogent.example.com, bez https://.",
    local: {
      label: "Tylko ten komputer",
      hint: "http://localhost; dostęp z innych miejsc dodasz w każdej chwili na stronie Ustawienia > Dostęp zdalny albo poleceniem novogent connect",
      hint_app:
        "http://localhost; dostęp z innych miejsc dodasz w każdej chwili w menu Novogent na tym komputerze",
    },
    lan: {
      label: "Sieć lokalna",
      hint: "Telefony w tej samej sieci otwierają {{address}}",
      none: "Ten komputer nie ma adresu w sieci lokalnej.",
      passkeys:
        "Przeglądarki pozwalają na klucze dostępu i powiadomienia tylko przez HTTPS albo na localhost. Pod adresem w sieci lokalnej zaloguj się hasłem.",
    },
    cloudflare: {
      label: "Cloudflare Tunnel (zalecany przy dostępie z zewnątrz)",
      hint: "Stały adres https w twojej domenie, bez otwartego portu; wymaga konta Cloudflare z tą domeną",
      hostname: "Adres w twojej domenie",
      downloading: "Pobieranie cloudflared",
      downloaded: "Pobrano cloudflared",
      needsLogin:
        "Logowanie do Cloudflare wymaga przeglądarki. Uruchom novogent connect w terminalu albo wybierz sposób z tokenem (cloudflare-token).",
      loginNote:
        "W przeglądarce otworzy się strona Cloudflare: zaloguj się, wybierz domenę i zatwierdź. Jeśli przeglądarka się nie otworzy, użyj linku, który wypisze cloudflared.",
      loginFailed: "Nie dokończono logowania do Cloudflare.",
      downloadFailed: "Nie udało się pobrać cloudflared.",
      creating: "Konfigurowanie tunelu",
      tunnelFailed: "Nie udało się skonfigurować tunelu.",
      routing: "Kierowanie adresu do tunelu",
      recordExists: "{{host}} już dokądś prowadzi. Skierować ten adres do tego tunelu?",
      routeFailed: "Nie udało się utworzyć rekordu DNS.",
    },
    cloudflareToken: {
      label: "Cloudflare Tunnel z tokenem",
      hint: "Utwórz tunel w panelu Cloudflare i wklej jego token; przeglądarka nie jest tu potrzebna",
      steps:
        "1. W panelu Cloudflare: Zero Trust > Networks > Tunnels > Create a tunnel (Cloudflared).\n2. Dodaj publiczną nazwę hosta (Public Hostname) i ustaw jej usługę na {{service}}\n3. Skopiuj token z pokazanego tam polecenia instalacji (długi tekst po --token).",
      token: "Token tunelu",
      invalid: "To nie wygląda na token tunelu.",
    },
    tailscale: {
      label: "Tailscale (sieć prywatna)",
      ready: "Twoje urządzenia w sieci tailnet otwierają https://{{name}}",
      stopped: "Tailscale jest zainstalowany, ale niepołączony. Najpierw uruchom tailscale up.",
      missing: "Tailscale nie jest zainstalowany (tailscale.com/download).",
      serving: "Włączanie adresu w sieci tailnet",
      serveFailed:
        "Polecenie tailscale serve nie powiodło się. Być może trzeba włączyć HTTPS dla sieci tailnet w konsoli administracyjnej Tailscale, a bez sudo Tailscale wymaga jednorazowo: sudo tailscale set --operator=$USER",
    },
    proxy: {
      address:
        "Adres IP komputera z proxy (tylko od niego Novogent przyjmuje informację, kto się łączy)",
      invalidAddress: "Podaj adres IP, na przykład 192.168.1.10.",
      label: "Własna domena i reverse proxy",
      hint: "Caddy, nginx, Traefik albo inne proxy przed tym komputerem",
      url: "Adres, pod którym będzie się otwierać Novogent",
      invalid: "Podaj pełny adres, na przykład https://novogent.example.com.",
      remote:
        "Czy proxy działa na innym komputerze? Wtedy Novogent będzie przyjmować połączenia z sieci, a nie tylko z tego komputera.",
      snippet: "Ustawienia proxy (zapisane też w {{folder}})",
    },
  },
  app: {
    installing: "Instalowanie aplikacji Novogent",
    installed: "Zainstalowano Novogent {{folder}}",
  },
  plugin: {
    enabling: "Włączanie wtyczki Novogent w Hermesie",
    enabled: "Wtyczka włączona",
    keptFolder: "Folder wtyczki pozostał bez zmian",
    keptFolderNote:
      "Hermes ma już własny folder plugins/novogent, więc pozostał on bez zmian. Żeby używać wtyczki z tej wersji, usuń ten folder i powtórz operację.",
    reloading: "Wczytywanie nowej wtyczki do Hermesa",
    reloaded_one: "Hermes używa nowej wtyczki dla {{count}} Bota",
    reloaded_few: "Hermes używa nowej wtyczki dla {{count}} Botów",
    reloaded_many: "Hermes używa nowej wtyczki dla {{count}} Botów",
    reloaded_other: "Hermes używa nowej wtyczki dla {{count}} Bota",
    noGateway: "Gateway Hermesa nie działa; wczyta nową wtyczkę po uruchomieniu",
    notReloaded: "Hermes nadal ma poprzednią wtyczkę",
    reloadFailed:
      "Do ponownego uruchomienia gatewaya (hermes gateway restart) Hermes używa poprzedniej wtyczki. Dotyczy to Botów: {{bots}}.",
    reloadFailed_app:
      "Do ponownego uruchomienia gatewaya, na przykład razem z tym komputerem, Hermes używa poprzedniej wtyczki. Dotyczy to Botów: {{bots}}.",
  },
  gateway: {
    installing: "Konfigurowanie gatewaya Hermesa jako usługi",
    installed: "Usługa gatewaya Hermesa gotowa",
    failed:
      "Nie udało się skonfigurować usługi gatewaya Hermesa; serwer Novogent uruchomi gateway, gdy będzie potrzebny",
    stopping: "Zatrzymywanie gatewaya Hermesa dla Botów Novogent",
    stopped: "Zatrzymano gateway Hermesa",
    notStopped: "Gateway Hermesa się nie zatrzymał; jego Boty pracują, dopóki działa",
    checking: "Sprawdzanie połączenia z Hermesem",
    reachable: "Novogent ma połączenie z Hermesem",
    unreachable: "Novogent nie ma połączenia z Hermesem",
    reasonTitle: "Odpowiedź Hermesa",
    repairLater:
      "Boty nie mogą odpowiadać, dopóki Novogent nie połączy się z Hermesem. Gdy usuniesz powyższą przyczynę, polecenie novogent repair sprawdzi i naprawi połączenie.",
    repairLater_app:
      "Boty nie mogą odpowiadać, dopóki Novogent nie połączy się z Hermesem. Gdy usuniesz powyższą przyczynę, wybierz w menu: Novogent na tym komputerze > Napraw połączenie z Hermesem.",
  },
  service: {
    installing: "Konfigurowanie usługi w tle",
    installed: "Usługa gotowa ({{manager}})",
    starting: "Uruchamianie aplikacji Novogent",
    started: "Novogent działa",
    unavailable: "Ten komputer nie ma menedżera usług w tle; uruchom Novogent samodzielnie.",
    linger:
      "Usługi użytkownika {{user}} zatrzymują się po wylogowaniu. Żeby Novogent działał dalej, uruchom jeden raz: sudo loginctl enable-linger {{user}}",
    lingerOn: "Novogent będzie działać także po wylogowaniu",
    runYourself: "Uruchom Novogent poleceniem",
  },
  health: {
    waiting: "Czekanie na odpowiedź serwera",
    up: "Serwer odpowiada (v{{version}})",
    timeout: "Serwer nie odpowiedział w ciągu 90 sekund",
    failed: "Novogent się nie uruchomił.",
    logsTitle: "Przyczynę pokaże",
  },
  done: {
    title: "Novogent jest gotowy",
    open: "Otwórz {{url}}",
    addresses: "Odpowiada też pod adresami:",
    ownerLink:
      "Załóż konto właściciela obszaru roboczego pod tym linkiem; zawiera on kod konfiguracji:",
    ownerCode: "Kod konfiguracji, jeśli wpiszesz adres samodzielnie: {{code}}",
    model: "Potem aplikacja poprosi o konto modelu, a pierwszy Bot będzie czekać na czacie.",
    connectLater: "Żeby łączyć się z telefonu albo z innego miejsca: novogent connect",
    outro: "Gotowe.",
  },
  onboard: {
    title: "Novogent {{version}}",
    again:
      "Novogent {{version}} jest już zainstalowany w {{home}}. Ponowna instalacja zachowa dane obszaru roboczego i zmieni tylko to, co wybierzesz.",
    applying: "Instalowanie",
    stopped: "Instalację zatrzymano.",
  },
  doctor: {
    title: "Sprawdzanie aplikacji Novogent",
    noInstall: "Novogent nie jest jeszcze zainstalowany w {{home}} (novogent onboard).",
    noInstall_app: "Novogent nie jest jeszcze zainstalowany w {{home}}.",
    done: "Sprawdzanie ukończone; niczego nie zmieniono.",
  },
  status: {
    title: "Instalacja",
    version: "Wersja {{version}} ({{root}})",
    address: "Adres: {{url}}",
    access: "Sposób dostępu: {{kind}}",
    workspace: "Folder roboczy: {{path}}",
    hermes: "Hermes: {{bin}}, folder {{home}}",
    server: "Usługa serwera: {{state}}",
    tunnel: "Usługa tunelu: {{state}}",
    noService: "Brak usługi w tle; uruchamianie ręczne",
    up: "Odpowiada (v{{version}})",
    down: "Nie odpowiada",
    ownerLink: "Rejestracja właściciela (dopóki nie ma pierwszego konta): {{link}}",
    memory: "Pamięć (Honcho): {{url}}, {{state}}",
    memoryUp: "działa",
    memoryDown: "nie działa",
    memoryUnknown: "Docker nie odpowiada",
    kinds: {
      local: "tylko ten komputer",
      lan: "sieć lokalna",
      cloudflare: "Cloudflare Tunnel",
      "cloudflare-token": "Cloudflare Tunnel z tokenem",
      tailscale: "Tailscale",
      proxy: "własna domena i reverse proxy",
    },
  },
  manage: {
    notInstalled: "Novogent nie jest zainstalowany w {{home}} (novogent onboard).",
    notInstalled_app: "Novogent nie jest zainstalowany w {{home}}.",
    noService: "Ta instalacja nie ma usługi w tle; uruchom ją poleceniem novogent serve.",
    noService_app:
      "Ta instalacja działa bez usługi w tle, więc aplikacja nie może jej uruchamiać ani zatrzymywać.",
    started: "Uruchomiono",
    stopped: "Zatrzymano",
    restarted: "Uruchomiono ponownie",
    restartYourself:
      "Żeby używać nowej wersji, uruchom ponownie działające polecenie novogent serve.",
    restartYourself_app: "Żeby używać nowej wersji, uruchom Novogent ponownie tam, gdzie działa.",
  },
  memory: {
    ask: "Skonfigurować pamięć na tym komputerze? Novogent pobierze teraz w Dockerze usługę pamięci Honcho i uruchomi ją, gdy wybierzesz w aplikacji modele dla pamięci.",
    preparing: "Pobieranie Honcho dla pamięci (za pierwszym razem trwa to kilka minut)",
    prepared: "Pobrano Honcho dla pamięci",
    turnOn:
      "Żeby włączyć pamięć, wybierz w aplikacji jej modele na stronie Ustawienia > Pamięć, a potem naciśnij „Skonfiguruj pamięć”.",
    elsewhere:
      "Pamięć działa na Honcho. Novogent sam konfiguruje je w systemach Linux i macOS. Tutaj połącz własne Honcho w aplikacji, na stronie Ustawienia > Pamięć.",
    docker: {
      missing:
        "Pamięć działa na Honcho w Dockerze, a na tym komputerze go nie ma. Zainstaluj Dockera z Compose, a potem skonfiguruj pamięć w aplikacji, na stronie Ustawienia > Pamięć.",
      stopped:
        "Pamięć działa na Honcho w Dockerze, a Docker nie jest uruchomiony. Uruchom go, a potem skonfiguruj pamięć w aplikacji, na stronie Ustawienia > Pamięć.",
      denied:
        "Pamięć działa na Honcho w Dockerze, a Docker odmawia dostępu temu użytkownikowi. Dodaj użytkownika do grupy docker, a potem skonfiguruj pamięć w aplikacji, na stronie Ustawienia > Pamięć.",
    },
    problems: {
      unsupported: "Novogent sam konfiguruje Honcho dla pamięci tylko w systemach Linux i macOS.",
      noDocker: "Brakuje Dockera z Compose.",
      dockerStopped: "Docker nie jest uruchomiony.",
      dockerDenied: "Docker odmawia dostępu temu użytkownikowi.",
      portsBusy: "Porty potrzebne Honcho zajmuje inny program.",
      download:
        "Nie udało się pobrać Honcho dla pamięci. Spróbuj ponownie w aplikacji, na stronie Ustawienia > Pamięć.",
      start: "Honcho dla pamięci się nie uruchomiło.",
      timeout: "Honcho dla pamięci nie odpowiedziało na czas.",
      database: "Nie udało się odczytać albo zapisać bazy danych pamięci.",
    },
    failed:
      "Nie udało się przygotować Honcho dla pamięci. Spróbuj ponownie w aplikacji, na stronie Ustawienia > Pamięć.",
    updating: "Aktualizowanie Honcho dla pamięci",
    updated: "Honcho dla pamięci jest aktualne",
    updateFailed: "Nie zaktualizowano Honcho dla pamięci",
    updateFailedNote:
      "Honcho dla pamięci nadal działa w poprzedniej wersji. Sprawdź, czy Docker działa, i zaktualizuj ponownie.",
  },
  update: {
    title: "Aktualizowanie aplikacji Novogent",
    done: "Zaktualizowano.",
    same: "Novogent {{version}} działa już w tej kompilacji.",
    older:
      "Ten pakiet zawiera wersję {{version}}, starszą niż zainstalowana {{installed}}. Do wcześniejszej wersji wrócisz poleceniem novogent rollback.",
    older_app:
      "Ta aplikacja zawiera wersję {{version}}, starszą niż zainstalowana {{installed}}. Żeby wrócić do wcześniejszej wersji, wybierz w menu: Novogent na tym komputerze > Wróć do poprzedniej wersji.",
    busy: "Trwa tworzenie albo przywracanie kopii zapasowej. Zaktualizuj, gdy się skończy.",
    checkTitle: "Sprawdzanie aktualizacji do wersji {{version}}",
    checkInstalled: "Pakiety nowej wersji instalują się bez problemów",
    checkBefore: "Zanim zaktualizujesz",
    checkOneWay:
      "Ta aktualizacja nadaje Botom nowe identyfikatory, a gdy się powiedzie, polecenie novogent rollback już jej nie cofnie. Najpierw zrób kopię dysku tego komputera.",
    checkHermes: "Aktualizacja wprowadza też najnowszą wersję Hermesa, a tego nie można cofnąć.",
    checkUntried:
      "Ta próba nie pokaże, czy nowa wersja się uruchomi. Jeśli się nie uruchomi, aktualizacja przywróci obecną.",
    checkDone:
      "Aktualizacja przeszła pomyślnie na kopii twoich danych. Nic się nie zmieniło: Novogent {{version}} działał cały czas. Zainstalujesz ją poleceniem novogent update.",
    checkFailed:
      "W tym miejscu aktualizacja by się zatrzymała. Nic się nie zmieniło: Novogent {{version}} działał cały czas.",
    diskFilled:
      "Podczas zapisywania bazy danych pamięci zabrakło miejsca na dysku. Zwolnij trochę miejsca i zaktualizuj ponownie.",
    noRoom: "Aktualizacja wymaga {{needed}} wolnego miejsca na tym dysku, a jest {{free}}.",
    hermesNeeded:
      "Ta wersja wymaga Hermesa {{min}} lub nowszego, a zainstalowany jest {{version}}. Hermes zaktualizuje się, gdy nowa wersja zostanie sprawdzona na kopii twoich danych.",
    hermesOld:
      "Hermes ma nadal wersję {{version}}, a ta wersja Novogent wymaga {{min}} lub nowszej. Novogent pozostał bez zmian. Zaktualizuj Hermesa, a potem jeszcze raz Novogent.",
    hermesUntested:
      "Tej wersji Novogent nie sprawdzono jeszcze z Hermesem {{version}}; najnowszy sprawdzony to {{tested}}. Na stronie Ustawienia > Serwer zobaczysz, czy ma to wpływ na którąś funkcję.",
    stopping: "Zatrzymywanie serwera",
    stopped: "Zatrzymano serwer",
    saving: "Zapisywanie bieżącej bazy danych",
    saved: "Zapisano bazę danych w {{file}}",
    savingMemory: "Zapisywanie bazy danych pamięci",
    memorySaved: "Zapisano bazę danych pamięci w {{file}}",
    memoryNotSaved:
      "Nie udało się zapisać bazy danych pamięci, więc tym razem pamięć zostaje w obecnej wersji.",
    memoryKept:
      "Pamięć zostaje w obecnej wersji, bo nie udało się najpierw zapisać jej bazy danych.",
    trying: "Sprawdzanie zmian z nowej wersji na kopii bazy danych",
    tried_one: "{{count}} zmianę w bazie danych można wprowadzić bez problemów",
    tried_few: "{{count}} zmiany w bazie danych można wprowadzić bez problemów",
    tried_many: "{{count}} zmian w bazie danych można wprowadzić bez problemów",
    tried_other: "{{count}} zmiany w bazie danych można wprowadzić bez problemów",
    noChanges: "Ta wersja niczego nie zmienia w bazie danych",
    transferring: "Weryfikowanie tożsamości Botów i danych obszaru roboczego",
    transferred: "Zweryfikowano dane obszaru roboczego i powiązania Botów",
    incompatible:
      "Ta kompilacja nie może otworzyć wszystkich obszarów roboczych. Wybierz taką, która je obsługuje.",
    protected: "Ta instalacja zawiera inne obszary robocze. Odinstaluj ją bez usuwania ich danych.",
    savedTransfer:
      "Istnieje już poprzednia baza danych dla tej kompilacji. Zachowano jej pliki do odzyskiwania.",
    uncertain:
      "Części danych nie udało się zweryfikować. Użyj pierwotnej instalacji Hermesa, historii Botów i obszaru roboczego.",
    unverified: {
      home: "{{subject}} różni się od tego, z czym skonfigurowano tę instalację. Przywróć pierwotny folder Hermesa, link do wtyczki i folder roboczy, a potem zaktualizuj ponownie.",
      renamed:
        "Bot {{subject}} miał wcześniej inną nazwę, więc jego starszych rekordów nie da się odróżnić od rekordów innego Bota.",
      older:
        "{{subject}} pochodzi sprzed utworzenia Bota o tej nazwie, więc może należeć do wcześniejszego. Skopiowany lub przywrócony folder Hermesa też wygląda na nowszy niż jego rekordy.",
      history:
        "Działania zapisane dla Bota {{subject}} są w historii innego Bota, więc mogą należeć do niego.",
      folder: "{{subject}} to link. Umieść tam sam folder i zaktualizuj ponownie.",
      database: "Tej bazy danych nie zapisała żadna wydana wersja ({{subject}}).",
      record: "Nie udało się odczytać tego rekordu: {{subject}}.",
      changed: "Podczas aktualizacji zmieniono: {{subject}}. Zaktualizuj ponownie.",
    },
    deletedBots:
      "Rekordy i pliki usuniętych Botów zachowano pod ich własnymi identyfikatorami: {{names}}.",
    severalPeople:
      "Każda osoba ma teraz własne czaty. Dotychczasowe zostają u pierwszego właściciela, a pozostałe konta mogą rozmawiać z każdym Botem i zlecać mu pracę. Zmienisz to na stronie Ustawienia > Osoby.",
    unclaimed_one:
      "Nie wiadomo, kto ustawił {{count}} rutynę lub kartę, więc na razie może ona tylko czytać. Otwórz ją i zapisz, żeby działała w twoim imieniu.",
    unclaimed_few:
      "Nie wiadomo, kto ustawił {{count}} rutyny i karty, więc na razie mogą one tylko czytać. Otwórz i zapisz każdą z nich, żeby działały w twoim imieniu.",
    unclaimed_many:
      "Nie wiadomo, kto ustawił {{count}} rutyn i kart, więc na razie mogą one tylko czytać. Otwórz i zapisz każdą z nich, żeby działały w twoim imieniu.",
    unclaimed_other:
      "Nie wiadomo, kto ustawił {{count}} rutyny i karty, więc na razie mogą one tylko czytać. Otwórz i zapisz każdą z nich, żeby działały w twoim imieniu.",
    trialFailed: "Nie udało się wprowadzić zmian z nowej wersji na kopii bazy danych",
    stoppedBy: "Co zatrzymało aktualizację",
    unchanged: "Nic się nie zmieniło: Novogent {{version}} znów działa z tymi samymi danymi.",
    stillDown:
      "Nic się nie zmieniło, ale Novogent {{version}} nie odpowiada po ponownym uruchomieniu. Przyczynę pokaże polecenie novogent logs.",
    stillDown_app:
      "Nic się nie zmieniło, ale Novogent {{version}} nie odpowiada po ponownym uruchomieniu. Żeby poznać przyczynę, wybierz w menu: Novogent na tym komputerze > Logi serwera.",
    waiting: "Czekanie na odpowiedź wersji {{version}}",
    noAnswer: "Novogent {{version}} nie odpowiedział",
    didNotStart: "Novogent {{version}} się nie uruchomił.",
    serverOutput: "Ostatnie logi serwera:",
    reverting: "Powrót do wersji {{version}} z bazą danych sprzed aktualizacji",
    reverted:
      "Novogent {{version}} znów działa, z danymi sprzed aktualizacji. Aktualizacji nie wprowadzono.",
    revertFailed:
      "Novogent {{version}} też się nie uruchomił. Baza danych sprzed aktualizacji jest w {{file}}. Przyczynę pokaże polecenie novogent logs.",
    revertFailed_app:
      "Novogent {{version}} też się nie uruchomił. Baza danych sprzed aktualizacji jest w {{file}}. Żeby poznać przyczynę, wybierz w menu: Novogent na tym komputerze > Logi serwera.",
    cannotRevert:
      "Nie ma wcześniejszej wersji, do której można wrócić. Przyczynę pokaże polecenie novogent logs.",
    cannotRevert_app:
      "Nie ma wcześniejszej wersji, do której można wrócić. Żeby poznać przyczynę, wybierz w menu: Novogent na tym komputerze > Logi serwera.",
  },
  connect: {
    title: "Sposób dostępu do aplikacji Novogent",
    address: "Nowy adres",
    done: "Novogent jest dostępny pod adresem {{url}}.",
  },
  quick: {
    starting: "Otwieranie tymczasowego adresu",
    ready: "Tymczasowy adres (do naciśnięcia Ctrl+C)",
    temporary:
      "Każdy, kto zna ten adres, otworzy stronę logowania. Adres zmienia się przy każdym uruchomieniu; stały ustawisz poleceniem novogent connect.",
    closed: "Tymczasowy adres już nie działa.",
  },
  backup: {
    title: "Tworzenie kopii zapasowej aplikacji Novogent",
    off: "Kopie zapasowe nie mają jeszcze klucza odzyskiwania. Włącz je w aplikacji, na stronie Ustawienia > Kopie zapasowe; klucz pokaże się tylko raz.",
    steps: {
      hermes:
        "Kopiowanie Hermesa: wszystkie Boty, ich rozmowy, pamięć, umiejętności, rutyny i dane logowania",
      database: "Kopiowanie bazy danych i sekretów Novogent",
      memory: "Kopiowanie bazy danych pamięci",
      archive: "Szyfrowanie kopii kluczem odzyskiwania, razem z folderem roboczym",
      folder: "Kopiowanie do folderu kopii zapasowych",
      s3: "Przesyłanie do magazynu danych",
    },
    problems: {
      off: "Kopie zapasowe nie mają jeszcze klucza odzyskiwania.",
      notInstalled: "Novogent nie jest tu zainstalowany.",
      busy: "Trwa już tworzenie albo przywracanie innej kopii zapasowej.",
      hermes: "Hermes nie mógł utworzyć swojej kopii zapasowej.",
      database: "Nie udało się odczytać bazy danych Novogent.",
      archive: "Nie udało się zapisać pliku kopii zapasowej. Sprawdź wolne miejsce na dysku.",
    },
    done: "Utworzono kopię zapasową: {{file}} ({{size}})",
    missingMachines:
      "W tej kopii brakuje danych z co najmniej jednej instalacji Hermesa. Sprawdź połączenia na stronie Ustawienia > Serwer i utwórz kopię ponownie.",
    missingMemory: "W tej kopii nie ma bazy danych pamięci, bo jej Honcho nie działało.",
    missingHermesFiles: "Hermes pominął niektóre pliki w swojej części; reszta jest w kopii.",
    folderFailed: "Nie udało się skopiować do folderu kopii zapasowych.",
    s3Failed: "Nie udało się przesłać do magazynu danych.",
  },
  restore: {
    title: "Przywracanie kopii zapasowej",
    noFile: "Nie ma pliku {{file}}.",
    askKey: "Klucz odzyskiwania tej kopii",
    notAKey: "Klucz odzyskiwania zaczyna się od AGE-SECRET-KEY-PQ-1.",
    fetching: "Pobieranie kopii z magazynu danych",
    opening: "Otwieranie kopii zapasowej",
    opened: "Otwarto kopię zapasową, data utworzenia: {{date}}",
    wrongKey: "Ten klucz odzyskiwania nie otwiera tej kopii.",
    notABackup: "Ten plik nie jest kopią zapasową Novogent albo jest uszkodzony.",
    summaryTitle: "Zawartość kopii",
    summary: "Data utworzenia: {{date}}. Wersje: Novogent {{novogent}}, Hermes {{hermes}}.",
    summaryMemory: "Zawiera bazę danych pamięci.",
    summaryNoMemory: "Nie zawiera bazy danych pamięci.",
    undoPoint: "Tworzenie kopii tej instalacji, żeby można było cofnąć przywracanie",
    undoPointMade: "Kopia tej instalacji jest w {{file}}",
    stopping: "Zatrzymywanie aplikacji Novogent i jej Botów",
    steps: {
      hermes: "Przywracanie Hermesa: wszystkie Boty, ich rozmowy, pamięć i dane logowania",
      database: "Przywracanie bazy danych i sekretu Novogent",
      workspace: "Przywracanie folderu roboczego",
      memory: "Przywracanie bazy danych pamięci i uruchamianie Honcho",
    },
    hermesNote: "Hermes pominął niektóre pliki:",
    hermesRefused:
      "Hermes odrzucił kopię i niczego nie przywrócił. Ta instalacja pozostaje bez zmian.",
    unchanged: "Novogent znów działa tak jak wcześniej.",
    startYourself: "Uruchom Novogent ponownie: ta instalacja nie ma usługi, która to zrobi.",
    workspaceAside: "Poprzedni folder roboczy jest teraz tutaj: {{folder}}.",
    memoryFailed:
      "Nie udało się przywrócić Honcho dla pamięci: {{problem}} Boty nie mają dostępu do pamięci, dopóki nie zacznie działać.",
    done: "Przywrócono. Żeby to cofnąć, przywróć {{file}} z tym samym kluczem odzyskiwania.",
    failed: "Przywracanie zatrzymało się przed końcem.",
    undo: "Część kopii jest już na miejscu. Żeby wrócić do poprzedniego stanu, przywróć {{file}} z tym samym kluczem odzyskiwania.",
  },
  rollback: {
    incompatible:
      "Ta wersja nie odczyta ID Botów z obszaru roboczego. Przywróć wcześniejszą wersję razem z jej własną bazą danych i folderami roboczymi.",
    none: "Nie ma wcześniejszej wersji, do której można wrócić.",
    done: "Przywrócono wersję {{folder}}.",
  },
  repair: {
    title: "Naprawianie połączenia aplikacji Novogent z Hermesem",
    noVersion:
      "W tej instalacji nie ma wersji, którą można naprawić. Żeby zainstalować ją ponownie, uruchom novogent onboard.",
    noVersion_app:
      "W tej instalacji nie ma wersji, którą można naprawić. Żeby zainstalować ją ponownie, wybierz w menu: Novogent na tym komputerze > Uruchom instalację ponownie.",
    moved: "Novogent uruchamia teraz Hermesa z {{to}} (wcześniej z {{from}})",
    gateway: "Aktualizowanie usługi gatewaya Hermesa",
    gatewayStarted: "Usługa gatewaya Hermesa jest aktualna i działa",
    gatewayFailed: "Usługa gatewaya Hermesa się nie uruchomiła",
    noGatewayService:
      "W tym folderze Hermesa nie ma usługi gatewaya; gateway uruchamia serwer Novogent",
    done: "Naprawiono: Novogent ma połączenie z Hermesem.",
    notDone:
      "Novogent nadal nie ma połączenia z Hermesem; przyczynę podaje odpowiedź Hermesa powyżej.",
    stopped: "Naprawę zatrzymano.",
  },
  uninstall: {
    purgeQuestion:
      "Usunąć {{home}} razem z bazą danych obszaru roboczego, jego sekretem i folderem Hermesa, którego używa Novogent? Tego nie można cofnąć.",
    keptData:
      "Usunięto. Dane obszaru roboczego pozostają w {{home}}; novogent onboard znajdzie je ponownie.",
    keptData_app:
      "Usunięto. Dane obszaru roboczego pozostają w {{home}}; po ponownej instalacji na tym komputerze Novogent je znajdzie.",
    purged: "Usunięto razem ze wszystkimi danymi.",
  },
};
