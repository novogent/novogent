import type { Catalog } from "../en";

export const installer: Catalog["installer"] = {
  common: {
    yes: "evet",
    no: "hayır",
    cancelled:
      "Durduruldu. Biten adımlar olduğu gibi kalır; devam etmek için komutu yeniden çalıştır.",
    needsAnswer:
      '"{{question}}" sorusunun cevabı yok. Komutu bir terminalde çalıştır ya da cevabı seçenek olarak ver (novogent help).',
  },
  companion: {
    title: "Hermes’i mevcut bir çalışma alanına bağla",
    origin:
      "Çalışma alanının HTTPS adresini gir. Sunucu bu bilgisayardaysa http://127.0.0.1 ve sunucu bağlantı noktasını kullanabilirsin.",
    name: "Bu bilgisayarda Hermes kurulumu için bir ad gir. Aynı adı tekrar kullandığında aynı kurulum bağlanır.",
    invalidName:
      "1–32 küçük İngilizce harf, rakam veya kısa çizgi kullan. Harf veya rakamla başla.",
    invalidOrigin: "Yalnızca çalışma alanı adresini gir. Uzaktan bağlantı için HTTPS gerekir.",
    secret:
      "Çalışma alanının Ayarlar > Sunucu ekranından tek kullanımlık eşleştirme kodunu alıp buraya gir.",
    code: "Eşleştirme kodunu tam olarak gir.",
    restore:
      "Kayıp bir Hermes kurulumunu çalışma alanı yedeğinden bu bilgisayara geri yüklemek ister misin?",
    renewCode:
      "Ayarlar > Sunucu ekranında kayıp kurulumun kodunu yenile ve buraya gir. Kod hangi çalışma alanına bağlanacağını belirler.",
    backupFile: "Çalışma alanı sahibinin bu bilgisayardaki .age yedek dosyasının tam yolunu gir.",
    invalidFile: "Bu bilgisayarda bulunan bir .age dosyasının tam yolunu gir.",
    installation: "Ayarlar > Sunucu ekranından kayıp kurulumun kimliğini kopyalayıp buraya gir.",
    invalidInstallation: "Kurulum kimliğini kısa çizgilerle birlikte eksiksiz gir.",
    restoring: "Seçilen Hermes kurulumu geri yükleniyor",
    restoreFailed:
      "Kurulum geri yüklenemedi. Yedeği, çalışma alanını ve kurulum kimliğini kontrol et. Başka bir kurulumu geri yüklemek için yeni bir ad seç.",
    incomplete:
      "Bu klasörde veri var. Yedeği geri yüklemek için kullanılmamış bir adla yeniden başla.",
    retry:
      "Bu kurulum eşleştirme bekliyor. Kurulum ekranında aynı adı ve çalışma alanı adresini kullan. Ayarlar > Sunucu ekranında bu kurulumun kodunu yenile.",
    foreign: "Bu ad başka bir çalışma alanına ait. Yeni bir ad seç.",
    busy: "Bu Hermes kurulumunda eşleştirme veya bakım sürüyor. İşlemin bitmesini bekle.",
    protected: "Bu klasörde ayrı Hermes kurulumları var. Novogent’i verilerini silmeden kaldır.",
    options:
      "Bu bağlantının bakımı için Hermes’i güncellemek veya verilerini silmek gerekmez. --hermes ve --purge seçeneklerini kaldır.",
    missing:
      "Bu adla eşleşmiş bir kurulum bulunamadı. Adı kontrol et veya Hermes’i tekrar eşleştir.",
    incompatible:
      "Bu kurulum için en az Hermes {{min}} ve ağ geçidi istemcisi gerekiyor. Bilgisayarda kurulu sürümü kontrol et.",
    working:
      "Bot’ların boşta olduğu doğrulanamadı. Hermes’i kontrol et ve devam eden işlerin bitmesini bekle.",
    older: "Bu paket kurulu sürümden eski. Aynı kurulum adıyla önceki sürüme dön.",
    affected: "{{name}} kurulumunda değişiklikten etkilenen Bot’lar ({{bots}}).",
    maintained: "{{name}}, Novogent {{version}} ile çalışma alanına yeniden bağlandı.",
    removed:
      "Bağlantı servisi ve kurulu sürümler kaldırıldı. Hermes klasörü, eşleştirme ve çalışma alanı korundu.",
    maintenanceFailed:
      "Bakım tamamlanamadı. Tekrar denemeden önce bu kurulumun dosyalarını ve çalışma alanı bağlantısını kontrol et.",
    recovered:
      "Önceki sürüm geri yüklendi. Değişikliği tekrar denemek için komutu yeniden çalıştır.",
    recoveryFailed:
      "Kurtarma tamamlanamadı. Hermes’i ve çalışma alanı bağlantısını kontrol edip aynı kurulum adıyla onarımı çalıştır.",
    unavailable: "Bu bilgisayarda arka plan hizmeti kurulamıyor.",
    pairing: "Çalışma alanı ve Hermes kimlikleri doğrulanıyor",
    failed:
      "Bağlantı doğrulanamadı. Adresi kontrol et ve çalışma alanı sahibinden yeni bir kod al.",
    done: "Hermes eşleşti. Erişim kontrollerinin durumunu Ayarlar > Sunucu ekranında görebilirsin.",
  },
  help: {
    companion: "Ayrı bir Hermes kurulumunu mevcut bir çalışma alanına bağlar",
    usage: "Kullanım: novogent <komut> [seçenekler]",
    onboard: "Novogent’i bu makineye kurar ya da kurulumu yeniden çalıştırır",
    doctor: "Bu makineyi, Hermes’i ve kurulumu hiçbir şeyi değiştirmeden denetler",
    repair: "Hermes’i yeniden bulur ve Novogent’in ona ulaşmasını engelleyeni onarır",
    status: "Kurulumu ve cevap verip vermediğini gösterir",
    control: "Sunucuyu (ve tünelini) başlatır, durdurur ya da yeniden başlatır",
    logs: "Sunucunun çıktısını gösterir; -f izlemeye devam eder, --tunnel tünelinkini gösterir",
    update:
      "Bu sürümü kurar ve yeniden başlatır; bu sürüm istiyorsa ya da --hermes ile önce Hermes’i günceller",
    updateCheck:
      "Güncellemeyi verilerin bir kopyasında dener ve ne yapacağını söyler; çalışan sürüm olduğu gibi kalır",
    rollback: "Bundan önce kurulan sürüme geri döner",
    connect: "İnsanların Novogent’e nasıl ulaşacağını değiştirir",
    quick: "Cloudflare hesabı olmadan, Ctrl+C’ye kadar geçici bir genel adres açar",
    serve: "Sunucuyu bu terminalde çalıştırır (servis bunu çalıştırır)",
    backup: "Kurulumun tamamını zamanlanmış yedek gibi şimdi yedekler",
    restore: "Bir yedeği bu kurulumun verilerinin yerine koyar; kurtarma anahtarını sorar",
    uninstall: "Servisleri ve kurulu sürümleri kaldırır; --purge verileri de siler",
    options: "Seçenekler:",
    home: "Kurulumun klasörü (varsayılan ~/.novogent)",
    lang: "Bu mesajların dili",
    yes: "Hiçbir şey sormaz, her sorunun varsayılanını alır",
    access: "İnsanların Novogent’e nasıl ulaşacağı, sormadan",
    memory: "Belleğin Honcho’sunu Docker’da hazırla ya da hazırlama, sormadan",
  },
  system: {
    title: "Bu makine",
    checking: "Bu makine denetleniyor",
    checked: "Makine denetlendi",
    lowMemory: "Bu makinenin belleği 2 GB’tan az. Bot’lar yavaş çalışabilir ya da durabilir.",
    lowDisk: "Diskte 5 GB’tan az boş yer var.",
    inContainer:
      "Burası bir konteyner gibi görünüyor. Konteynerde Novogent imajı (deploy/docker) daha kolay yoldur.",
  },
  node: {
    looking: "Novogent sunucusunu çalıştıracak Node aranıyor",
    hermes: "Hermes’in Node’u {{version}}",
    system: "Bu bilgisayardaki Node {{version}} ({{path}})",
    installing: "Hermes’ten kendi Node’unu kurması isteniyor",
    installFailed: "Hermes Node’unu kuramadı (çıkış kodu {{code}}).",
    missing:
      "Ne Hermes’te ne bu bilgisayarda Node {{min}} ya da daha yenisi var; Hermes de kuramadı.",
  },
  report: {
    os: "{{name}} ({{arch}})",
    memory: "Bellek: {{total}} GB’ın {{free}} GB’ı boş",
    disk: "Disk: {{free}} GB boş",
    service: "Arka plan servisleri: {{manager}}",
    serviceNone: "Arka plan servis yöneticisi yok; Novogent yalnızca açık bir terminalde çalışır",
    linger:
      "{{user}} kullanıcısının servisleri oturum kapanınca durur. Novogent’in çalışmaya devam etmesi için bir kez çalıştır: sudo loginctl enable-linger {{user}}",
    container: "Bir konteynerin içinde çalışıyor",
    root: "root olarak çalışıyor. Bot’lar için normal bir kullanıcı hesabı daha güvenlidir.",
    tools: "Bulunanlar: {{tools}}",
    hermesNone: "Bu makinede Hermes yok",
    hermesWsl:
      "Bu bilgisayardaki Linux’un (WSL) içinde bir Hermes kurulu: {{path}}. Novogent’e Windows’un kendisinde kurulu bir Hermes gerekir. Ajanlarını taşımak için Linux’ta hermes backup çalıştır, Windows’a Hermes kurulunca oluşan dosyayla orada hermes import çalıştır.",
    hermesBroken: "çalışmıyor: {{error}}",
    hermesMethod: "{{method}} ile {{dir}} klasörüne kurulmuş",
    hermesOld: "Novogent’in çalıştığı en eski Hermes olan {{min}} sürümünden eski",
    hermesNoClient: "bu Hermes’te Node için gateway istemcisi yok; onu güncelle",
    hermesDesktop: "Hermes’in masaüstü uygulaması kurulu: {{path}}",
    hermesContainer: "Bir Hermes konteyneri çalışıyor: {{name}}",
    homeMissing: "{{path}} henüz yok",
    home: "{{path}}",
    homeProfiles_one: "{{count}} ajan: {{names}}",
    homeProfiles_other: "{{count}} ajan: {{names}}",
    homeModel: "Model: {{model}} ({{provider}})",
    homeNoModel: "Henüz model seçilmemiş",
    homeGatewayUp: "Gateway çalışıyor (v{{version}})",
    homeGatewayDown: "Gateway çalışmıyor",
    homePluginOn: "Novogent eklentisi açık ({{target}})",
    homePluginOff: "Novogent eklentisi bağlı ama kapalı ({{target}})",
    homeBotMode: "Novogent’in Bot’larını zaten barındırıyor",
  },
  hermes: {
    title: "Hermes",
    looking: "Hermes aranıyor",
    shared:
      "Hermes değişikliği şu kurulumlarda işleri kesintiye uğratabileceği için işlem durduruldu ({{names}}). Güncelleme veya onarımdan önce hangi kurulumların aynı Hermes’i kullandığını kontrol et.",
    unknown: "tanımlanamayan bir yerel kurulum",
    found_one: "{{count}} Hermes bulundu",
    found_other: "{{count}} Hermes kurulumu bulundu",
    oldQuestion: "Hermes {{version}}, {{min}} sürümünden eski. Ne yapılsın?",
    update: "Bu Hermes’i güncelle",
    install: "Resmi kurucusuyla yeni bir Hermes kur",
    folder: "Başka bir klasörde",
    folderQuestion: "Hermes’in hangi klasörde?",
    folderEmpty: "Bu klasörde Hermes yok. İçinde Hermes’in config.yaml dosyası olan klasörü seç.",
    folderTaken: "Bu klasör bu bilgisayarda kurulu bir Novogent’e ait. Başka bir klasör seç.",
    folderNoProgram:
      "Bu klasörde Hermes’in ajanları var ama onları çalıştıran program yok. Başka bir klasör seç. Bu ajanları kullanmak için iptal edip yeniden başla, yeni bir Hermes kur ve Bot’ların nerede yaşayacağı sorulunca bu klasörü göster.",
    stop: "Burada dur",
    stopHint: "Hermes’i kendin kurup bunu yeniden çalıştır",
    missingQuestion: "Bu makinede Novogent’in kullanabileceği bir Hermes yok. Şimdi kurulsun mu?",
    namedBroken:
      "Novogent için seçilen Hermes çalışmıyor ({{bin}}: {{problem}}). Hiçbir şey değiştirilmedi. O Hermes’i onar ya da başkasını seç, sonra bunu yeniden çalıştır.",
    namedNoClient:
      "Novogent için seçilen Hermes’te ({{bin}}) Novogent’in kullandığı ağ geçidi istemcisi yok. Hiçbir şey değiştirilmedi. O Hermes’i güncelle ya da başkasını seç, sonra bunu yeniden çalıştır.",
    stopped:
      "Durduruldu. Hermes’i kur ({{url}}), sonra novogent onboard komutunu yeniden çalıştır.",
    stopped_app: "Durduruldu. Hermes’i kur ({{url}}), sonra Novogent’i bu bilgisayara yeniden kur.",
    updating: "Hermes kendi güncelleyicisiyle güncelleniyor",
    updateFailed: "Hermes güncellemesi {{code}} koduyla bitti.",
    installing: "Hermes kurucusu çalışıyor ({{url}})",
    installFailed: "Hermes kurucusu {{code}} koduyla bitti.",
    installerChanged:
      "İnen Hermes kurucusu Novogent’in beklediği dosya değil ({{url}}). Hiçbir şey çalıştırılmadı.",
    installerUnreachable:
      "Hermes kurucusu indirilemedi ({{url}}). Hiçbir şey çalıştırılmadı. Bu bilgisayarın internet bağlantısını kontrol et.",
    retry: "Yeniden dene",
    installed: "Hermes kuruldu",
    notSettled:
      "Kurulum ve güncellemeden sonra da Novogent’in kullanabileceği bir Hermes yok. novogent doctor ile bak.",
    notSettled_app:
      "Kurulum ve güncellemeden sonra da Novogent’in kullanabileceği bir Hermes yok. Menüde Bu bilgisayardaki Novogent altından Bu bilgisayarı denetle’ye bak.",
    preparing: "Çalışma alanının Hermes’i hazırlanıyor",
    prepared: "Hermes hazır",
  },
  home: {
    title: "Hermes klasörleri",
    question: "Bot’ların nerede yaşasın?",
    separate: "Kendilerine ait bir Hermes klasöründe (önerilen)",
    separateHint: "{{path}}; senin Hermes’in olduğu gibi kalır",
    existing: "Senin Hermes’inde",
    existingHint_one: "{{path}}; içindeki {{count}} ajan Bot olur",
    existingHint_other: "{{path}}; içindeki {{count}} ajan Bot olur",
    existingNew: "{{path}}, şimdi oluşturulur",
    folder: "Başka bir klasördeki Hermes’te",
    sharedGateway: "Senin Hermes’inin gateway’i çalışıyor; Novogent de onu kullanır.",
  },
  workspace: {
    question: "Çalışma klasörü (Bot’ların dosyaları ve projeleri)",
    absolute: "Tam bir yol ver: / ile, Windows’ta bir sürücü harfiyle başlayan.",
    inRepository:
      "{{repository}} bir git deposu. İçinde çalışan Bot’lar onu kendi projeleri sanar.",
  },
  port: {
    invalid: "{{port}} bir port numarası değil (1 ile 65535 arası).",
    moved: "{{from}} portu dolu; Novogent {{to}} portunu kullanır.",
    busy: "{{port}} portunu başka bir program kullanıyor.",
  },
  access: {
    question: "İnsanlar Novogent’e nasıl ulaşacak?",
    addressUsed: "Bu adresi başka bir çalışma alanı kullanıyor. Farklı bir sunucu adı seç.",
    invalidHostname: "novogent.ornek.com gibi bir alan adı ver, https:// olmadan.",
    local: {
      label: "Yalnızca bu bilgisayar",
      hint: "http://localhost; başka yerden ulaşma yolunu istediğin zaman Ayarlar, Uzaktan erişim altından ya da novogent connect ile ekle",
      hint_app:
        "http://localhost; başka yerden ulaşma yolunu istediğin zaman menüde Bu bilgisayardaki Novogent altından ekle",
    },
    lan: {
      label: "Yerel ağ",
      hint: "Aynı ağdaki telefonlar {{address}} adresini açar",
      none: "Bu makinenin yerel ağ adresi yok.",
      passkeys:
        "Tarayıcılar geçiş anahtarlarına ve bildirimlere yalnızca HTTPS’te ya da localhost’ta izin verir. Yerel ağ adresinde parolayla giriş yap.",
    },
    cloudflare: {
      label: "Cloudflare Tunnel (başka yerden ulaşmak için önerilen)",
      hint: "Alan adında sabit bir https adresi, açık port olmadan; alan adının bağlı olduğu bir Cloudflare hesabı gerekir",
      hostname: "Alan adındaki adres",
      downloading: "cloudflared indiriliyor",
      downloaded: "cloudflared indirildi",
      needsLogin:
        "Cloudflare girişi bir tarayıcı ister. novogent connect komutunu bir terminalde çalıştır ya da token yolunu (cloudflare-token) seç.",
      loginNote:
        "Tarayıcıda bir Cloudflare sayfası açılır: giriş yap, alan adını seç ve onayla. Tarayıcı açılmazsa cloudflared’ın yazdığı bağlantıyı aç.",
      loginFailed: "Cloudflare girişi tamamlanmadı.",
      downloadFailed: "cloudflared indirilemedi.",
      creating: "Tünel kuruluyor",
      tunnelFailed: "Tünel kurulamadı.",
      routing: "Adres tünele yönlendiriliyor",
      recordExists: "{{host}} zaten bir yeri gösteriyor. Bunun yerine bu tüneli göstersin mi?",
      routeFailed: "DNS kaydı oluşturulamadı.",
    },
    cloudflareToken: {
      label: "Token ile Cloudflare Tunnel",
      hint: "Tüneli Cloudflare panelinde oluşturup token’ını yapıştır; burada tarayıcı gerekmez",
      steps:
        "1. Cloudflare panelinde: Zero Trust > Networks > Tunnels > Create a tunnel (Cloudflared).\n2. Bir public hostname ekle ve servis olarak şunu gir: {{service}}\n3. Orada gösterilen kurulum komutundaki token’ı kopyala (--token sonrasındaki uzun metin).",
      token: "Tünel token’ı",
      invalid: "Bu bir tünel token’ına benzemiyor.",
    },
    tailscale: {
      label: "Tailscale (özel ağ)",
      ready: "Tailnet’teki cihazların https://{{name}} adresini açar",
      stopped: "Tailscale kurulu ama bağlı değil. Önce tailscale up çalıştır.",
      missing: "Tailscale kurulu değil (tailscale.com/download).",
      serving: "Tailnet adresi açılıyor",
      serveFailed:
        "tailscale serve başarısız oldu. Tailnet için HTTPS’in Tailscale yönetim panelinde açılması gerekebilir; sudo olmadan çalışması için Tailscale bir kez şunu ister: sudo tailscale set --operator=$USER",
    },
    proxy: {
      address:
        "Proxy bilgisayarının IP adresi (Novogent ziyaretçinin kim olduğunu yalnız ondan öğrenir)",
      invalidAddress: "192.168.1.10 gibi bir IP adresi ver.",
      label: "Kendi alan adım ve ters proxy",
      hint: "Bu makinenin önündeki Caddy, nginx, Traefik ya da başka bir proxy",
      url: "İnsanların açacağı adres",
      invalid: "https://novogent.ornek.com gibi tam bir adres ver.",
      remote:
        "Proxy başka bir makinede mi çalışıyor? Öyleyse Novogent yalnızca bu makinede değil, ağda dinler.",
      snippet: "Proxy ayarları ({{folder}} klasörüne de kaydedildi)",
    },
  },
  app: {
    installing: "Novogent kuruluyor",
    installed: "Novogent {{folder}} kuruldu",
  },
  plugin: {
    enabling: "Novogent’in Hermes eklentisi açılıyor",
    enabled: "Eklenti açık",
    keptFolder: "Eklenti klasörü olduğu gibi bırakıldı",
    keptFolderNote:
      "Hermes’te zaten kendine ait bir plugins/novogent klasörü var, olduğu gibi bırakıldı. Bu sürümün eklentisini kullanmak için onu kaldırıp bunu yeniden çalıştır.",
    reloading: "Yeni eklenti Hermes’e yükleniyor",
    reloaded_one: "Hermes yeni eklentiyi {{count}} Bot için çalıştırıyor",
    reloaded_other: "Hermes yeni eklentiyi {{count}} Bot için çalıştırıyor",
    noGateway: "Hermes’in gateway’i çalışmıyor; başladığında yeni eklentiyi yükler",
    notReloaded: "Hermes önceki eklentide kaldı",
    reloadFailed:
      "Hermes, gateway’i yeniden başlayana kadar {{bots}} için önceki eklentiyi kullanır (hermes gateway restart).",
    reloadFailed_app:
      "Hermes, gateway’i yeniden başlayana kadar {{bots}} için önceki eklentiyi kullanır; örneğin bu bilgisayar yeniden başladığında.",
  },
  gateway: {
    installing: "Hermes’in gateway’i servis olarak kuruluyor",
    installed: "Hermes gateway servisi hazır",
    failed:
      "Hermes gateway servisi kurulamadı; Novogent sunucusu gateway’i gerektiğinde kendisi başlatır",
    stopping: "Novogent Bot’larının Hermes gateway’i durduruluyor",
    stopped: "Hermes gateway durdu",
    notStopped: "Hermes gateway durmadı; Bot’ları o kapanana kadar çalışmaya devam eder",
    checking: "Novogent’in Hermes’e ulaştığı denetleniyor",
    reachable: "Novogent Hermes’e ulaşıyor",
    unreachable: "Novogent Hermes’e ulaşamıyor",
    reasonTitle: "Hermes’in söylediği",
    repairLater:
      "Novogent Hermes’e ulaşana kadar Bot’lar yanıt veremez. Yukarıdaki neden çözülünce novogent repair bağlantıyı denetleyip onarır.",
    repairLater_app:
      "Novogent Hermes’e ulaşana kadar Bot’lar yanıt veremez. Yukarıdaki neden çözülünce menüde Bu bilgisayardaki Novogent altındaki Hermes bağlantısını onar bunu denetleyip onarır.",
  },
  service: {
    installing: "Arka plan servisi kuruluyor",
    installed: "Servis hazır ({{manager}})",
    starting: "Novogent başlatılıyor",
    started: "Novogent başladı",
    unavailable: "Bu makinede arka plan servis yöneticisi yok; Novogent’i kendin başlat.",
    linger:
      "{{user}} kullanıcısının servisleri oturum kapanınca durur. Novogent’in çalışmaya devam etmesi için bir kez çalıştır: sudo loginctl enable-linger {{user}}",
    lingerOn: "Novogent oturum kapandıktan sonra da çalışır",
    runYourself: "Novogent’i şununla başlat",
  },
  health: {
    waiting: "Sunucunun cevap vermesi bekleniyor",
    up: "Sunucu cevap veriyor (v{{version}})",
    timeout: "Sunucu 90 saniye içinde cevap vermedi",
    failed: "Novogent başlamadı.",
    logsTitle: "Nedenini şununla gör",
  },
  done: {
    title: "Novogent hazır",
    open: "{{url}} adresini aç",
    addresses: "Şu adreslerde de cevap verir:",
    ownerLink: "Sahip hesabını bu bağlantıda oluştur; bağlantı kurulum kodunu taşır:",
    ownerCode: "Adresi kendin yazarsan kurulum kodu: {{code}}",
    model: "Ardından uygulama bir model hesabı ister ve ilk Bot sohbetinde bekler.",
    connectLater: "Telefondan ya da başka yerden ulaşmak için: novogent connect",
    outro: "Bitti.",
  },
  onboard: {
    title: "Novogent {{version}}",
    again:
      "Novogent {{version}} zaten {{home}} klasöründe kurulu. Bu çalıştırma çalışma alanının verilerini korur, yalnızca seçtiklerini değiştirir.",
    applying: "Kuruluyor",
    stopped: "Kurulum durduruldu.",
  },
  doctor: {
    title: "Novogent denetimi",
    noInstall: "Novogent henüz {{home}} klasöründe kurulu değil (novogent onboard).",
    noInstall_app: "Novogent henüz {{home}} klasöründe kurulu değil.",
    done: "Denetim bitti; hiçbir şey değiştirilmedi.",
  },
  status: {
    title: "Kurulum",
    version: "Sürüm {{version}} ({{root}})",
    address: "Adres: {{url}}",
    access: "Ulaşım yolu: {{kind}}",
    workspace: "Çalışma klasörü: {{path}}",
    hermes: "Hermes: {{bin}}, klasörü {{home}}",
    server: "Sunucu servisi: {{state}}",
    tunnel: "Tünel servisi: {{state}}",
    noService: "Arka plan servisi yok; elle başlatılıyor",
    up: "Cevap veriyor (v{{version}})",
    down: "Cevap vermiyor",
    ownerLink: "Sahip hesabı (ilk hesap açılana kadar): {{link}}",
    memory: "Bellek (Honcho): {{url}}, {{state}}",
    memoryUp: "çalışıyor",
    memoryDown: "durmuş",
    memoryUnknown: "Docker cevap vermiyor",
    kinds: {
      local: "yalnızca bu bilgisayar",
      lan: "yerel ağ",
      cloudflare: "Cloudflare Tunnel",
      "cloudflare-token": "token ile Cloudflare Tunnel",
      tailscale: "Tailscale",
      proxy: "kendi alan adı ve ters proxy",
    },
  },
  manage: {
    notInstalled: "Novogent {{home}} klasöründe kurulu değil (novogent onboard).",
    notInstalled_app: "Novogent {{home}} klasöründe kurulu değil.",
    noService: "Bu kurulumun arka plan servisi yok; novogent serve ile çalıştır.",
    noService_app:
      "Bu kurulum arka plan servisi olmadan çalışıyor, bu yüzden uygulama onu başlatıp durduramaz.",
    started: "Başlatıldı",
    stopped: "Durduruldu",
    restarted: "Yeniden başlatıldı",
    restartYourself: "Yeni sürümü kullanmak için çalışan novogent serve komutunu yeniden başlat.",
    restartYourself_app: "Yeni sürümü kullanmak için Novogent’i çalıştığı yerde yeniden başlat.",
  },
  memory: {
    ask: "Bellek bu bilgisayara kurulsun mu? Novogent bellek servisi Honcho’yu şimdi Docker’a indirir, uygulamada belleğin modellerini seçince başlatır.",
    preparing: "Belleğin Honcho’su indiriliyor (ilk sefer birkaç dakika sürer)",
    prepared: "Belleğin Honcho’su indirildi",
    turnOn:
      "Belleği açmak için uygulamada Ayarlar, Bellek’te belleğin modellerini seç, sonra Belleği kur’a bas.",
    elsewhere:
      "Bellek Honcho üzerinde çalışır. Novogent onu yalnızca Linux ve macOS’ta kendisi kurar; burada uygulamada Ayarlar, Bellek’ten çalıştırdığın bir Honcho’yu bağla.",
    docker: {
      missing:
        "Bellek Docker’daki Honcho üzerinde çalışır ve bu bilgisayarda Docker yok. Docker’ı Compose ile kur, sonra belleği uygulamada Ayarlar, Bellek’ten kur.",
      stopped:
        "Bellek Docker’daki Honcho üzerinde çalışır ve Docker çalışmıyor. Docker’ı başlat, sonra belleği uygulamada Ayarlar, Bellek’ten kur.",
      denied:
        "Bellek Docker’daki Honcho üzerinde çalışır ve Docker bu kullanıcıyı reddediyor. Kullanıcıyı docker grubuna ekle, sonra belleği uygulamada Ayarlar, Bellek’ten kur.",
    },
    problems: {
      unsupported: "Novogent belleğin Honcho’sunu yalnızca Linux ve macOS’ta kendisi kurar.",
      noDocker: "Compose’lu Docker yok.",
      dockerStopped: "Docker çalışmıyor.",
      dockerDenied: "Docker bu kullanıcıyı reddediyor.",
      portsBusy: "Belleğin Honcho’sunun kullandığı portları başka bir program tutuyor.",
      download: "Belleğin Honcho’su indirilemedi; uygulamada Ayarlar, Bellek yeniden dener.",
      start: "Belleğin Honcho’su başlamadı.",
      timeout: "Belleğin Honcho’su zamanında cevap vermedi.",
      database: "Belleğin veritabanı okunamadı ya da yazılamadı.",
    },
    failed: "Belleğin Honcho’su hazırlanamadı; uygulamada Ayarlar, Bellek yeniden dener.",
    updating: "Belleğin Honcho’su güncelleniyor",
    updated: "Belleğin Honcho’su güncel",
    updateFailed: "Belleğin Honcho’su güncellenmedi",
    updateFailedNote:
      "Belleğin Honcho’su önceki sürümünde çalışmaya devam ediyor. Docker’ın çalıştığına bak, sonra yeniden güncelle.",
  },
  update: {
    title: "Novogent güncelleniyor",
    done: "Güncellendi.",
    same: "Novogent {{version}} zaten bu derlemeyle çalışıyor.",
    older:
      "Bu paket {{version}} sürümünü taşıyor, kurulu {{installed}} sürümünden eski. Önceki bir sürüme novogent rollback ile dön.",
    older_app:
      "Bu uygulama {{version}} sürümünü taşıyor, kurulu {{installed}} sürümünden eski. Önceki bir sürüme menüde Bu bilgisayardaki Novogent altından Önceki sürüme dön ile dön.",
    busy: "Bir yedekleme ya da geri yükleme sürüyor. Bitince güncelle.",
    checkTitle: "Novogent {{version}} güncellemesi deneniyor",
    checkInstalled: "Yeni sürümün paketleri kuruluyor",
    checkBefore: "Güncellemeden önce",
    checkOneWay:
      "Bu güncelleme Bot’lara yeni kimlikler veriyor ve başarıyla bitince novogent rollback onu geri alamıyor. Önce bu bilgisayarın diskinin bir kopyasını al.",
    checkHermes: "Güncelleme Hermes’i de en yeni sürümüne getiriyor ve bu geri alınamıyor.",
    checkUntried:
      "Deneme, yeni sürümün açılışını sınayamıyor. Yeni sürüm açılmazsa güncelleme bu sürümü geri koyar.",
    checkDone:
      "Güncelleme verilerinin bir kopyasında sorunsuz geçti. Hiçbir şey değişmedi, Novogent {{version}} çalışmayı sürdürdü. Kurmak için novogent update komutunu çalıştır.",
    checkFailed:
      "Güncelleme burada dururdu. Hiçbir şey değişmedi, Novogent {{version}} çalışmayı sürdürdü.",
    diskFilled:
      "Belleğin veritabanı kaydedilirken disk doldu. Biraz yer aç, sonra yeniden güncelle.",
    noRoom: "Güncelleme bu diskte {{needed}} boş yer istiyor, diskte {{free}} var.",
    hermesNeeded:
      "Bu sürüm Hermes {{min}} ya da daha yenisini istiyor, kurulu olan {{version}}. Yeni sürüm verilerinin bir kopyasında denendikten sonra Hermes güncellenecek.",
    hermesOld:
      "Hermes hâlâ {{version}} sürümünde, Novogent’in bu sürümü ise {{min}} ya da daha yenisini istiyor. Novogent değiştirilmedi. Hermes’i güncelle, sonra Novogent’i yeniden güncelle.",
    hermesUntested:
      "Novogent’in bu sürümü Hermes {{version}} ile henüz denenmedi; denenen en yeni sürüm {{tested}}. Novogent’in bir bölümü etkileniyorsa Ayarlar, Sunucu gösterir.",
    stopping: "Sunucu durduruluyor",
    stopped: "Sunucu durdu",
    saving: "Veritabanı olduğu gibi kaydediliyor",
    saved: "Veritabanı {{file}} dosyasına kaydedildi",
    savingMemory: "Belleğin veritabanı kaydediliyor",
    memorySaved: "Belleğin veritabanı {{file}} dosyasına kaydedildi",
    memoryNotSaved:
      "Belleğin veritabanı kaydedilemedi, bu yüzden bellek bu sefer şimdiki sürümünde kalıyor.",
    memoryKept: "Veritabanı önce kaydedilemediği için bellek şimdiki sürümünde kalıyor.",
    trying: "Yeni sürümün veritabanı değişiklikleri bir kopyada deneniyor",
    tried_one: "{{count}} veritabanı değişikliği sorunsuz uygulanıyor",
    tried_other: "{{count}} veritabanı değişikliği sorunsuz uygulanıyor",
    noChanges: "Bu sürüm veritabanında bir şey değiştirmiyor",
    transferring: "Bot kimlikleri ve çalışma alanı kayıtları doğrulanıyor",
    transferred: "Çalışma alanı kayıtları ve Bot bağlantıları doğrulandı",
    incompatible:
      "Bu sürüm tüm çalışma alanlarını açamıyor. Çalışma alanlarını destekleyen bir sürüm seç.",
    protected: "Bu kurulumda başka çalışma alanları var. Verileri koruyarak kaldır.",
    savedTransfer:
      "Bu sürüm için saklanan eski veritabanı var. Geri dönüş kaydının üzerine yazılmadı.",
    uncertain:
      "Eski kayıtların tamamı doğrulanamadı. Özgün Hermes kurulumu, Bot geçmişi ve çalışma klasörü gerekli.",
    unverified: {
      home: "{{subject}} bu kurulumun ilk hâlindeki gibi değil. Özgün Hermes klasörünü, eklenti bağlantısını ve çalışma klasörünü yerine koy, sonra yeniden güncelle.",
      renamed:
        "{{subject}} adlı Bot’un eskiden başka bir adı vardı, bu yüzden eski kayıtları başka bir Bot’unkilerden ayırt edilemiyor.",
      older:
        "{{subject}} bu addaki Bot’tan daha eski, bu yüzden aynı adlı önceki bir Bot’a ait olabilir. Kopyalanmış ya da geri yüklenmiş bir Hermes klasörü de kayıtlarından yeni görünür.",
      history:
        "{{subject}} adlı Bot için kaydedilen işlemler başka bir Bot’un geçmişinde duruyor, bu yüzden ona ait olabilir.",
      folder: "{{subject}} bir bağlantı. Yerine klasörün kendisini koy, sonra yeniden güncelle.",
      database: "Veritabanını yayımlanmış bir sürüm yazmamış ({{subject}}).",
      record: "Bu kayıt okunamadı: {{subject}}.",
      changed: "{{subject}} güncelleme sürerken değişti. Yeniden güncelle.",
    },
    deletedBots:
      "Silinmiş Bot’ların kayıtları ve dosyaları kendi kimlikleriyle saklandı: {{names}}.",
    severalPeople:
      "Artık herkesin sohbetleri kendine ait. Şimdiye kadarki sohbetler ilk sahipte kalıyor, öteki hesaplar her Bot’la konuşabiliyor ve ona iş verebiliyor. Bunu Ayarlar, Kişiler bölümünden değiştir.",
    unclaimed_one:
      "{{count}} rutin ya da kartı kimin kurduğu belli değil, bu yüzden şimdilik yalnızca okuyor. Senin adına çalışması için aç ve kaydet.",
    unclaimed_other:
      "{{count}} rutin ve kartı kimin kurduğu belli değil, bu yüzden şimdilik yalnızca okuyorlar. Senin adına çalışmaları için her birini aç ve kaydet.",
    trialFailed: "Yeni sürümün veritabanı değişiklikleri kopyada başarısız oldu",
    stoppedBy: "Güncellemeyi durduran",
    unchanged: "Hiçbir şey değişmedi: Novogent {{version}} verileri olduğu gibi yeniden çalışıyor.",
    stillDown:
      "Hiçbir şey değişmedi, ama Novogent {{version}} yeniden başlayınca yanıt vermedi. Nedenini novogent logs ile gör.",
    stillDown_app:
      "Hiçbir şey değişmedi, ama Novogent {{version}} yeniden başlayınca yanıt vermedi. Nedenini menüde Bu bilgisayardaki Novogent altından Sunucu çıktısı’nda gör.",
    waiting: "Novogent {{version}} sürümünün yanıt vermesi bekleniyor",
    noAnswer: "Novogent {{version}} yanıt vermedi",
    didNotStart: "Novogent {{version}} başlamadı.",
    serverOutput: "Sunucunun son çıktısı:",
    reverting: "Veritabanı güncellemeden önceki haliyle {{version}} sürümüne dönülüyor",
    reverted:
      "Novogent {{version}} verileri güncellemeden önceki haliyle yeniden çalışıyor. Güncelleme uygulanmadı.",
    revertFailed:
      "Novogent {{version}} de başlamadı. Veritabanının güncellemeden önceki hali {{file}} dosyasında. Nedenini novogent logs ile gör.",
    revertFailed_app:
      "Novogent {{version}} de başlamadı. Veritabanının güncellemeden önceki hali {{file}} dosyasında. Nedenini menüde Bu bilgisayardaki Novogent altından Sunucu çıktısı’nda gör.",
    cannotRevert: "Dönülecek daha eski bir sürüm yok. Nedenini novogent logs ile gör.",
    cannotRevert_app:
      "Dönülecek daha eski bir sürüm yok. Nedenini menüde Bu bilgisayardaki Novogent altından Sunucu çıktısı’nda gör.",
  },
  connect: {
    title: "İnsanların Novogent’e nasıl ulaşacağı",
    address: "Yeni adres",
    done: "Novogent’e artık {{url}} adresinden ulaşılıyor.",
  },
  quick: {
    starting: "Geçici bir adres açılıyor",
    ready: "Geçici adres (Ctrl+C’ye kadar)",
    temporary:
      "Bu adresi bilen herkes giriş sayfasına ulaşır. Adres her çalıştırmada değişir; sabit bir adres için novogent connect kullan.",
    closed: "Geçici adres kapandı.",
  },
  backup: {
    title: "Novogent yedekleniyor",
    off: "Yedeklerin henüz kurtarma anahtarı yok. Uygulamada Ayarlar, Yedekler’den aç; anahtarı bir kez gösterir.",
    steps: {
      hermes:
        "Hermes yedekleniyor: her Bot, konuşmaları, belleği, becerileri, rutinleri ve girişleri",
      database: "Novogent’in veritabanı ve gizli anahtarları yedekleniyor",
      memory: "Belleğin veritabanı yedekleniyor",
      archive: "Yedek kurtarma anahtarıyla şifreleniyor, çalışma klasörü de içinde",
      folder: "Yedek klasörüne kopyalanıyor",
      s3: "Depoya yükleniyor",
    },
    problems: {
      off: "Yedeklerin henüz kurtarma anahtarı yok.",
      notInstalled: "Novogent burada kurulu değil.",
      busy: "Başka bir yedekleme ya da geri yükleme çalışıyor.",
      changed: "Yedek alınırken Bot’lar çalışıyordu. İşleri bitince yeniden dene.",
      hermes: "Hermes kendini yedekleyemedi.",
      database: "Novogent’in veritabanı okunamadı.",
      archive: "Yedek dosyası yazılamadı. Boş disk alanını kontrol et.",
    },
    done: "Yedeklendi: {{file}} ({{size}})",
    missingMachines:
      "Bu yedekte en az bir Hermes kurulumunun verileri eksik. Ayarlar > Sunucu ekranında bağlantıları kontrol edip yeniden yedek al.",
    missingMemory: "Belleğin veritabanı bu yedekte yok: Honcho’su çalışmıyordu.",
    missingHermesFiles:
      "Hermes kendi bölümünden bazı dosyaları dışarıda bıraktı; geri kalanı yedekte.",
    missingMemoryElsewhere:
      "Belleğin veritabanı bu yedekte yok: servisi Novogent’ten ayrı çalışıyor. Onu çalıştığı yerde yedekle.",
    otherUser:
      "Bu komut Novogent’i çalıştıran kullanıcıyla çalışmalı, yoksa Novogent’in okuyamadığı dosyalar bırakır. Konteynerde docker exec ya da docker compose exec’ten hemen sonra --user hermes ekle.",
    folderFailed: "Yedek klasörüne kopyalanamadı.",
    s3Failed: "Depoya yüklenemedi.",
  },
  restore: {
    title: "Yedek geri yükleniyor",
    noFile: "{{file}} adresinde bir dosya yok.",
    askKey: "Yedeğin kurtarma anahtarı",
    notAKey: "Kurtarma anahtarı AGE-SECRET-KEY-PQ-1 ile başlar.",
    fetching: "Yedek depodan indiriliyor",
    opening: "Yedek açılıyor",
    opened: "{{date}} tarihli yedek açıldı",
    wrongKey: "Bu kurtarma anahtarı yedeği açmıyor.",
    notABackup: "Bu dosya bir Novogent yedeği değil ya da bozuk.",
    otherVersion:
      "Bu yedeği Novogent’in ya da Hermes’in başka bir sürümü almış, bu yüzden hiçbir şey değiştirilmedi. Yedeği onu alan sürümle geri yükle, sonra güncelle.",
    otherAccess:
      "Bu Novogent’te yedektekilerden farklı hesaplar var, bu yüzden hiçbir şey değiştirilmedi. Yedeği yeni ve boş bir Novogent’e, orada kimse hesap oluşturmadan geri yükle.",
    nextStart:
      "Yedek denetlendi ve hazır. Novogent şimdi duruyor ve yedeği konteyneri yeniden başlarken yerine koyacak. Konteyner bir dakika içinde kendiliğinden başlamazsa onu başlat. Geri yüklemenin bittiği konteynerin günlüğünde yazar.",
    nextStartUndo:
      "Sonradan geri almak için {{file}} yedeğini aynı kurtarma anahtarıyla geri yükle.",
    summaryTitle: "Yedekte olanlar",
    summary: "{{date}} tarihinde Novogent {{novogent}} ve Hermes {{hermes}} ile alındı.",
    summaryMemory: "Belleğin veritabanı içinde.",
    summaryNoMemory: "Belleğin veritabanı içinde değil.",
    undoPoint: "Geri yükleme geri alınabilsin diye önce bu kurulum yedekleniyor",
    undoPointMade: "Bu kurulumun yedeği: {{file}}",
    stopping: "Novogent ve Bot’ları durduruluyor",
    steps: {
      hermes: "Hermes geri yükleniyor: her Bot, konuşmaları, belleği ve girişleri",
      database: "Novogent’in veritabanı ve gizli anahtarı geri yükleniyor",
      workspace: "Çalışma klasörü geri yükleniyor",
      memory: "Belleğin veritabanı geri yükleniyor ve Honcho’su başlatılıyor",
    },
    hermesNote: "Hermes bazı dosyaları dışarıda bıraktı:",
    hermesRefused: "Hermes yedeği reddetti ve hiçbir şeyi geri yüklemedi. Bu kurulum değişmedi.",
    unchanged: "Novogent eskisi gibi yeniden çalışıyor.",
    startYourself: "Novogent’i yeniden başlat: bu kurulumda onu başlatan bir servis yok.",
    workspaceAside: "Burada olan çalışma klasörü artık {{folder}}.",
    memoryFailed:
      "Belleğin Honcho’su geri yüklenemedi: {{problem}} Honcho yeniden çalışana kadar Bot’lar belleğe ulaşamaz.",
    done: "Geri yüklendi. Geri almak için {{file}} yedeğini aynı kurtarma anahtarıyla geri yükle.",
    failed: "Geri yükleme bitmeden durdu.",
    undo: "Yedeğin bir kısmı yerine kondu. Eski hâle dönmek için {{file}} yedeğini aynı kurtarma anahtarıyla geri yükle.",
  },
  rollback: {
    incompatible:
      "Bu sürüm çalışma alanının Bot kimliklerini okuyamaz. Önceki sürüm kendi veritabanı ve çalışma klasörleriyle birlikte geri yüklenmelidir.",
    newerData:
      "Hiçbir şey değiştirilmedi. Şu an çalışan sürüm veritabanını değiştirdi, bu yüzden önceki sürüm onu açamaz.",
    savedData:
      "Veritabanının o güncellemeden önceki hâli {{saved}} yolunda duruyor. Ona dönmek için novogent stop çalıştır, {{file}} dosyasını ve yanındaki -wal, -shm ve -journal ile biten dosyaları başka bir klasöre taşı, saklanan veritabanını {{file}} yoluna kopyala ve novogent rollback komutunu yeniden çalıştır. Güncellemeden sonra Novogent’e kaydedilenler o zaman eksik kalır.",
    none: "Geri dönülecek daha eski bir sürüm yok.",
    done: "{{folder}} sürümüne dönüldü.",
  },
  repair: {
    title: "Novogent’in Hermes bağlantısı onarılıyor",
    noVersion:
      "Bu kurulumda onarılacak yerinde bir sürüm yok; yeniden kurmak için novogent onboard çalıştır.",
    noVersion_app:
      "Bu kurulumda onarılacak yerinde bir sürüm yok; menüde Bu bilgisayardaki Novogent altındaki Kurulumu yeniden çalıştır ile yeniden kur.",
    moved: "Novogent artık Hermes’i {{to}} konumundan çalıştırıyor (önceden {{from}})",
    gateway: "Hermes’in gateway servisi güncelleniyor",
    gatewayStarted: "Hermes’in gateway servisi güncel ve çalışıyor",
    gatewayFailed: "Hermes’in gateway servisi başlamadı",
    noGatewayService: "Bu Hermes evinde gateway servisi yok; gateway’i Novogent sunucusu başlatır",
    done: "Onarıldı: Novogent Hermes’e ulaşıyor.",
    notDone: "Novogent hâlâ Hermes’e ulaşamıyor; nedenini yukarıda Hermes’in söylediği belirtiyor.",
    stopped: "Onarım durdu.",
  },
  uninstall: {
    purgeQuestion:
      "{{home}} klasörü çalışma alanının veritabanı, gizli anahtarı ve Novogent’in Hermes klasörüyle birlikte silinsin mi? Bu geri alınamaz.",
    keptData:
      "Kaldırıldı. Çalışma alanının verileri {{home}} klasöründe duruyor; novogent onboard onları yeniden bulur.",
    keptData_app:
      "Kaldırıldı. Çalışma alanının verileri {{home}} klasöründe duruyor; Novogent’i bu bilgisayara yeniden kurmak onları bulur.",
    purged: "Tüm verilerle birlikte kaldırıldı.",
  },
};
