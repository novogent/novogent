import type { Catalog } from "../en";

export const onboarding: Catalog["onboarding"] = {
  skip: "Geç",
  welcome: {
    title: "Novogent'le tanış",
    body: "Şirketin için çalışan Bot'lar, kendi makinende.",
    start: "Başla",
  },
  look: {
    title: "Kendine göre ayarla",
    body: "Bir dil ve görünüm seç. İstediğin zaman Ayarlar'dan değiştirebilirsin.",
    detected: "Bu cihazın dilinden alındı.",
    fallback:
      "Bu cihazın dili Novogent'in konuştuğu diller arasında henüz yok, bu yüzden İngilizce başlıyor.",
    continue: "Devam et",
  },
  ready: {
    title: "Hazırlanıyor",
    body: "Novogent, şirketinin Hermes'iyle bağlantı kuruyor.",
    slow: "Hâlâ sürüyor. İlk açılış bir iki dakika sürebilir.",
    failedTitle: "Hermes'e ulaşılamadı",
    failedBody:
      "Novogent sunucusu şirketinin Hermes'ine ulaşamıyor. Çalıştığından emin ol, sonra tekrar dene.",
    retry: "Tekrar dene",
    later: "Şimdilik geç",
  },
  connect: {
    title: "Bir model bağla",
    body: "Bot'ların düşünmek için bir modele ihtiyaç duyar. İstediğin zaman Ayarlar'dan değiştirebilirsin.",
    checking: "Hermes'in bunu kullanıp kullanamadığına bakılıyor…",
    unusable:
      "{{name}} bağlandı ama Hermes onu henüz kullanamıyor. Başka bir yol dene ya da geç, sonra Ayarlar'dan düzelt.",
    unusableUnnamed:
      "Servis bağlandı ama Hermes onu henüz kullanamıyor. Başka bir yol dene ya da geç, sonra Ayarlar'dan düzelt.",
    unreachable:
      "Modeli denetlemek için Hermes'e ulaşılamıyor. Çalıştığından emin ol, sonra tekrar dene.",
    localUnsupported: "Bu Hermes bu sunucuda model çalıştıramıyor. Başka bir yol seç.",
    localEmpty: "Hermes'in bu sunucuya sığan bir modeli yok. Başka bir yol seç.",
    localStarting: "İndirme başlıyor…",
  },
  done: {
    title: "{{name}} hazır",
    body: "Önce şirketini soracak, sonra ekibini seninle birlikte kuracak.",
    start: "Sohbete başla",
    lookFailed: "Ana Bot'a adı ve görünüşü verilemedi. Sayfasından değiştirebilirsin.",
    setupFailed: "{{name}} şirketini kurmaya başlayamadı. Sohbetinde ondan iste.",
  },
  arrived: {
    title_one: "Bot'un burada",
    title_other: "Bot'ların burada",
    withChats: "{{who}} tüm sohbetleriyle birlikte geldi.",
    ready_one: "{{who}} sohbete hazır.",
    ready_other: "{{who}} sohbete hazır.",
    more_one: "{{count}} Bot daha",
    more_other: "{{count}} Bot daha",
    faces: "+{{count}}",
    counts: "{{bots}} · {{chats}}",
    bots_one: "{{count}} Bot",
    bots_other: "{{count}} Bot",
    chats_one: "{{count}} sohbet",
    chats_other: "{{count}} sohbet",
    chatsCapped: "100+ sohbet",
    openChat: "Sohbete başla",
    openRoster: "Bot'larını gör",
  },
  waiting: {
    title: "Şirketin hâlâ kuruluyor",
    body: "Novogent'i kuran kişi henüz bitirmedi. Bitirdiğinde bu sayfa kendiliğinden ilerler.",
    model: "Sırada: Bot'ların düşüneceği bir model.",
    bot: "Sırada: şirketi kuracak ana Bot.",
    lookAround: "Yine de etrafa bak",
  },
};
