import type { Catalog } from "../en";

export const phone: Catalog["phone"] = {
  start: {
    signedIn: "{{name}} olarak giriş yapıldı",
    workspaces: "Çalışma alanların",
    remove: "Bu telefondan kaldır",
    connected: "{{host}} adresinde Novogent var.",
    offline: "{{host}} cevap vermedi. Bağlantını ya da sunucunun açık olup olmadığını kontrol et.",
    serverTooOld: {
      title: "Bu çalışma alanının güncellenmesi gerekiyor",
      body: "{{host}} bu uygulamanın çalıştığından daha eski bir Novogent kullanıyor. Sahibi onu webde, Ayarlar, Sunucu sayfasından güncelleyebilir.",
    },
    appTooOld: {
      title: "Bu uygulamanın güncellenmesi gerekiyor",
      reopen:
        "{{host}} daha yeni bir Novogent kullanıyor ve güncelleme onda hazır. Uygulamayı kapatıp yeniden aç.",
      install:
        "{{host}} bu uygulamanın çalıştığından daha yeni bir Novogent kullanıyor. En yeni uygulamayı kur, sonra tekrar aç.",
    },
  },
  signIn: {
    title: "{{host}} adresine giriş yap",
    waiting: "Orada giriş yap ve bu kodu onayla. Uygulama kendiliğinden giriş yapar.",
    wrongPassword: "E-posta ya da şifre yanlış.",
    tooMany: "Çok fazla deneme oldu. Bir dakika bekleyip tekrar dene.",
    denied: "Giriş tarayıcıda reddedildi.",
    expired: "Kod onaylanmadan süresi doldu. Tekrar dene.",
    failed: "Giriş yapılamadı. Bağlantıyı kontrol edip tekrar dene.",
  },
  pair: {
    scan: "Kod tara",
    where: "Giriş yaptığın bir bilgisayarda Ayarlar, Giriş ve güvenlik sayfasını açıp kodu göster.",
    body: "Yalnızca az önce kendi Novogent’inden bir kod taradıysan devam et.",
    noCamera: "Uygulama kamerayı kullanamıyor. Telefonunun ayarlarından izin ver ya da adresi yaz.",
    unreachable:
      "{{host}} yanıt vermedi. Telefonunun internete bağlı olduğunu ve bu adrese ulaşabildiğini kontrol et.",
    used: "Bu kodun süresi doldu ya da kod zaten kullanıldı. Yeni bir kod gösterip onu tara.",
    other:
      "Bu kod {{host}} adresindeki başka bir hesap için. Bu telefonda hesap değiştirmek istiyorsan önce oradan çıkış yap.",
    failed: "Giriş yapılamadı. Tekrar dene.",
  },
  lock: {
    title: "Uygulama kilidi",
    body: "Uygulamaya döndüğünde yüzünü, parmak izini ya da şifreni sorar. Uygulama değiştirici ekranında içerik gizlenir.",
    bodyAndroid:
      "Uygulamaya döndüğünde yüzünü, parmak izini ya da ekran kilidini sorar. Son uygulamalar ekranında içerik gizlenir ve uygulamanın ekran görüntüsü alınamaz.",
    noPasscode: "Önce telefonunun ayarlarından bir ekran kilidi kur.",
    locked: "Novogent kilitli",
    unlock: "Kilidi aç",
    ask: "Novogent kilidini aç",
  },
  files: {
    from: "Nereden?",
    library: "Fotoğraflar ve videolar",
    camera: "Fotoğraf çek",
    documents: "Dosyalar",
    paste: "Resim yapıştır",
    noPicture: "Panoda resim yok.",
    noCamera: "Uygulama kamerayı kullanamıyor. Telefonunun ayarlarından izin ver.",
    notRead: "Bu dosya okunamadı. Tekrar dene.",
    sending: "%{{percent}}",
    share: "Kaydet ya da paylaş",
    shareNamed: "{{name}}: kaydet ya da paylaş",
    openElsewhere: "Başka uygulamada aç",
    noApp: "Bu telefonda {{name}} dosyasını açan bir uygulama yok.",
    refused: "Bu dosyayı açma iznin yok.",
    options: "Filtrele ve sırala",
    seek: "{{name}} içindeki yer",
    zoom: "Yakından bakmak için iki parmağınla aç ya da iki kez dokun.",
  },
  push: {
    blocked:
      "Telefonun Novogent’in bildirimlerini engelliyor. Telefonunun ayarlarından izin ver, sonra burayı aç.",
    noPush: "Bu telefon Google Play üzerinden bildirimlere kaydolamadı. Daha sonra tekrar dene.",
    general: "Haberlerin var. Görmek için Novogent’i aç.",
    sending: "Yanıtın gönderiliyor",
    failed: "Yanıtın alınamadı. Yanıtlamak için Novogent’i aç.",
    gone: "Bu bildirimin konusu artık burada değil.",
    channel: {
      requests: "İstekler ve kararlar",
      messages: "Mesajlar",
      calls: "Cevapsız aramalar",
      routines: "Rutinler",
      company: "İşler ve bütçe",
    },
  },
  progress: {
    channel: "Çalışan Bot’lar",
    stopping: "Durduruluyor",
    failed: "Durdurulamadı. Novogent’i aç",
  },
  board: {
    choose: "Seç",
  },
  chat: {
    select: "Metin seç",
    selectHint: "Bir kelimeye basılı tut ve istediğin son kelimeye kadar sürükle.",
    emojiHint: "Klavyenden istediğin emojiyi yaz.",
  },
  groups: {
    link: {
      title: "Bu telefon o çalışma alanını tanımıyor",
      body: "Bağlantı {{host}} adresine ait. Önce o çalışma alanını ekleyip giriş yap, sonra bağlantıyı yeniden aç.",
    },
  },
  cards: {
    frameAsks: "Bu sayfa devam etsin mi?",
    frameOpens: "Bu adres açılsın mı?",
    frameSends: "Bu, Bot’a gönderilsin mi?",
    frameYes: "Devam et",
  },
  company: {
    moveUnder: "Başkasının altına taşı",
    moved: "{{name}} artık {{to}} altında.",
    movedToTop: "{{name}} artık kimseye bağlı değil.",
  },
  abilities: {
    toApp: "{{service}} girişini bitirmek için uygulamaya dönülüyor.",
    openApp: "Uygulamayı aç",
    shareCode: "Kodu kaydet veya paylaş",
    codeName: "kod",
    shareFailed: "Kod paylaşılamadı. Yeniden dene.",
  },
  settings: {
    textSize: "Telefonunun ayarlarındaki yazı boyutunu izler.",
    otherPerson: "Orada başka biri giriş yaptı. Kendi hesabınla giriş yap.",
    passkeyInBrowser: "Bu çalışma alanını telefonunun tarayıcısında açar.",
    pairAnother: "Başka bir telefonda adres ya da parola yazmadan giriş yap.",
    sendLink: "Bağlantıyı gönder",
    openPhoneSettings: "Telefonun ayarlarını aç",
    notifyAlways:
      "Bir Bot işini bitirdiğinde, sana ihtiyaç duyduğunda ya da bir rutinden haber geldiğinde Novogent kapalıyken bile haber verir.",
    notifyWhileOpen:
      "Bir Bot işini bitirdiğinde, sana ihtiyaç duyduğunda ya da bir rutinden haber geldiğinde Novogent uygulama açıkken haber verir. Uygulama kapanınca buraya bildirim gelmez.",
    notifyUnsupported:
      "Bu telefonda bildirimleri taşıyan Google Play hizmetleri yok, bu yüzden buraya bildirim gelmez.",
    menuHint:
      "Bir sayfayı ya da grubu seçenekler düğmesiyle taşı. Gizlenen sayfalar Daha fazla altında kalır.",
    menuEmpty: "Henüz sayfa yok. Bir sayfayı seçenekler düğmesiyle buraya taşı.",
    menuAllShown: "Bütün sayfalar menüde.",
    moveTo: "{{name}} grubuna taşı",
    colour: {
      title: "Renk seç",
      use: "Bu rengi kullan",
      hue: "Ton",
      saturation: "Doygunluk",
      brightness: "Parlaklık",
    },
  },
  voice: {
    micDenied:
      "Uygulama mikrofonu kullanamıyor. Telefonunun ayarlarından izin ver. Yazmaya devam edebilirsin.",
    paused: "Telefonundaki başka bir şey sesi aldı. Arama beklemede.",
    resume: "Aramaya devam et",
    speed: "Oynatma hızı {{speed}}",
    tooLong: "Bu kayıt burada çalınamayacak kadar uzun. Dosyalar sayfasından aç.",
    gestures:
      "Tıklamak için dokun, sağ tık için basılı tut, seçmek için sürükle. İki parmak kaydırır, parmaklarını açıp kapatmak yakınlaştırır.",
    whole: "Ekranın tamamını göster",
  },
  apps: {
    saves: "Bu dosya kaydedilsin mi?",
    noMicrophone:
      "Uygulama mikrofonu kullanamıyor. Telefonunun ayarlarından izin ver, sonra yeniden dene.",
  },
  server: {
    workspaceThere:
      "Bu çalışma alanı yalnızca sunucunun kendi bilgisayarında açılıyor. Burada açmak için oradaki ayarlarından uzaktan erişimi kur.",
    copyCode: "Kodu kopyala",
    codeCopied: "Kopyalandı",
    sendThere: "Başka bir cihaza gönder",
    leavingPhone:
      "Bu telefon çalışma alanına {{address}} adresinden artık ulaşamayacak. Sonrasında burada {{next}} adresinden aç.",
    leavingPhoneThere:
      "Bu telefon çalışma alanına artık ulaşamayacak. Sonrasında yalnızca sunucunun kendi bilgisayarında, http://localhost:{{port}} adresinde açılır.",
    elsewhere: "Novogent yeni bir adrese geçiyor. Birazdan oradan aç.",
    onlyThere:
      "Novogent artık yalnızca sunucunun kendi bilgisayarında açılıyor. Bu adresi orada kullan.",
    notThereYet: "Yeni adres bu telefona henüz yanıt vermiyor. Birazdan yeniden dene.",
  },
  notFound: {
    title: "Böyle bir sayfa yok",
    home: "Başa dön",
  },
};
