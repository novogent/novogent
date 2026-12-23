// Categories and English words: see THIRD_PARTY_NOTICES.md "Icon categories and search words".
import type { Language, SourceLanguage } from "./languages";
import type { Translated } from "./translation";

/** Icons of one subject, by their Lucide names. */
export interface IconCategory {
  id: string;
  name: Record<SourceLanguage, string>;
  /** Each icon's name first, then the other words that find it. */
  icons: Record<string, Record<SourceLanguage, string>>;
}

/** The words of the translated languages, by category; `pnpm i18n` writes them. */
export const iconWords: Partial<Record<Language, () => Promise<Record<string, Translated>>>> = {
  es: () => import("./icon-words/es").then((module) => module.iconWords),
  ar: () => import("./icon-words/ar").then((module) => module.iconWords),
  "pt-BR": () => import("./icon-words/pt-BR").then((module) => module.iconWords),
  fr: () => import("./icon-words/fr").then((module) => module.iconWords),
  de: () => import("./icon-words/de").then((module) => module.iconWords),
  it: () => import("./icon-words/it").then((module) => module.iconWords),
  nl: () => import("./icon-words/nl").then((module) => module.iconWords),
  pl: () => import("./icon-words/pl").then((module) => module.iconWords),
  id: () => import("./icon-words/id").then((module) => module.iconWords),
  ja: () => import("./icon-words/ja").then((module) => module.iconWords),
  ko: () => import("./icon-words/ko").then((module) => module.iconWords),
  "zh-Hans": () => import("./icon-words/zh-Hans").then((module) => module.iconWords),
  ru: () => import("./icon-words/ru").then((module) => module.iconWords),
  uk: () => import("./icon-words/uk").then((module) => module.iconWords),
  vi: () => import("./icon-words/vi").then((module) => module.iconWords),
  hi: () => import("./icon-words/hi").then((module) => module.iconWords),
  fa: () => import("./icon-words/fa").then((module) => module.iconWords),
  ur: () => import("./icon-words/ur").then((module) => module.iconWords),
  he: () => import("./icon-words/he").then((module) => module.iconWords),
  sw: () => import("./icon-words/sw").then((module) => module.iconWords),
  ha: () => import("./icon-words/ha").then((module) => module.iconWords),
  am: () => import("./icon-words/am").then((module) => module.iconWords),
  yo: () => import("./icon-words/yo").then((module) => module.iconWords),
  ro: () => import("./icon-words/ro").then((module) => module.iconWords),
  el: () => import("./icon-words/el").then((module) => module.iconWords),
  hu: () => import("./icon-words/hu").then((module) => module.iconWords),
  cs: () => import("./icon-words/cs").then((module) => module.iconWords),
  sv: () => import("./icon-words/sv").then((module) => module.iconWords),
  "pt-PT": () => import("./icon-words/pt-PT").then((module) => module.iconWords),
  bg: () => import("./icon-words/bg").then((module) => module.iconWords),
  da: () => import("./icon-words/da").then((module) => module.iconWords),
  fi: () => import("./icon-words/fi").then((module) => module.iconWords),
  sk: () => import("./icon-words/sk").then((module) => module.iconWords),
  hr: () => import("./icon-words/hr").then((module) => module.iconWords),
  lt: () => import("./icon-words/lt").then((module) => module.iconWords),
  sl: () => import("./icon-words/sl").then((module) => module.iconWords),
  lv: () => import("./icon-words/lv").then((module) => module.iconWords),
  et: () => import("./icon-words/et").then((module) => module.iconWords),
  mt: () => import("./icon-words/mt").then((module) => module.iconWords),
  ga: () => import("./icon-words/ga").then((module) => module.iconWords),
  nb: () => import("./icon-words/nb").then((module) => module.iconWords),
  "sr-Latn": () => import("./icon-words/sr-Latn").then((module) => module.iconWords),
  sq: () => import("./icon-words/sq").then((module) => module.iconWords),
  bs: () => import("./icon-words/bs").then((module) => module.iconWords),
  mk: () => import("./icon-words/mk").then((module) => module.iconWords),
  be: () => import("./icon-words/be").then((module) => module.iconWords),
  is: () => import("./icon-words/is").then((module) => module.iconWords),
};

/**
 * Every icon a person can choose, each in one category. Only the server reads it and sends the
 * person's language, because the words of all of them are larger than a client's whole catalog.
 */
export const iconCategories: readonly IconCategory[] = [
  {
    id: "finance",
    name: { en: "Work and finance", tr: "İş ve finans" },
    icons: {
      "armenian-dram": {
        en: "Armenian dram, symbol",
        tr: "Ermeni dramı, para birimi, ermenistan, döviz, kur",
      },
      "azerbaijani-manat": {
        en: "Azerbaijani manat, azerbaijan, azn",
        tr: "Azerbaycan manatı, para birimi, döviz, azerbaycan, kur",
      },
      "bangladeshi-taka": {
        en: "Bangladeshi taka, bdt, ৳, remittance, ecommerce",
        tr: "Bangladeş takası, para birimi, döviz, bangladeş, kur",
      },
      banknote: {
        en: "Banknote, currency, money, payment, bill, cash, funds, transaction, finance, salary",
        tr: "Banknot, para, nakit, ödeme, maaş, kağıt para",
      },
      "banknote-arrow-down": {
        en: "Banknote arrow down, withdraw, expense, out, payout, refund, debit, spending, decrease",
        tr: "Aşağı oklu banknot, gider, para çekme, harcama, iade, azalma",
      },
      "banknote-arrow-up": {
        en: "Banknote arrow up, deposit, earnings, income, in, credit, prepaid, growth, increase",
        tr: "Yukarı oklu banknot, gelir, para yatırma, kazanç, artış",
      },
      "banknote-check": {
        en: "Banknote check, banknote, document, verification, found, paid",
        tr: "Onaylı banknot, ödendi, ödeme alındı, tahsilat, tamam",
      },
      "banknote-x": {
        en: "Banknote x, rejected, declined, lost",
        tr: "Çarpılı banknot, ödeme reddedildi, ödenmedi, başarısız ödeme",
      },
      "belarusian-ruble": {
        en: "Belarusian ruble, byn, iso4217, fiat, localization, checkout, wallet, exchange-rate",
        tr: "Belarus rublesi, para birimi, döviz, belarus, kur",
      },
      bitcoin: {
        en: "Bitcoin, cryptocurrency, digital, blockchain, coin, market, decentralized, investment, crypto",
        tr: "Bitcoin, kripto para, dijital para, yatırım, blok zinciri, borsa",
      },
      briefcase: {
        en: "Briefcase, work, bag, baggage, folder, job, career, employment, hiring, experience",
        tr: "İş çantası, iş, çalışma, müşteri, kariyer, ofis",
      },
      "briefcase-business": {
        en: "Briefcase business, portfolio",
        tr: "Evrak çantası, iş, portföy, şirket, ofis, toplantı",
      },
      "briefcase-plus": {
        en: "Briefcase plus, briefcase, portfolio, business, professional",
        tr: "İş çantası ekle, yeni iş, yeni müşteri, portföy",
      },
      "circle-dollar-sign": {
        en: "Circle dollar sign, marketing",
        tr: "Dairede dolar, para, ücret, ödeme, bozuk para",
      },
      "circle-dollar-sign-off": {
        en: "Circle dollar sign off, remove, exit, symbol, zero, record, shape, wallet, frozen, withdrawal, limit, premium, free, no cost",
        tr: "Dairede üstü çizili dolar, ücretsiz, para yok, ödeme kapalı, bedava",
      },
      coins: {
        en: "Coins, money, cash, finance, gamble",
        tr: "Madeni paralar, bozuk para, nakit, birikim, finans, bahşiş",
      },
      "credit-card": {
        en: "Credit card, bank, purchase, payment, cc, cashier, merchant, banking, wallet, checkout, billing, account, cardholder, debit, atm, cash machine, cash point, withdrawal, finance, financial, transaction, spending, budget, shopping, retail, store, mall, consumer, loyalty, points, cashback, contactless, chip, swipe, tap",
        tr: "Kredi kartı, ödeme, banka, alışveriş, kart, abonelik",
      },
      currency: { en: "Currency, finance, money", tr: "Para birimi, döviz, para, kur, finans" },
      "dollar-sign": { en: "Dollar sign", tr: "Dolar işareti, para, döviz, ücret, fiyat" },
      "emirati-dirham": {
        en: "Emirati dirham, aed, arab emirates dirham, uae, United Arab Emirates, middle east, gulf, exchange rate",
        tr: "BAE dirhemi, para birimi, dubai, birleşik arap emirlikleri, döviz",
      },
      euro: { en: "Euro", tr: "Avro, euro, para birimi, döviz, avrupa, kur" },
      gem: {
        en: "Gem, diamond, crystal, ruby, jewellery, price, special, present, gift, ring, wedding, proposal, marriage, rubygems, premium, vip, exclusive, pro",
        tr: "Mücevher, elmas, pırlanta, takı, değerli taş, kuyumcu",
      },
      "georgian-lari": {
        en: "Georgian lari",
        tr: "Gürcü larisi, para birimi, gürcistan, döviz, kur",
      },
      "hand-coins": {
        en: "Hand coins, savings, banking, money, finance, offers, mortgage, payment, received, wage, payroll, allowance, pocket money, handout, pennies, loan, lending, borrow, debt, salary",
        tr: "Eldeki paralar, ödeme, maaş, bahşiş, tahsilat, tasarruf",
      },
      handshake: {
        en: "Handshake, agreement, partnership, deal, business, assistance, cooperation, friendship, union, terms",
        tr: "El sıkışma, anlaşma, ortaklık, iş birliği, tokalaşma, müşteri",
      },
      "indian-rupee": {
        en: "Indian rupee",
        tr: "Hindistan rupisi, para birimi, hindistan, döviz, kur",
      },
      "japanese-yen": { en: "Japanese yen", tr: "Japon yeni, para birimi, japonya, döviz, kur" },
      "kazakh-tenge": {
        en: "Kazakh tenge, kazakhstan",
        tr: "Kazak tengesi, para birimi, kazakistan, döviz, kur",
      },
      "nepali-rupee": {
        en: "Nepali rupee, nepal, rupee, npr",
        tr: "Nepal rupisi, para birimi, nepal, döviz, kur",
      },
      nfc: {
        en: "Nfc, contactless, payment, near-field communication",
        tr: "Temassız, nfc, temassız ödeme, kart okutma, yakın alan",
      },
      "nigerian-naira": {
        en: "Nigerian naira, nigeria, nigerian, ngn",
        tr: "Nijerya nairası, para birimi, nijerya, döviz, kur",
      },
      "philippine-peso": {
        en: "Philippine peso, peso, php",
        tr: "Filipin pesosu, para birimi, filipinler, döviz, kur",
      },
      "piggy-bank": {
        en: "Piggy bank, money, savings, budget",
        tr: "Kumbara, birikim, tasarruf, para, bütçe",
      },
      "pound-sterling": {
        en: "Pound sterling",
        tr: "İngiliz sterlini, para birimi, pound, ingiltere, döviz",
      },
      "russian-ruble": { en: "Russian ruble", tr: "Rus rublesi, para birimi, rusya, döviz, kur" },
      "saudi-riyal": { en: "Saudi riyal", tr: "Suudi riyali, para birimi, arabistan, umre, döviz" },
      "smartphone-nfc": {
        en: "Smartphone nfc, contactless, payment, near-field communication",
        tr: "Temassız ödeyen telefon, nfc, mobil ödeme, cep telefonu",
      },
      "turkish-lira": { en: "Turkish lira", tr: "Türk lirası, para birimi, türkiye, ücret, fiyat" },
      vault: {
        en: "Vault, safe, lockbox, deposit, locker, coffer, strongbox, safety, secure, storage, valuables, bank",
        tr: "Kasa, para kasası, güvenli saklama, değerli eşya, banka",
      },
      wallet: {
        en: "Wallet, money, finance, pocket, budget",
        tr: "Cüzdan, para, bütçe, ödeme, harcama",
      },
      "wallet-cards": {
        en: "Wallet cards, wallet, cards, banking, cash, debit, transport, credit, purchase, payment, shopping, retail, consumer, cc",
        tr: "Kartlı cüzdan, kredi kartı, ödeme, banka kartı, para",
      },
      "wallet-minimal": { en: "Wallet minimal", tr: "Sade cüzdan, para, bütçe, ödeme, harcama" },
    },
  },
  {
    id: "charts",
    name: { en: "Charts", tr: "Grafikler" },
    icons: {
      "chart-area": { en: "Chart area", tr: "Alan grafiği, istatistik, rapor, veri, analiz" },
      "chart-bar": {
        en: "Chart bar, categorical, comparison",
        tr: "Yatay çubuk grafik, istatistik, karşılaştırma, rapor, veri",
      },
      "chart-bar-big": {
        en: "Chart bar big",
        tr: "Kalın yatay çubuk grafik, istatistik, rapor, veri",
      },
      "chart-bar-decreasing": {
        en: "Chart bar decreasing, trending down",
        tr: "Azalan yatay çubuklar, düşüş, grafik, istatistik, rapor",
      },
      "chart-bar-increasing": {
        en: "Chart bar increasing, trending up",
        tr: "Artan yatay çubuklar, yükseliş, grafik, istatistik, rapor",
      },
      "chart-bar-stacked": {
        en: "Chart bar stacked, multivariate",
        tr: "Yığılmış yatay çubuklar, grafik, istatistik, dağılım, rapor",
      },
      "chart-bell-curve": {
        en: "Chart bell curve, distribution, normal distribution, gaussian, probability, frequency, density, symmetric, standard deviation",
        tr: "Çan eğrisi, normal dağılım, istatistik, olasılık, not dağılımı",
      },
      "chart-candlestick": {
        en: "Chart candlestick, trading, trader, financial, markets, portfolio, assets, prices, value, valuation, commodities, currencies, currency, stocks, exchange, hedge fund",
        tr: "Mum grafiği, borsa, hisse, yatırım, kripto, fiyat",
      },
      "chart-column": {
        en: "Chart column, categorical, comparison",
        tr: "Sütun grafik, istatistik, karşılaştırma, rapor, satış",
      },
      "chart-column-big": {
        en: "Chart column big",
        tr: "Kalın sütun grafik, istatistik, rapor, veri",
      },
      "chart-column-decreasing": {
        en: "Chart column decreasing, trending down",
        tr: "Azalan sütunlar, düşüş, grafik, istatistik, rapor",
      },
      "chart-column-increasing": {
        en: "Chart column increasing, trending up",
        tr: "Artan sütunlar, yükseliş, büyüme, grafik, satış",
      },
      "chart-column-stacked": {
        en: "Chart column stacked, multivariate",
        tr: "Yığılmış sütunlar, grafik, istatistik, dağılım, rapor",
      },
      "chart-gantt": {
        en: "Chart gantt, timeline, planning, projects, manage, overview, roadmap, plan, deadline, date, event, range, period, productivity, work, agile",
        tr: "Gantt şeması, proje planı, zaman çizelgesi, takvim, yol haritası",
      },
      "chart-line": { en: "Chart line", tr: "Çizgi grafik, eğilim, istatistik, gelişme, rapor" },
      "chart-network": {
        en: "Chart network, cluster, web",
        tr: "Ağ grafiği, bağlantılar, ilişkiler, küme, şebeke",
      },
      "chart-no-axes-column": {
        en: "Chart no axes column",
        tr: "Eksensiz sütun grafik, istatistik, rapor, sıralama, anket",
      },
      "chart-no-axes-column-decreasing": {
        en: "Chart no axes column decreasing, trending down",
        tr: "Eksensiz azalan sütunlar, düşüş, grafik, sinyal",
      },
      "chart-no-axes-column-increasing": {
        en: "Chart no axes column increasing, trending up",
        tr: "Eksensiz artan sütunlar, yükseliş, grafik, sinyal, büyüme",
      },
      "chart-no-axes-combined": {
        en: "Chart no axes combined, trending up",
        tr: "Eksensiz karma grafik, büyüme, yükseliş, analiz, rapor",
      },
      "chart-no-axes-gantt": {
        en: "Chart no axes gantt, intentions, code, coding",
        tr: "Eksensiz Gantt şeması, proje planı, zaman çizelgesi, görevler",
      },
      "chart-pie": { en: "Chart pie", tr: "Pasta grafik, oran, yüzde, dağılım, pay, bütçe" },
      "chart-quadrant": {
        en: "Chart quadrant, quadrant, chart, chart-scatter, scatter plot, 2x2, matrix, segmentation, correlation, comparison, risk, swot, clustering",
        tr: "Dört bölgeli grafik, matris, risk analizi, önceliklendirme, karşılaştırma",
      },
      "chart-radar": {
        en: "Chart radar, radar, chart, shape, gem, mineral, pentagon, multidimensional, performance, comparison, profile, attributes",
        tr: "Radar grafik, performans, karşılaştırma, profil, beceri",
      },
      "chart-scatter": {
        en: "Chart scatter",
        tr: "Dağılım grafiği, noktalar, istatistik, analiz, veri",
      },
      "chart-spline": {
        en: "Chart spline, curve, continuous, smooth, polynomial, quadratic, function, interpolation",
        tr: "Eğri grafik, eğilim, fonksiyon, istatistik, rapor",
      },
      "diagram-flow-horizontal": {
        en: "Diagram flow horizontal, mind map, visualization, brainstorm, brainstorming, ideas, concepts, planning, hierarchy, branches, organization, tree, workflow, flowchart, process, process mapping, sequence",
        tr: "Yatay akış şeması, zihin haritası, fikirler, planlama, beyin fırtınası",
      },
      "diagram-flow-vertical": {
        en: "Diagram flow vertical, flowchart, workflow, hierarchy, branches, tree, parent, child, process, sequence, decision tree",
        tr: "Dikey akış şeması, iş akışı, süreç, karar ağacı, hiyerarşi",
      },
      "diagram-sankey": {
        en: "Diagram sankey, sankey, chart, diagram, flow, change, movement, intersection, road, dataflow, streams, links, transfer, allocation, distribution, energy, resources, budget, conversion, throughput",
        tr: "Sankey diyagramı, akış, dağılım, grafik, geçiş",
      },
      "file-chart-column": {
        en: "File chart column",
        tr: "Sütun grafikli dosya, rapor, istatistik, analiz, belge",
      },
      "file-chart-column-increasing": {
        en: "File chart column increasing, trending up",
        tr: "Artan grafikli dosya, rapor, büyüme, satış raporu, analiz",
      },
      "file-chart-line": {
        en: "File chart line",
        tr: "Çizgi grafikli dosya, rapor, eğilim, analiz, belge",
      },
      "file-chart-pie": {
        en: "File chart pie",
        tr: "Pasta grafikli dosya, rapor, dağılım, bütçe raporu, analiz",
      },
      "folder-kanban": {
        en: "Folder kanban, projects, manage, overview, board, tickets, issues, roadmap, plan, intentions, productivity, work, agile, code, coding, project, root",
        tr: "Proje klasörü, kanban, pano, görevler, plan",
      },
      gauge: {
        en: "Gauge, dashboard, dial, meter, speed, pressure, measure, level",
        tr: "Gösterge, hız, kadran, performans, kilometre, basınç",
      },
      "graph-path": {
        en: "Graph path, line, dot, analysis, branch, branching, merging, converging, trail, route, analytics, timeline, waypoint, milestone, tracking, trend, sequence",
        tr: "Yol grafiği, rota, dallanma, analiz, düğümler",
      },
      "graph-ring": {
        en: "Graph ring, cycle, loop, replication, consensus, cluster, peer-to-peer, p2p, mesh, distributed, decentralized, decentralization, ring topology, circular network",
        tr: "Halka ağ, döngü, dağıtık, bağlantı, düğümler",
      },
      "graph-star": {
        en: "Graph star, mind map, hub, dependencies, bonds, cluster, thoughts, ideas, concepts, molecule",
        tr: "Yıldız ağ, zihin haritası, fikirler, merkez, bağlantılar",
      },
      kanban: {
        en: "Kanban, projects, manage, overview, board, tickets, issues, roadmap, plan, intentions, productivity, work, agile, code, coding",
        tr: "Kanban panosu, proje, görevler, iş takibi, plan",
      },
      "square-chart-gantt": {
        en: "Square chart gantt, intentions, code, coding, toolbar, button",
        tr: "Karede Gantt şeması, proje planı, zaman çizelgesi, görevler",
      },
      "square-dashed-kanban": {
        en: "Square dashed kanban, projects, manage, overview, board, tickets, issues, roadmap, plan, intentions, productivity, work, agile, draft, template, boilerplate, code, coding",
        tr: "Kesik karede kanban, proje panosu, görevler, taslak plan",
      },
      "square-kanban": {
        en: "Square kanban, projects, manage, overview, board, tickets, issues, roadmap, plan, intentions, productivity, work, agile, code, coding, toolbar, button",
        tr: "Karede kanban, proje panosu, görevler, iş takibi",
      },
      "square-kanban-plus": {
        en: "Square kanban plus, board, project, add, create, plus, agile, tickets, issues, productivity, columns, workflow, planning, dashboard, workspace, collaboration, cards",
        tr: "Karede kanban ekle, yeni proje, pano oluştur, görev ekle",
      },
      "trending-down": { en: "Trending down", tr: "Düşüş eğilimi, azalma, zarar, grafik, trend" },
      "trending-up": {
        en: "Trending up",
        tr: "Yükseliş eğilimi, artış, büyüme, kazanç, grafik, trend",
      },
      "trending-up-down": {
        en: "Trending up down, arrows, estimated, indeterminate, data fluctuation, uncertain, forecast, variable, prediction, dynamic, volatile",
        tr: "Dalgalı eğilim, belirsiz, tahmin, inişli çıkışlı, borsa",
      },
    },
  },
  {
    id: "communication",
    name: { en: "Communication", tr: "İletişim" },
    icons: {
      "audio-lines": {
        en: "Audio lines, graphic equaliser, sound, noise, listen, hearing, hertz, frequency, wavelength, vibrate, sine, synthesizer, synthesiser, levels, track, music, playback, radio, broadcast, airwaves, voice, vocals, singer, song",
        tr: "Ses çizgileri, ekolayzer, müzik, ses kaydı, frekans, dinle",
      },
      "audio-lines-off": {
        en: "Audio lines off, audio, mute, silence, equalizer, equaliser, waveform",
        tr: "Ses çizgileri kapalı, sessiz, sustur, ses yok",
      },
      "audio-lines-x": {
        en: "Audio lines x, mute, silence, equalizer, equaliser, waveform",
        tr: "Çarpılı ses çizgileri, sessiz, sustur, ses hatası",
      },
      "audio-waveform": {
        en: "Audio waveform, sound, noise, listen, hearing, hertz, frequency, wavelength, vibrate, sine, synthesizer, synthesiser, levels, track, music, playback, radio, broadcast, airwaves, voice, vocals, singer, song",
        tr: "Ses dalgası, müzik, ses kaydı, frekans, titreşim, podcast",
      },
      "book-user": {
        en: "Book user, family, friends, acquaintances, details, addresses, phone numbers, directory, listing, networking",
        tr: "Adres defteri, rehber, kişiler, telefon numaraları, arkadaşlar, aile",
      },
      "circle-fading-plus": {
        en: "Circle fading plus, stories, social media, sharing, content",
        tr: "Solan dairede artı, hikaye ekle, durum paylaş, sosyal medya",
      },
      contact: {
        en: "Contact, user, person, family, friend, acquaintance, listing, networking",
        tr: "Kişi kartı, rehber, kartvizit, iletişim, arkadaş",
      },
      "contact-round": {
        en: "Contact round",
        tr: "Yuvarlak kişi kartı, rehber, kartvizit, iletişim, kişi",
      },
      headset: {
        en: "Headset, music, audio, sound, gaming, headphones, call, center, phone, telephone, voip, video, customer service, customer support, helpdesk",
        tr: "Mikrofonlu kulaklık, çağrı merkezi, müşteri hizmetleri, destek, oyun",
      },
      "message-circle": {
        en: "Message circle, comment, chat, conversation, dialog, feedback, speech bubble",
        tr: "Yuvarlak mesaj balonu, sohbet, yorum, konuşma, mesajlaşma",
      },
      "message-circle-check": {
        en: "Message circle check, moderate",
        tr: "Onaylı yuvarlak mesaj, sohbet, yanıtlandı, çözüldü, iletildi",
      },
      "message-circle-code": {
        en: "Message circle code, code review",
        tr: "Kodlu yuvarlak mesaj, kod inceleme, yazılım, yorum",
      },
      "message-circle-dashed": {
        en: "Message circle dashed, draft",
        tr: "Kesik çizgili yuvarlak mesaj, taslak mesaj, bekleyen, sohbet",
      },
      "message-circle-dashed-check": {
        en: "Message circle dashed check, pending, provisional, verification, confirmation, status, approval, moderate, resolved",
        tr: "Onaylı kesik yuvarlak mesaj, geçici onay, bekleyen, taslak",
      },
      "message-circle-heart": {
        en: "Message circle heart, positive, interest, valentine, dating, date",
        tr: "Kalpli yuvarlak mesaj, aşk, sevgi, teşekkür, olumlu yorum",
      },
      "message-circle-more": {
        en: "Message circle more, typing, writing, responding, ellipsis, etc, et cetera, ..., …",
        tr: "Üç noktalı yuvarlak mesaj, yazıyor, bekliyor, sohbet",
      },
      "message-circle-off": {
        en: "Message circle off, silence, mute, moderate",
        tr: "Yuvarlak mesaj kapalı, sessiz, yorum kapalı, sohbet yok",
      },
      "message-circle-plus": {
        en: "Message circle plus",
        tr: "Yuvarlak mesaj ekle, yeni sohbet, yorum ekle, mesaj yaz",
      },
      "message-circle-question-mark": {
        en: "Message circle question mark",
        tr: "Sorulu yuvarlak mesaj, soru sor, yardım, destek, sss",
      },
      "message-circle-reply": {
        en: "Message circle reply, reply, response",
        tr: "Yuvarlak mesajı yanıtla, cevap, geri dönüş, sohbet",
      },
      "message-circle-text": {
        en: "Message circle text, speech, bubble, sms, texting, messaging, dm, discussion, thread, transcript, written, support, chatbot",
        tr: "Yazılı yuvarlak mesaj, sms, sohbet, metin, yorum",
      },
      "message-circle-x": {
        en: "Message circle x, silence, mute, moderate",
        tr: "Çarpılı yuvarlak mesaj, mesajı sil, sohbeti kapat, iptal",
      },
      "message-square": {
        en: "Message square, comment, chat, conversation, dialog, feedback, speech bubble",
        tr: "Köşeli mesaj balonu, sohbet, yorum, konuşma, mesajlaşma",
      },
      "message-square-check": {
        en: "Message square check, moderate",
        tr: "Onaylı köşeli mesaj, yanıtlandı, çözüldü, iletildi, sohbet",
      },
      "message-square-code": {
        en: "Message square code, code review",
        tr: "Kodlu köşeli mesaj, kod inceleme, yazılım, yorum",
      },
      "message-square-dashed": {
        en: "Message square dashed, draft",
        tr: "Kesik çizgili köşeli mesaj, taslak mesaj, bekleyen, sohbet",
      },
      "message-square-diff": {
        en: "Message square diff, add, patch, difference, plus, minus, plus-minus, math, code review, coding, version control, git",
        tr: "Artı eksili köşeli mesaj, değişiklik yorumu, fark, kod inceleme",
      },
      "message-square-heart": {
        en: "Message square heart, positive, interest, valentine, dating, date",
        tr: "Kalpli köşeli mesaj, aşk, sevgi, teşekkür, olumlu yorum",
      },
      "message-square-more": {
        en: "Message square more, typing, writing, responding, ellipsis, etc, et cetera, ..., …",
        tr: "Üç noktalı köşeli mesaj, yazıyor, bekliyor, sohbet",
      },
      "message-square-off": {
        en: "Message square off, silence, mute, moderate",
        tr: "Köşeli mesaj kapalı, sessiz, yorum kapalı, sohbet yok",
      },
      "message-square-plus": {
        en: "Message square plus, suggest, suggestion",
        tr: "Köşeli mesaj ekle, yeni sohbet, öneri, yorum ekle",
      },
      "message-square-quote": {
        en: "Message square quote, blockquote, quotation, indent, reply, response",
        tr: "Alıntılı köşeli mesaj, müşteri yorumu, söz, referans, tırnak",
      },
      "message-square-reply": {
        en: "Message square reply, reply, response",
        tr: "Köşeli mesajı yanıtla, cevap, geri dönüş, sohbet",
      },
      "message-square-share": {
        en: "Message square share, network, forward",
        tr: "Köşeli mesajı paylaş, ilet, yönlendir, gönder",
      },
      "message-square-text": {
        en: "Message square text",
        tr: "Yazılı köşeli mesaj, sms, sohbet, metin, yorum",
      },
      "message-square-x": {
        en: "Message square x, silence, mute, moderate",
        tr: "Çarpılı köşeli mesaj, mesajı sil, sohbeti kapat, iptal",
      },
      "messages-circle": {
        en: "Messages circle, comment, chat, conversation, dialog, feedback, speech bubbles, copy, multiple, discussion, interview, debate, group, group chat, threads, unread, bubble, messaging",
        tr: "Yuvarlak mesaj balonları, sohbetler, konuşma, tartışma, görüşme",
      },
      "messages-square": {
        en: "Messages square, comment, chat, conversation, dialog, feedback, speech bubbles, copy, multiple, discussion, interview, debate",
        tr: "Köşeli mesaj balonları, sohbetler, konuşma, tartışma, forum",
      },
      mic: {
        en: "Mic, record, sound, listen, radio, podcast, microphone",
        tr: "Mikrofon, ses kaydı, konuşma, podcast, radyo",
      },
      "mic-audio-lines": {
        en: "Mic audio lines, audio, waveform, sound waves, talk, voice, speech, stream, recording, transcription, dictation, voice assistant, noise cancellation, sound processing",
        tr: "Ses çizgili mikrofon, sesli yazma, kayıt, dikte, konuşma",
      },
      "mic-off": { en: "Mic off, mute", tr: "Mikrofon kapalı, sessiz, ses kapalı, sustur" },
      newspaper: {
        en: "Newspaper, news, feed, home, magazine, article, headline",
        tr: "Gazete, haber, basın, makale, bülten, manşet",
      },
      "notebook-tabs": {
        en: "Notebook tabs, people, family, friends, acquaintances, contacts, details, addresses, phone numbers, directory, listing, networking, alphabetical, a-z",
        tr: "Ayraçlı defter, adres defteri, rehber, kişiler, fihrist",
      },
      projector: {
        en: "Projector, cinema, film, movie, home video, presentation, slideshow, office, meeting, project, planning",
        tr: "Projektör, sunum, film, sinema, toplantı, perde",
      },
      tv: {
        en: "Tv, television, stream, display, widescreen, high-definition, hd, 1080p, 4k, 8k, smart, digital, video, entertainment, showtime, channels, terrestrial, satellite, cable, broadcast, live, frequency, tune, scan, aerial, receiver, transmission, signal, connection, connectivity",
        tr: "Televizyon, dizi, yayın, kanal, ekran, film",
      },
      voicemail: {
        en: "Voicemail, phone, cassette, tape, reel, recording, audio",
        tr: "Sesli mesaj, telesekreter, telefon, ses kaydı",
      },
      volume: { en: "Volume, music, sound, mute, speaker", tr: "Hoparlör, ses, müzik, ses düzeyi" },
      "volume-1": { en: "Volume 1", tr: "Kısık ses, hoparlör, ses azalt, müzik" },
      "volume-2": { en: "Volume 2", tr: "Yüksek ses, hoparlör, ses aç, müzik" },
      "volume-off": { en: "Volume off", tr: "Ses kapalı, hoparlör, sessiz, sustur" },
      "volume-x": { en: "Volume x", tr: "Çarpılı hoparlör, sessiz, sustur, ses yok" },
      webcam: {
        en: "Webcam, camera, security",
        tr: "Web kamerası, görüntülü görüşme, toplantı, bilgisayar, kamera",
      },
      "webcam-off": {
        en: "Webcam off",
        tr: "Web kamerası kapalı, görüntü yok, kamera kapalı, gizlilik",
      },
    },
  },
  {
    id: "mail",
    name: { en: "Mail", tr: "Posta" },
    icons: {
      archive: {
        en: "Archive, index, backup, box, storage, records",
        tr: "Arşiv, yedek, depolama, eski kayıtlar, kutu, dosyalama",
      },
      "archive-arrow-down": {
        en: "Archive arrow down, unarchive, email, download, save",
        tr: "Arşive indir, kaydet, yedekle, depola, indirme",
      },
      "archive-arrow-up": {
        en: "Archive arrow up, unarchive",
        tr: "Arşivden çıkar, geri yükle, geri al, kutu",
      },
      "archive-x": {
        en: "Archive x, junk",
        tr: "Çarpılı arşiv, arşivi sil, istenmeyen, çöp, kutu",
      },
      "at-sign": {
        en: "At sign, mention, at, email, message, @",
        tr: "Et işareti, e-posta, bahset, kuyruklu a, etiketleme, adres",
      },
      forward: {
        en: "Forward, send, share, email, redirect",
        tr: "İlet, yönlendir, paylaş, gönder, e-posta",
      },
      inbox: { en: "Inbox, email", tr: "Gelen kutusu, e-posta, mesajlar, posta, gelenler" },
      mail: {
        en: "Mail, email, message, letter, unread",
        tr: "Posta, e-posta, mektup, mesaj, zarf, mail",
      },
      "mail-badge": {
        en: "Mail badge, certified, registered, seal, stamp, verified, envelope, rosette, signed, official, delivery",
        tr: "Rozetli posta, iadeli taahhütlü, resmi yazı, e-posta, mühürlü",
      },
      "mail-check": {
        en: "Mail check, subscribe, delivered, read",
        tr: "Onaylı posta, teslim edildi, e-posta okundu, abone olundu",
      },
      "mail-clock": {
        en: "Mail clock, scheduled, send later, delivery, reminder, outgoing",
        tr: "Zamanlanmış posta, sonra gönder, e-posta, bekleyen, hatırlatma",
      },
      "mail-dot": {
        en: "Mail dot, mail, envelope, communication, post, send, address",
        tr: "Noktalı posta, yeni e-posta, okunmamış, mektup",
      },
      "mail-exclamation-point": {
        en: "Mail exclamation point, delivery error",
        tr: "Ünlemli posta, e-posta hatası, önemli posta, teslim edilemedi",
      },
      "mail-minus": { en: "Mail minus", tr: "Posta çıkar, e-posta sil, abonelikten çık, kaldır" },
      "mail-open": {
        en: "Mail open, read",
        tr: "Açılmış posta, okundu, e-posta, mektup, davetiye",
      },
      "mail-pen": { en: "Mail pen, reply", tr: "Kalemli posta, e-posta yaz, yanıtla, mektup yaz" },
      "mail-plus": {
        en: "Mail plus, compose, invite, invitation",
        tr: "Posta ekle, yeni e-posta, davet et, mektup yaz",
      },
      "mail-question-mark": {
        en: "Mail question mark, delivery, undelivered",
        tr: "Soru işaretli posta, bilinmeyen e-posta, teslim durumu, soru",
      },
      "mail-search": { en: "Mail search", tr: "Postada ara, e-posta bul, gelen kutusu, arama" },
      "mail-send": {
        en: "Mail send, send, resend, retry, invite, invitation, outgoing, outbox, submit, delivery, dispatch",
        tr: "Posta gönder, e-posta, davet, giden kutusu, yolla",
      },
      "mail-x": { en: "Mail x", tr: "Çarpılı posta, e-posta sil, teslim edilemedi, spam" },
      mailbox: {
        en: "Mailbox, emails, messages, letters, mailing list, newsletter",
        tr: "Posta kutusu, mektup, e-posta, bülten, adres",
      },
      mails: {
        en: "Mails, emails, messages, letters, multiple, mailing list, newsletter, copy",
        tr: "Postalar, e-postalar, mektuplar, bülten, toplu gönderim",
      },
      paperclip: {
        en: "Paperclip, attachment, file",
        tr: "Ataç, ek, dosya ekle, kırtasiye, iliştir",
      },
      reply: { en: "Reply, email", tr: "Yanıtla, cevap, geri dönüş, e-posta" },
      "reply-all": { en: "Reply all", tr: "Tümünü yanıtla, herkese cevap, e-posta, grup yanıtı" },
      send: {
        en: "Send, email, message, mail, paper airplane, paper aeroplane, submit, invite, invitation",
        tr: "Gönder, mesaj, kağıt uçak, e-posta, ilet",
      },
      "send-horizontal": { en: "Send horizontal", tr: "Sağa gönder, mesaj, kağıt uçak, ilet" },
      trash: {
        en: "Trash, empty, deletion, cleanup, junk, garbage, bin, waste, recycle, discard, rubbish",
        tr: "Çöp kutusu, sil, çöp, atık, kaldır, temizle",
      },
      "trash-off": {
        en: "Trash off, trash, prevent, locked, protected",
        tr: "Üstü çizili çöp kutusu, silinemez, silme kapalı, korumalı",
      },
    },
  },
  {
    id: "people",
    name: { en: "People", tr: "İnsanlar" },
    icons: {
      baby: {
        en: "Baby, child, childproof, children",
        tr: "Bebek, çocuk, doğum, aile, yenidoğan, bakım",
      },
      "circle-person-arms-spread": {
        en: "Circle person arms spread, universal access, accessibility, disability, disabled, dda, inclusive, universal, human, people",
        tr: "Kolları açık kişi, erişilebilirlik, engelli, kapsayıcı, insan",
      },
      "folder-users": {
        en: "Folder users, shared, document, group, team, permission, access, collaboration, organization",
        tr: "Ekip klasörü, ortak, paylaşılan, grup, takım",
      },
      "hand-platter": {
        en: "Hand platter, waiter, waitress, restaurant, table service, served, dinner, dining, meal, course, luxury",
        tr: "Servis yapan el, garson, restoran, ikram, tepsi, yemek",
      },
      mars: {
        en: "Mars, gender, sex, male, masculine, man, boy",
        tr: "Erkek simgesi, mars, cinsiyet, adam, bay",
      },
      "mars-stroke": {
        en: "Mars stroke, gender, androgyne, transgender",
        tr: "Çizgili erkek simgesi, cinsiyet, trans, androjen",
      },
      "non-binary": {
        en: "Non binary, gender, nonbinary, enby",
        tr: "İkili olmayan cinsiyet, nonbinary, cinsiyet kimliği, lgbt",
      },
      person: {
        en: "Person, upright, posture, stance, idle, activity, accessibility, passenger",
        tr: "Ayakta duran kişi, insan, kullanıcı, yolcu, duruş",
      },
      "person-arms-spread": {
        en: "Person arms spread, accessibility, inclusion, universal, stretching, posture, balance, anatomy, measurements",
        tr: "Kollarını açmış kişi, erişilebilirlik, esneme, denge, insan",
      },
      "person-cycling": {
        en: "Person cycling, bicycle, bike, cyclist, ride, pedal, race, road race, track, velodrome, bmx, mountain bike, time trial, triathlon, olympics, athlete, commute, transport, trip, exercise, fitness, bicycling, bicyclist, biking, rider",
        tr: "Bisiklet süren kişi, bisikletçi, spor, pedal, tur",
      },
      "person-ellipse": {
        en: "Person ellipse, street view, street, panorama, panoramic, 360, maps, location, navigation, viewpoint, virtual tour, street-level, 360-degree, immersive, exploration",
        tr: "Zeminde duran kişi, sokak görünümü, panorama, harita, sanal tur",
      },
      "person-height": {
        en: "Person height, measurement, stature, tall, short, growth, ruler, scale, sizing, centimeters, cm, feet, inches, bmi, anthropometry, body measurements, body mass index",
        tr: "Boy ölçümü, uzunluk, büyüme, santim, kısa, uzun",
      },
      "person-running": {
        en: "Person running, run, jogging, jog, sprint, marathon, athletics, track, relay, triathlon, olympics, race, pace, exercise, fitness, cardio, athlete, runner, cross-country, endurance, road running, treadmill",
        tr: "Koşan kişi, koşu, spor, maraton, acele, atletizm",
      },
      "person-sitting": {
        en: "Person sitting, seated, seat, chair, rest, sedentary, posture, ergonomics, passenger, waiting, sit, sitter, occupant",
        tr: "Oturan kişi, koltuk, bekleme, dinlenme, yolcu",
      },
      "person-swimming": {
        en: "Person swimming, swim, swimmer, pool, water, aquatic, freestyle, backstroke, breaststroke, butterfly, medley, open water, triathlon, olympics, laps, exercise, fitness",
        tr: "Yüzen kişi, yüzme, havuz, deniz, spor",
      },
      "person-walking": {
        en: "Person walking, walk, pedestrian, steps, stroll, hike, hiking, footpath, fitness, exercise, ambulation, trekking, trail, outdoors",
        tr: "Yürüyen kişi, yürüyüş, yaya, adım, egzersiz",
      },
      "person-walking-cane": {
        en: "Person walking cane, white cane, blind, blindness, low vision, visual impairment, accessibility, orientation, mobility, independence, pedestrian, tactile, guidance, mobility aid, wayfinding, vision loss, visually impaired",
        tr: "Beyaz bastonlu kişi, görme engelli, erişilebilirlik, yaya",
      },
      "person-walking-stick": {
        en: "Person walking stick, cane, support, balance, assistance, assisted, rehabilitation, physiotherapy, accessibility, disability, mobility, mobility aid, walking aid, limited mobility",
        tr: "Bastonlu yürüyen kişi, yaşlı, destek, fizik tedavi, erişilebilirlik",
      },
      "person-wheelchair": {
        en: "Person wheelchair, accessibility, accessible, disability, disabled, seating, parking, ramp, assistance",
        tr: "Tekerlekli sandalyedeki kişi, engelli, erişilebilirlik, rampa, engelli park yeri",
      },
      "person-wheelchair-mobility": {
        en: "Person wheelchair mobility, accessibility, accessible, disability, disabled, dda, independence, active, adaptive, adaptive sports, propulsion",
        tr: "Tekerlekli sandalye süren kişi, engelli, erişilebilirlik, bağımsız, engelli sporu",
      },
      "persons-holding-hands": {
        en: "Persons holding hands, together, pair, couple, relationship, friendship, companionship, partnership, family, community, support, unity, connection, solidarity, togetherness, bond, cooperation",
        tr: "El ele tutuşan kişiler, çift, arkadaş, sevgili, aile, dayanışma",
      },
      "smartphone-user-round": {
        en: "Smartphone user round, avatar, owner, authentication",
        tr: "Telefonda kullanıcı, mobil hesap, profil, cihaz sahibi, doğrulama",
      },
      transgender: {
        en: "Transgender, gender, inclusive",
        tr: "Trans simgesi, cinsiyet, transgender, kapsayıcılık, lgbt",
      },
      "user-group": {
        en: "User group, group, team, community, membership, collaboration, organization, directory, staff, family, ancestry, ancestors, lineage, parents",
        tr: "Kullanıcı grubu, ekip, takım, topluluk, personel, aile",
      },
      "user-round-arrow-left": {
        en: "User round arrow left, assign, move, give, setup, self, me, myself, avatar, incoming, recipient, assignee, inbound",
        tr: "Sol oklu yuvarlak kullanıcı, kişiye ata, devret, bana ver",
      },
      "user-round-clock": {
        en: "User round clock, log, recent, activity, session, avatar, badge, reminder, audit",
        tr: "Saatli yuvarlak kullanıcı, mesai, son etkinlik, bekleyen kişi, vardiya",
      },
      "user-round-group": {
        en: "User round group, group, team, community, membership, collaboration, organization, directory, staff, family, ancestry, ancestors, lineage, parents",
        tr: "Yuvarlak kullanıcı grubu, ekip, takım, topluluk, personel, aile",
      },
      "user-shield": {
        en: "User shield, permissions, role",
        tr: "Kalkanlı kullanıcı, yönetici, yetki, hesap güvenliği",
      },
      users: { en: "Users, group", tr: "Kullanıcılar, kişiler, ekip, takım, müşteriler, grup" },
      "users-collaboration": {
        en: "Users collaboration, collaboration, team, communication, cooperative, workspace, peer-to-peer, p2p, shared, delegation, handoff, coauthor",
        tr: "Birlikte çalışan kullanıcılar, iş birliği, ekip, ortak çalışma, takım",
      },
      "users-round": {
        en: "Users round",
        tr: "Yuvarlak kullanıcılar, kişiler, ekip, takım, müşteriler, grup",
      },
      "users-round-collaboration": {
        en: "Users round collaboration, collaboration, team, communication, cooperative, workspace, peer-to-peer, p2p, shared, delegation, handoff, coauthor",
        tr: "Birlikte çalışan yuvarlak kullanıcılar, iş birliği, ekip, ortak çalışma, takım",
      },
      venus: {
        en: "Venus, gender, sex, female, feminine, woman, girl",
        tr: "Kadın simgesi, venüs, cinsiyet, kız, bayan",
      },
      "venus-and-mars": {
        en: "Venus and mars, gender, sex, intersex, androgynous, hermaphrodite",
        tr: "Kadın ve erkek simgesi, cinsiyet, çift, interseks, unisex",
      },
    },
  },
  {
    id: "account",
    name: { en: "Accounts & access", tr: "Hesap ve erişim" },
    icons: {
      "badge-exclamation-point": {
        en: "Badge exclamation point, security, safety, issue",
        tr: "Ünlemli rozet, uyarı, dikkat, sorun, güvenlik",
      },
      ban: {
        en: "Ban, cancel, no, stop, forbidden, prohibited, error, incorrect, mistake, wrong, failure, circle, slash, null, void",
        tr: "Yasak, engelle, dur, iptal, olmaz, girilmez",
      },
      bookmark: {
        en: "Bookmark, save, favorite, favourite, mark, label, attachment, file, stick, pin, read, clip, marker, tag",
        tr: "Yer imi, kaydet, favori, ayraç, sonra oku, işaret",
      },
      "bookmark-check": {
        en: "Bookmark check",
        tr: "Onaylı yer imi, kaydedildi, favorilere eklendi, tamam",
      },
      "bookmark-minus": {
        en: "Bookmark minus",
        tr: "Yer imi çıkar, favoriden kaldır, kaydı sil, ayraç",
      },
      "bookmark-off": {
        en: "Bookmark off, unsaved, unfavorite, unmarked, unlabel, removed, unpin, unread, unclip, untag",
        tr: "Üstü çizili yer imi, kaydedilmemiş, favori değil, işaretsiz",
      },
      "bookmark-plus": { en: "Bookmark plus", tr: "Yer imi ekle, favorilere ekle, kaydet, ayraç" },
      "bookmark-x": { en: "Bookmark x", tr: "Çarpılı yer imi, favoriyi sil, iptal, ayraç" },
      "circle-user": { en: "Circle user", tr: "Dairede kullanıcı, profil, hesap, kişi, avatar" },
      "circle-user-round": {
        en: "Circle user round",
        tr: "Dairede yuvarlak kullanıcı, profil, hesap, kişi, avatar",
      },
      cog: {
        en: "Cog, computing, fixed, build, construction, parts",
        tr: "Dişli çark, ayarlar, mekanik, makine, sistem",
      },
      "file-user": {
        en: "File user, personal information, listing, networking, cover letter, resume, cv, curriculum vitae, application form",
        tr: "Özgeçmiş, cv, başvuru, iş başvurusu, personel dosyası",
      },
      flag: {
        en: "Flag, report, marker, notification, warning, milestone, goal, notice, signal, attention, banner",
        tr: "Bayrak, işaretle, hedef, önemli, bildir, ülke",
      },
      "flag-off": {
        en: "Flag off, unflag, unmark",
        tr: "Üstü çizili bayrak, işareti kaldır, önemsiz, bayraksız",
      },
      "folder-user": {
        en: "Folder user, document, home folder, shared, access, owner",
        tr: "Kişisel klasör, kullanıcı, müşteri dosyası, personel, profil",
      },
      "log-in": {
        en: "Log in, sign in, arrow, enter, auth",
        tr: "Giriş yap, oturum aç, hesap, gir",
      },
      "log-out": {
        en: "Log out, sign out, arrow, exit, auth, quit",
        tr: "Çıkış yap, oturumu kapat, hesap, ayrıl",
      },
      settings: { en: "Settings", tr: "Ayarlar, dişli, seçenekler, tercihler, yapılandırma" },
      "settings-2": {
        en: "Settings 2, slider",
        tr: "Sürgülü ayarlar, tercihler, filtre, seçenekler",
      },
      "sliders-horizontal": {
        en: "Sliders horizontal, settings, filters, controls",
        tr: "Yatay sürgüler, ayarlar, filtre, kontrol, denge",
      },
      "sliders-vertical": {
        en: "Sliders vertical, settings, controls",
        tr: "Dikey sürgüler, ayarlar, ses masası, kontrol, ekolayzer",
      },
      "square-arrow-right-enter": {
        en: "Square arrow right enter, left, source, place, ->, sign in, log in, login, join, auth, data flow, node editor, panel",
        tr: "Kareye soldan giriş, sağ ok, giriş yap, katıl, içeri",
      },
      "square-arrow-right-exit": {
        en: "Square arrow right exit, ->, sign out, log out, logout, auth, data flow, node editor, panel, cell, outbound",
        tr: "Kareden sağa çıkış, ok, çıkış yap, ayrıl, dışarı",
      },
      "square-user": { en: "Square user", tr: "Karede kullanıcı, profil, hesap, kişi, vesikalık" },
      "square-user-round": {
        en: "Square user round",
        tr: "Karede yuvarlak kullanıcı, profil, hesap, kişi, vesikalık",
      },
      user: { en: "User", tr: "Kullanıcı, kişi, profil, hesap, müşteri" },
      "user-check": {
        en: "User check, followed, subscribed",
        tr: "Onaylı kullanıcı, takip ediliyor, üye onayı, kabul edildi",
      },
      "user-cog": { en: "User cog", tr: "Kullanıcı ayarları, hesap ayarı, profil, yönetim" },
      "user-exclamation-point": {
        en: "User exclamation point, flagged, suspicious, reported, violation, moderation, account issue, review",
        tr: "Ünlemli kullanıcı, şüpheli hesap, şikayet, hesap sorunu",
      },
      "user-minus": {
        en: "User minus, unfollow, unsubscribe",
        tr: "Kullanıcı çıkar, takipten çık, üyeyi sil, kişi kaldır",
      },
      "user-pen": { en: "User pen", tr: "Kalemli kullanıcı, profili düzenle, kişi bilgisi, hesap" },
      "user-plus": {
        en: "User plus, follow, subscribe, invite, invitation",
        tr: "Kullanıcı ekle, kişi ekle, davet et, takip et, yeni üye",
      },
      "user-question-mark": {
        en: "User question mark, anonymous, unverified, verification",
        tr: "Soru işaretli kullanıcı, bilinmeyen kişi, anonim, doğrulanmamış",
      },
      "user-round": { en: "User round", tr: "Yuvarlak kullanıcı, kişi, profil, hesap, müşteri" },
      "user-round-check": {
        en: "User round check, followed, subscribed",
        tr: "Onaylı yuvarlak kullanıcı, takip ediliyor, üye onayı, kabul edildi",
      },
      "user-round-cog": {
        en: "User round cog",
        tr: "Yuvarlak kullanıcı ayarları, hesap ayarı, profil, yönetim",
      },
      "user-round-exclamation-point": {
        en: "User round exclamation point",
        tr: "Ünlemli yuvarlak kullanıcı, şüpheli hesap, uyarı, hesap sorunu",
      },
      "user-round-minus": {
        en: "User round minus, unfollow, unsubscribe",
        tr: "Yuvarlak kullanıcı çıkar, takipten çık, üyeyi sil, kişi kaldır",
      },
      "user-round-pen": {
        en: "User round pen",
        tr: "Kalemli yuvarlak kullanıcı, profili düzenle, kişi bilgisi, hesap",
      },
      "user-round-plus": {
        en: "User round plus, follow, subscribe, invite, invitation",
        tr: "Yuvarlak kullanıcı ekle, kişi ekle, davet et, takip et, yeni üye",
      },
      "user-round-question-mark": {
        en: "User round question mark",
        tr: "Sorulu yuvarlak kullanıcı, bilinmeyen kişi, anonim, kim",
      },
      "user-round-search": {
        en: "User round search",
        tr: "Yuvarlak kullanıcı ara, kişi bul, aday arama, işe alım",
      },
      "user-round-star": {
        en: "User round star, admin, avatar, moderator, verified, badge, champion",
        tr: "Yıldızlı yuvarlak kullanıcı, seçkin üye, yönetici, favori kişi, lider",
      },
      "user-round-x": {
        en: "User round x, unfollow, unsubscribe",
        tr: "Çarpılı yuvarlak kullanıcı, üyeyi sil, engelle, reddedildi",
      },
      "user-search": { en: "User search", tr: "Kullanıcı ara, kişi bul, aday arama, işe alım" },
      "user-star": {
        en: "User star, admin",
        tr: "Yıldızlı kullanıcı, seçkin üye, yönetici, favori kişi, lider",
      },
      "user-x": {
        en: "User x, unfollow, unsubscribe",
        tr: "Çarpılı kullanıcı, üyeyi sil, engelle, reddedildi",
      },
      "venetian-mask": {
        en: "Venetian mask, mask, masquerade, impersonate, secret, incognito",
        tr: "Venedik maskesi, maske, balo, gizli, karnaval, anonim",
      },
    },
  },
  {
    id: "time",
    name: { en: "Time & calendar", tr: "Zaman ve takvim" },
    icons: {
      calendar: {
        en: "Calendar, day, date, month, year, timestamp, event, birthday, birthdate",
        tr: "Takvim, tarih, gün, ay, randevu, etkinlik",
      },
      "calendar-1": {
        en: "Calendar 1, single, singular, once, 1, first, today",
        tr: "Takvimde bir, ilk gün, bugün, ayın biri, tek gün",
      },
      "calendar-arrow-down": {
        en: "Calendar arrow down",
        tr: "Aşağı oklu takvim, takvimi indir, sırala, tarih",
      },
      "calendar-arrow-left": {
        en: "Calendar arrow left, arrow, previous, past, earlier, reschedule, postpone, schedule, timeline, date picker",
        tr: "Sol oklu takvim, öne al, önceki, geçmiş, erteleme, tarih",
      },
      "calendar-arrow-right": {
        en: "Calendar arrow right, arrow, next, future, upcoming, later, reschedule, postpone, defer, schedule, timeline, appointment",
        tr: "Sağ oklu takvim, ertele, sonraki, ileri tarih, gelecek",
      },
      "calendar-arrow-up": {
        en: "Calendar arrow up",
        tr: "Yukarı oklu takvim, takvimi yükle, sırala, tarih",
      },
      "calendar-check": {
        en: "Calendar check, subscribe, schedule, today",
        tr: "Onaylı takvim, randevu alındı, planlandı, tarih kesin, bugün",
      },
      "calendar-check-2": {
        en: "Calendar check 2",
        tr: "Köşesi onaylı takvim, randevu alındı, planlandı, tarih kesin",
      },
      "calendar-chevrons-left": {
        en: "Calendar chevrons left, arrow, symbol, pointer, indicator, menu, events",
        tr: "Çift sol oklu takvim, geri git, önceki ay, geçmiş",
      },
      "calendar-chevrons-right": {
        en: "Calendar chevrons right, arrow, symbol, pointer, indicator, menu, events",
        tr: "Çift sağ oklu takvim, ileri git, sonraki ay, gelecek",
      },
      "calendar-clock": {
        en: "Calendar clock",
        tr: "Saatli takvim, randevu, zamanlama, son tarih, program",
      },
      "calendar-cog": {
        en: "Calendar cog, events",
        tr: "Takvim ayarları, etkinlik ayarı, düzenle, planlama",
      },
      "calendar-days": {
        en: "Calendar days, week, weekly",
        tr: "Günlü takvim, hafta, haftalık plan, ajanda, günler",
      },
      "calendar-fold": {
        en: "Calendar fold, ics",
        tr: "Kıvrık köşeli takvim, tarih, ajanda, yaprak",
      },
      "calendar-heart": {
        en: "Calendar heart, subscribe, valentines day",
        tr: "Kalpli takvim, yıldönümü, sevgililer günü, düğün, özel gün",
      },
      "calendar-minus": {
        en: "Calendar minus",
        tr: "Takvimden çıkar, etkinliği sil, randevu iptali, tarih",
      },
      "calendar-minus-2": {
        en: "Calendar minus 2",
        tr: "Takvimde eksi, etkinliği sil, tarih kaldır, randevu",
      },
      "calendar-off": {
        en: "Calendar off",
        tr: "Üstü çizili takvim, tatil, izin, etkinlik yok, müsait değil",
      },
      "calendar-plus": {
        en: "Calendar plus, subscribe",
        tr: "Takvime ekle, yeni etkinlik, randevu al, tarih ekle",
      },
      "calendar-plus-2": {
        en: "Calendar plus 2",
        tr: "Takvimde artı, yeni etkinlik, randevu al, tarih ekle",
      },
      "calendar-range": {
        en: "Calendar range, range, period, week, weekly",
        tr: "Tarih aralığı, dönem, haftalık, izin, süre",
      },
      "calendar-rss": {
        en: "Calendar rss, feed, subscribe, subscription, publish, publishing, schedule, events, ics, broadcast, syndication, updates, notifications, upcoming, agenda, public, live, follow, following, digest, channels",
        tr: "Takvim yayını, abone ol, etkinlik akışı, takip",
      },
      "calendar-search": {
        en: "Calendar search, events",
        tr: "Takvimde ara, etkinlik bul, tarih ara, boş gün",
      },
      "calendar-sync": {
        en: "Calendar sync, transfer, backup, subscribe, recurring, schedule, reminder, automatic, auto",
        tr: "Takvim eşitleme, senkron, tekrarlayan, yenile, yedek",
      },
      "calendar-x": {
        en: "Calendar x, busy",
        tr: "Çarpılı takvim, iptal, dolu gün, etkinlik iptali",
      },
      "calendar-x-2": {
        en: "Calendar x 2",
        tr: "Köşesi çarpılı takvim, iptal, etkinlik iptali, randevu silindi",
      },
      calendars: {
        en: "Calendars, date, month, year, event, dates, months, years, events",
        tr: "Takvimler, tarihler, etkinlikler, aylar, ajanda",
      },
      "clipboard-clock": {
        en: "Clipboard clock, log, alarm, reminder, scheduled, time tracking, timesheets, appointment, logbook",
        tr: "Saatli pano, zaman çizelgesi, mesai, puantaj, kayıt, randevu",
      },
      clock: { en: "Clock, alarm", tr: "Saat, zaman, vakit, süre, mesai" },
      "clock-1": { en: "Clock 1", tr: "Saat bir, zaman, vakit, 01.00, 13.00" },
      "clock-10": { en: "Clock 10", tr: "Saat on, zaman, vakit, 10.00, 22.00" },
      "clock-11": { en: "Clock 11", tr: "Saat on bir, zaman, vakit, 11.00, 23.00" },
      "clock-12": {
        en: "Clock 12, noon, midnight",
        tr: "Saat on iki, öğlen, gece yarısı, 12.00, vakit",
      },
      "clock-2": { en: "Clock 2", tr: "Saat iki, zaman, vakit, 02.00, 14.00" },
      "clock-3": { en: "Clock 3", tr: "Saat üç, zaman, vakit, 03.00, 15.00" },
      "clock-4": { en: "Clock 4", tr: "Saat dört, zaman, vakit, 04.00, 16.00" },
      "clock-5": { en: "Clock 5", tr: "Saat beş, zaman, vakit, 05.00, 17.00" },
      "clock-6": { en: "Clock 6", tr: "Saat altı, zaman, vakit, 06.00, 18.00" },
      "clock-7": { en: "Clock 7", tr: "Saat yedi, zaman, vakit, 07.00, 19.00" },
      "clock-8": { en: "Clock 8", tr: "Saat sekiz, zaman, vakit, 08.00, 20.00" },
      "clock-9": { en: "Clock 9", tr: "Saat dokuz, zaman, vakit, 09.00, 21.00" },
      "clock-arrow-down": {
        en: "Clock arrow down",
        tr: "Aşağı oklu saat, zaman, süre azalt, sırala",
      },
      "clock-arrow-left": {
        en: "Clock arrow left, assign, range",
        tr: "Sol oklu saat, önceki saat, geri al, zaman ata",
      },
      "clock-arrow-right": {
        en: "Clock arrow right, range, unassign",
        tr: "Sağ oklu saat, sonraki saat, ertele, ileri al",
      },
      "clock-arrow-up": { en: "Clock arrow up", tr: "Yukarı oklu saat, zaman, süre artır, sırala" },
      "clock-check": { en: "Clock check", tr: "Onaylı saat, zamanında, süre tamam, vakit geldi" },
      "clock-exclamation-point": {
        en: "Clock exclamation point, wrong",
        tr: "Ünlemli saat, geç kaldı, acil, süre uyarısı, son dakika",
      },
      "clock-fading": { en: "Clock fading", tr: "Solan saat, bekleme, süre azalıyor, geçen zaman" },
      "clock-plus": { en: "Clock plus", tr: "Saat ekle, ek süre, zaman ekle, fazla mesai" },
      "clock-x": {
        en: "Clock x, expire, expired, expiry, expiration, timeout, timed out, invalid, session, reservation",
        tr: "Çarpılı saat, süresi doldu, zaman aşımı, gecikti, iptal",
      },
      "file-clock": {
        en: "File clock, log",
        tr: "Saatli dosya, geçmiş, bekleyen belge, kayıt, süreli evrak",
      },
      "folder-clock": { en: "Folder clock", tr: "Saatli klasör, geçmiş, bekleyen, son belgeler" },
      hourglass: { en: "Hourglass, sandglass", tr: "Kum saati, bekle, süre, zaman, yükleniyor" },
      "hourglass-cog": {
        en: "Hourglass cog, countdown, timeout, expiration",
        tr: "Dişlili kum saati, geri sayım, süre ayarı, işlem sürüyor",
      },
      "list-clock": {
        en: "List clock, log, recent, updated, revision, activity, audit, list",
        tr: "Saatli liste, geçmiş, kayıtlar, son işlemler, program",
      },
      metronome: {
        en: "Metronome, tempo, rhythm, beat, bpm, music, audio, sound, practice, timing, timer, time, pulse, sync, cadence, control, playback, studio, tool",
        tr: "Metronom, müzik, tempo, ritim, çalışma",
      },
      "rotate-ccw-clock": {
        en: "Rotate ccw clock, timeline, version, time machine, ccw, changelog, release notes",
        tr: "Geçmiş, sürüm geçmişi, önceki, zamanı geri al, son işlemler",
      },
      "rotate-cw-clock": {
        en: "Rotate cw clock, modify, edit, sync, renew, revision, settings, adjust, upgrade, timeline, version, time machine, backup, synchronize, circular, cycle, update",
        tr: "Sağa dönen saat, güncelle, yenile, zaman, revizyon",
      },
      "rotate-cw-fading-clock": {
        en: "Rotate cw fading clock, waiting, hourglass, loading, pause",
        tr: "Dönen solgun saat, bekliyor, süre, yükleniyor",
      },
      timeline: {
        en: "Timeline, tags, history",
        tr: "Zaman tüneli, zaman çizelgesi, tarihçe, geçmiş, aşamalar",
      },
      timer: { en: "Timer, stopwatch", tr: "Kronometre, süre, geri sayım, zamanlayıcı, spor" },
      "timer-off": {
        en: "Timer off",
        tr: "Kronometre kapalı, süre yok, zamanlayıcı kapalı, sınırsız süre",
      },
      "timer-reset": {
        en: "Timer reset",
        tr: "Kronometreyi sıfırla, süreyi yenile, zamanlayıcı, baştan başlat",
      },
      watch: { en: "Watch", tr: "Kol saati, saat, akıllı saat, zaman, aksesuar" },
    },
  },
  {
    id: "notifications",
    name: { en: "Notifications", tr: "Bildirimler" },
    icons: {
      "alarm-clock": {
        en: "Alarm clock, morning",
        tr: "Çalar saat, alarm, sabah, uyanma, hatırlatma",
      },
      "alarm-clock-check": {
        en: "Alarm clock check, reminder, wake-up",
        tr: "Onaylı çalar saat, alarm kuruldu, uyanma, hatırlatma, tamam",
      },
      "alarm-clock-minus": {
        en: "Alarm clock minus, reminder, unschedule",
        tr: "Çalar saat çıkar, alarmı sil, hatırlatmayı kaldır, uyanma",
      },
      "alarm-clock-off": {
        en: "Alarm clock off, silent, silence, disarmed, muted",
        tr: "Çalar saat kapalı, alarm yok, sessiz, susturuldu",
      },
      "alarm-clock-plus": {
        en: "Alarm clock plus",
        tr: "Çalar saat ekle, yeni alarm, alarm kur, hatırlatma",
      },
      bell: {
        en: "Bell, alarm, notification, sound, reminder",
        tr: "Zil, bildirim, hatırlatma, alarm, uyarı, çan",
      },
      "bell-check": { en: "Bell check", tr: "Onaylı zil, bildirim açık, hatırlatma, tamam" },
      "bell-dot": { en: "Bell dot", tr: "Noktalı zil, yeni bildirim, okunmamış, uyarı" },
      "bell-electric": {
        en: "Bell electric, fire alarm, flames, smoke, firefighter, fireman, department, brigade, station, emergency, alert, safety, school bell, period break, recess, doorbell, entrance, entry, ring, reception",
        tr: "Elektrikli zil, yangın alarmı, okul zili, siren, acil durum",
      },
      "bell-minus": {
        en: "Bell minus, silent",
        tr: "Zil çıkar, bildirimi kaldır, sessiz, hatırlatma sil",
      },
      "bell-off": {
        en: "Bell off, silent",
        tr: "Zil kapalı, bildirim kapalı, sessiz, rahatsız etmeyin",
      },
      "bell-plus": {
        en: "Bell plus, silent",
        tr: "Zil ekle, yeni bildirim, hatırlatma ekle, alarm kur",
      },
      "bell-ring": { en: "Bell ring", tr: "Çalan zil, bildirim, uyarı, alarm, hatırlatma" },
      check: { en: "Check", tr: "Onay işareti, tamam, tik, yapıldı, evet, doğru" },
      "check-check": {
        en: "Check check, received, double",
        tr: "Çift onay işareti, okundu, iletildi, çift tik, görüldü",
      },
      "check-line": { en: "Check line", tr: "Altı çizili onay işareti, tik, tamam, yapıldı" },
      "circle-check": { en: "Circle check", tr: "Onaylı daire, tamam, tik, başarılı, bitti" },
      "circle-check-big": {
        en: "Circle check big",
        tr: "Büyük onaylı daire, tamam, tik, başarılı, bitti",
      },
      "circle-dashed-check": {
        en: "Circle dashed check, changes, revision, reapproval, published, schedule, assignment, request, review",
        tr: "Onaylı kesik daire, geçici onay, inceleme, taslak onayı",
      },
      "circle-exclamation-point": {
        en: "Circle exclamation point",
        tr: "Dairede ünlem, uyarı, dikkat, hata, önemli",
      },
      "circle-fading-check": {
        en: "Circle fading check, pending, progress, processing, verifying, loading",
        tr: "Solan dairede onay, doğrulanıyor, işleniyor, sürüyor",
      },
      "circle-x": {
        en: "Circle x, incorrect, wrong, mistake, failure, linter, multiply, multiplication",
        tr: "Çarpılı daire, yanlış, hata, kapat, iptal, başarısız",
      },
      "copy-check": { en: "Copy check", tr: "Onaylı kopya, kopyalandı, çoğaltıldı, tümünü seç" },
      "copy-x": {
        en: "Copy x, multiply, multiplication",
        tr: "Çarpılı kopya, kopyayı sil, iptal, tümünü kapat",
      },
      "exclamation-mark": {
        en: "Exclamation mark, bang, surprise, emphasis, interjection, factorial, negation",
        tr: "Ünlem işareti, dikkat, önemli, uyarı, acil",
      },
      "file-exclamation-point": {
        en: "File exclamation point, hidden, protected",
        tr: "Ünlemli dosya, uyarı, eksik belge, önemli evrak, sorun",
      },
      "image-exclamation-point": {
        en: "Image exclamation point, low resolution, corrupted, broken, invalid, sensitive",
        tr: "Ünlemli görsel, bozuk resim, düşük çözünürlük, uyarı",
      },
      "laptop-minimal-check": {
        en: "Laptop minimal check",
        tr: "Onaylı dizüstü bilgisayar, laptop, cihaz onayı, bağlı",
      },
      megaphone: {
        en: "Megaphone, advertisement, announcement, attention, alert, loudspeaker, notification",
        tr: "Megafon, pazarlama, reklam, duyuru, kampanya",
      },
      "megaphone-off": {
        en: "Megaphone off, silent",
        tr: "Megafon kapalı, duyuru yok, reklam durdu, sessiz",
      },
      "message-circle-exclamation-point": {
        en: "Message circle exclamation point, report, abuse, offense, protected",
        tr: "Ünlemli yuvarlak mesaj, şikayet, uyarı, önemli mesaj, bildir",
      },
      "message-square-dot": {
        en: "Message square dot, unresolved",
        tr: "Noktalı köşeli mesaj, yeni mesaj, okunmamış, bildirim",
      },
      "message-square-exclamation-point": {
        en: "Message square exclamation point, report, abuse, offense, protected",
        tr: "Ünlemli köşeli mesaj, şikayet, uyarı, önemli mesaj, bildir",
      },
      "notebook-dot": {
        en: "Notebook dot, document, file, page, paper, record, entry, notebook, note",
        tr: "Noktalı defter, not, kayıt, günlük, ajanda",
      },
      "octagon-exclamation-point": {
        en: "Octagon exclamation point",
        tr: "Ünlemli sekizgen, uyarı, tehlike, dikkat, hata",
      },
      "octagon-x": {
        en: "Octagon x, stop, alert, warning, math",
        tr: "Çarpılı sekizgen, dur, hata, iptal, uyarı",
      },
      "question-mark": { en: "Question mark", tr: "Soru işareti, soru, yardım, bilinmeyen, sss" },
      "shield-exclamation-point": {
        en: "Shield exclamation point, unshielded, insecure, unsecured, unsafe, unprotected, unguarded, unarmored, unarmoured, defenseless, defenceless, undefended, blocked, stopped, intercepted, interception, saved, thwarted, unprevented, detected, scanned, found, exploit, vulnerability, vulnerable, weakness, infection, infected, compromised, data leak, audited, unverified, uncertified, emergency, attention, alarm, attacked, damaged, injured, hit, expired, disabled, inactive",
        tr: "Ünlemli kalkan, güvenlik uyarısı, risk, tehdit",
      },
      siren: {
        en: "Siren, police, ambulance, emergency, security, alert, alarm, light",
        tr: "Siren, acil, polis, ambulans, alarm, tepe lambası",
      },
      "siren-off": {
        en: "Siren off, mute, silent, silence",
        tr: "Siren kapalı, alarm yok, sessiz, acil değil",
      },
      "square-check": { en: "Square check", tr: "Onaylı kare, onay kutusu, tik, yapıldı, görev" },
      "square-check-big": {
        en: "Square check big",
        tr: "Büyük onaylı kare, onay kutusu, tik, yapıldı, görev",
      },
      "square-exclamation-point": {
        en: "Square exclamation point, rectangle, square, notification, attention, important",
        tr: "Karede ünlem, uyarı, dikkat, önemli, bildirim",
      },
      "square-x": {
        en: "Square x, math, multiply, multiplication",
        tr: "Çarpılı kare, kapat, iptal, sil, yanlış",
      },
      "triangle-exclamation-point": {
        en: "Triangle exclamation point, linter",
        tr: "Ünlemli üçgen, uyarı, dikkat, tehlike, risk",
      },
      vibrate: {
        en: "Vibrate, smartphone, notification, rumble, haptic feedback, screen",
        tr: "Titreşim, telefon, sessiz mod, bildirim",
      },
      "vibrate-off": {
        en: "Vibrate off, notifications",
        tr: "Titreşim kapalı, telefon, bildirim kapalı, sessiz",
      },
      x: { en: "X, math, multiply, multiplication", tr: "Çarpı, kapat, iptal, sil, yanlış, hayır" },
      "x-line-top": {
        en: "X line top, line, top, arrow, navigation, up, pointer, direction, vector, symbol, mean, median, average, x̄",
        tr: "Üstü çizgili x, ortalama, istatistik, matematik",
      },
    },
  },
  {
    id: "files",
    name: { en: "File icons", tr: "Dosyalar" },
    icons: {
      "app-window-minus": {
        en: "App window minus, close, uninstall, collapse",
        tr: "Uygulama penceresi çıkar, kapat, program kaldır, küçült",
      },
      "app-window-plus": {
        en: "App window plus, open, install, tab, expand",
        tr: "Uygulama penceresi ekle, yeni pencere, program aç, yükle, sekme",
      },
      "app-window-x": {
        en: "App window x, uninstall, crash, terminate",
        tr: "Çarpılı uygulama penceresi, kapat, program sil, çökme, sonlandır",
      },
      braces: {
        en: "Braces, json, code, token, curly brackets, curly braces, data, {, }",
        tr: "Süslü parantez, kod, yazılım, json, küme parantezi",
      },
      brackets: {
        en: "Brackets, code, token, array, list, square, [, ]",
        tr: "Köşeli parantez, kod, yazılım, dizi, liste",
      },
      "cloud-backup": {
        en: "Cloud backup, storage, memory, bytes, servers, backup, time machine, rotate, synchronize, synchronise, refresh, reconnect, transfer, data, security, upload, save, remote, safety",
        tr: "Bulut yedekleme, yedek, depolama, geri yükle, sunucu",
      },
      "cloud-download": {
        en: "Cloud download, import, install, installation",
        tr: "Buluttan indir, indirme, yükle, kaydet, dosya al",
      },
      "cloud-sync": {
        en: "Cloud sync, transfer, backup, storage, upload, download, connection, network, data",
        tr: "Bulut eşitleme, senkron, yedekleme, aktarım, yenile",
      },
      "cloud-upload": {
        en: "Cloud upload, file, deploy, deployment",
        tr: "Buluta yükle, dosya gönder, yedekle, paylaş",
      },
      combine: {
        en: "Combine, cubes, packages, parts, units, collection, cluster, gather, merge",
        tr: "Birleştir, bir araya getir, topla, parçalar, bütünleştir",
      },
      diff: {
        en: "Diff, patch, difference, compare, plus, minus, plus-minus, math",
        tr: "Artı eksi işareti, fark, karşılaştır, değişiklik, matematik",
      },
      download: {
        en: "Download, import, export, save, pull, install, installation",
        tr: "İndir, kaydet, yükle, dosya al, dışa aktar",
      },
      file: { en: "File, document", tr: "Dosya, belge, evrak, doküman, kağıt" },
      "file-archive": {
        en: "File archive, zip, package, archive",
        tr: "Arşiv dosyası, zip, sıkıştırılmış, paket, yedek",
      },
      "file-axis-3d": {
        en: "File axis 3d, 3d, axis",
        tr: "Üç boyutlu eksen dosyası, 3d, model, çizim, koordinat",
      },
      "file-badge": {
        en: "File badge, award, achievement, badge, rosette, prize, winner",
        tr: "Rozetli dosya, sertifika, ödül, belge, başarı",
      },
      "file-box": {
        en: "File box, page, sheet, cube, box, 3d, model, asset, object, geometry, mesh, ar, augmented reality, cad, design, blueprint, draft, package, scene",
        tr: "Kutulu dosya, 3d model, paket, ürün belgesi, tasarım",
      },
      "file-braces": { en: "File braces", tr: "Süslü parantezli dosya, json, kod, yazılım, belge" },
      "file-braces-corner": {
        en: "File braces corner",
        tr: "Köşesi parantezli dosya, json, kod, yazılım, belge",
      },
      "file-check": {
        en: "File check",
        tr: "Onaylı dosya, belge onayı, tamamlandı, kabul, imzalandı",
      },
      "file-check-corner": {
        en: "File check corner",
        tr: "Köşesi onaylı dosya, belge onayı, tamamlandı, kabul",
      },
      "file-code": {
        en: "File code, script, gist, html, xml, property list, plist",
        tr: "Kod dosyası, yazılım, html, programlama, betik",
      },
      "file-code-corner": {
        en: "File code corner",
        tr: "Köşesi kodlu dosya, yazılım, html, programlama",
      },
      "file-cog": {
        en: "File cog, executable",
        tr: "Dosya ayarları, yapılandırma, program dosyası, belge ayarı",
      },
      "file-database": {
        en: "File database",
        tr: "Veritabanı dosyası, veri, kayıtlar, tablo, belge",
      },
      "file-diff": {
        en: "File diff, diff, patch",
        tr: "Dosya farkı, karşılaştır, değişiklik, sürüm, belge",
      },
      "file-digit": { en: "File digit", tr: "Sayılı dosya, rakam, ikili dosya, veri, belge" },
      "file-down": {
        en: "File down, download",
        tr: "Dosya indir, indirme, belge kaydet, dışa aktar",
      },
      "file-heart": {
        en: "File heart, bookmark, quick link",
        tr: "Kalpli dosya, favori belge, sevilen, sağlık raporu",
      },
      "file-input": { en: "File input", tr: "Dosyaya aktar, içe aktar, giriş, belge al" },
      "file-minus": { en: "File minus, discard", tr: "Dosya çıkar, belge sil, kaldır, eksilt" },
      "file-minus-corner": {
        en: "File minus corner",
        tr: "Köşesi eksili dosya, belge sil, kaldır, eksilt",
      },
      "file-output": { en: "File output", tr: "Dosyadan aktar, dışa aktar, çıktı, belge gönder" },
      "file-pen": {
        en: "File pen, signature",
        tr: "Kalemli dosya, düzenle, imza, sözleşme, belge yaz",
      },
      "file-pen-line": {
        en: "File pen line",
        tr: "İmza çizgili dosya, imzala, sözleşme, düzenle, belge yaz",
      },
      "file-play": {
        en: "File play, movie, video, film",
        tr: "Oynat düğmeli dosya, video dosyası, film, medya",
      },
      "file-plus": { en: "File plus", tr: "Dosya ekle, yeni belge, evrak ekle, oluştur" },
      "file-plus-corner": {
        en: "File plus corner",
        tr: "Köşesi artılı dosya, yeni belge, evrak ekle, oluştur",
      },
      "file-question-mark": {
        en: "File question mark, readme, 404, not found, page not found",
        tr: "Soru işaretli dosya, bilinmeyen belge, bulunamadı, yardım",
      },
      "file-scan": { en: "File scan, scan, code", tr: "Dosya tarama, tarayıcı, belge tara, evrak" },
      "file-search": {
        en: "File search, lost, browser",
        tr: "Dosya ara, belge bul, inceleme, evrak arama",
      },
      "file-search-corner": {
        en: "File search corner",
        tr: "Köşesi büyüteçli dosya, belge bul, inceleme, arama",
      },
      "file-sliders": {
        en: "File sliders, cogged, gear, mechanical, machinery, configuration, preferences, system, admin, edit, executable",
        tr: "Ayar düğmeli dosya, tercihler, yapılandırma, düzenle",
      },
      "file-spreadsheet": {
        en: "File spreadsheet, spreadsheet, sheet, table, csv, xls, xlsx, excel",
        tr: "Hesap tablosu, excel, tablo, liste, muhasebe",
      },
      "file-stack": {
        en: "File stack, versions, revisions, version control, history",
        tr: "Dosya yığını, belgeler, sürümler, evrak, geçmiş",
      },
      "file-symlink": {
        en: "File symlink, symlink, symbolic, link",
        tr: "Dosya kısayolu, bağlantı, yönlendirme, belge",
      },
      "file-terminal": {
        en: "File terminal, terminal, bash, script, executable",
        tr: "Komut dosyası, terminal, betik, yazılım",
      },
      "file-text": {
        en: "File text, data, txt, pdf, doc, docx, word, docs",
        tr: "Metin dosyası, belge, yazı, pdf, word, sözleşme",
      },
      "file-type": { en: "File type, type", tr: "Yazı tipi dosyası, font, metin, tipografi" },
      "file-type-corner": {
        en: "File type corner",
        tr: "Köşesi yazılı dosya, font, metin, dosya türü",
      },
      "file-up": {
        en: "File up, upload, import, export",
        tr: "Dosya yükle, belge gönder, içe aktar, evrak yükle",
      },
      "file-x": {
        en: "File x, lost, 404, not found, page not found",
        tr: "Çarpılı dosya, belge iptal, reddedildi, dosya sil, bulunamadı",
      },
      "file-x-corner": {
        en: "File x corner",
        tr: "Köşesi çarpılı dosya, belge iptal, reddedildi, dosya sil",
      },
      files: {
        en: "Files, multiple, copy, documents",
        tr: "Dosyalar, belgeler, evraklar, dokümanlar, kopya",
      },
      folder: { en: "Folder, directory", tr: "Klasör, dosyalar, dizin, belgeler, arşiv" },
      "folder-archive": {
        en: "Folder archive, archive, zip, package",
        tr: "Arşiv klasörü, zip, sıkıştırılmış, yedek, eski belgeler",
      },
      "folder-bookmark": {
        en: "Folder bookmark, folder, bookmark, file, mark, storage, archive, project, favorite, favourite, save, read later",
        tr: "Ayraçlı klasör, favori, kaydedilenler, yer imi, proje",
      },
      "folder-box": {
        en: "Folder box, cube, 3d, model, asset, object, package, archive, isometric, cad, blueprint",
        tr: "Kutulu klasör, paket, 3d model, ürün, proje",
      },
      "folder-check": { en: "Folder check", tr: "Onaylı klasör, tamamlandı, proje bitti, kabul" },
      "folder-closed": { en: "Folder closed, closed", tr: "Kapalı klasör, dosyalar, dizin, arşiv" },
      "folder-code": {
        en: "Folder code, develop, software",
        tr: "Kod klasörü, yazılım, proje, programlama",
      },
      "folder-cog": {
        en: "Folder cog, control",
        tr: "Klasör ayarları, yapılandırma, dizin ayarı, yönetim",
      },
      "folder-dot": {
        en: "Folder dot, root, project, pinned, cogged, gear, mechanical, machinery, configuration, controls, preferences, settings, system, admin, edit",
        tr: "Noktalı klasör, etkin proje, sabitlenmiş, ana klasör",
      },
      "folder-down": {
        en: "Folder down, download, import, export",
        tr: "Klasör indir, indirme, dışa aktar, indirilenler",
      },
      "folder-git": {
        en: "Folder git, root, project, git, repo",
        tr: "Git klasörü, yazılım, depo, proje, kod",
      },
      "folder-git-2": { en: "Folder git 2", tr: "Dallı git klasörü, yazılım, depo, sürüm, kod" },
      "folder-heart": {
        en: "Folder heart, bookmark, quick link",
        tr: "Kalpli klasör, favoriler, sevilenler, anılar",
      },
      "folder-input": {
        en: "Folder input, import, export",
        tr: "Klasöre aktar, içe aktar, klasöre taşı, giriş",
      },
      "folder-minus": { en: "Folder minus", tr: "Klasör çıkar, klasör sil, kaldır, eksilt" },
      "folder-open": { en: "Folder open", tr: "Açık klasör, dosyalar, dizin, göz at, belgeler" },
      "folder-open-dot": {
        en: "Folder open dot, root, project, pinned",
        tr: "Noktalı açık klasör, etkin proje, sabitlenmiş, dosyalar",
      },
      "folder-output": {
        en: "Folder output, import, export",
        tr: "Klasörden aktar, dışa aktar, klasörden çıkar, çıktı",
      },
      "folder-pen": { en: "Folder pen", tr: "Kalemli klasör, klasörü yeniden adlandır, düzenle" },
      "folder-plus": { en: "Folder plus", tr: "Klasör ekle, yeni klasör, proje oluştur" },
      "folder-plus-corner": {
        en: "Folder plus corner",
        tr: "Köşesi artılı klasör, yeni klasör, proje oluştur",
      },
      "folder-root": {
        en: "Folder root, root, project, git, repo",
        tr: "Kök klasör, ana dizin, proje, depo",
      },
      "folder-search": {
        en: "Folder search, lost, browser",
        tr: "Klasörde ara, dosya bul, göz at, inceleme",
      },
      "folder-search-2": {
        en: "Folder search 2",
        tr: "Büyüteçli klasör, dosya bul, arama, inceleme",
      },
      "folder-symlink": {
        en: "Folder symlink, symlink, symbolic, link",
        tr: "Klasör kısayolu, bağlantı, yönlendirme, dizin",
      },
      "folder-sync": {
        en: "Folder sync, transfer, backup",
        tr: "Klasör eşitleme, senkron, yedekleme, aktarım",
      },
      "folder-tree": {
        en: "Folder tree, tree, browser",
        tr: "Klasör ağacı, alt klasörler, dizin yapısı, hiyerarşi",
      },
      "folder-up": {
        en: "Folder up, upload, import, export",
        tr: "Klasör yükle, klasör gönder, içe aktar, yükleme",
      },
      "folder-x": { en: "Folder x", tr: "Çarpılı klasör, klasör sil, iptal, geçersiz" },
      folders: {
        en: "Folders, multiple, copy, directories",
        tr: "Klasörler, dizinler, dosyalar, projeler, arşiv",
      },
      "hard-drive": {
        en: "Hard drive, computer, server, memory, data, ssd, disk, hard disk, storage, hardware, backup, media",
        tr: "Sabit disk, depolama, bilgisayar, yedek, ssd, bellek",
      },
      "hard-drive-download": {
        en: "Hard drive download",
        tr: "Sabit diske indir, kaydet, yedek al, depolama",
      },
      "hard-drive-upload": {
        en: "Hard drive upload, save",
        tr: "Sabit diskten yükle, yedekten gönder, aktar, depolama",
      },
      import: { en: "Import, save", tr: "İçe aktar, veri al, yükle, kaydet" },
      "list-tree": {
        en: "List tree, tree, browser",
        tr: "Ağaç liste, alt maddeler, hiyerarşi, içindekiler",
      },
      "package-x": {
        en: "Package x",
        tr: "Çarpılı paket, sipariş iptali, teslim edilemedi, hasarlı",
      },
      save: { en: "Save, floppy disk", tr: "Kaydet, disket, sakla, yedekle" },
      "save-all": {
        en: "Save all, floppy disks, copy",
        tr: "Tümünü kaydet, disketler, sakla, yedekle",
      },
      "save-check": {
        en: "Save check, save, save-check, floppy-disk, saved, save-success",
        tr: "Onaylı disket, kaydedildi, saklandı, tamam",
      },
      "save-off": {
        en: "Save off, unsalvageable",
        tr: "Kaydetme kapalı, kaydedilemez, disket yok, kaydedilmedi",
      },
      "save-pen": {
        en: "Save pen, directory",
        tr: "Kalemli disket, farklı kaydet, düzenle, sakla",
      },
      "save-plus": {
        en: "Save plus, save, update",
        tr: "Artılı disket, yeni kayıt, kopyasını kaydet, ekle",
      },
      "server-nas": {
        en: "Server nas, network, server, backup, raid, files, sharing, disk, hardware, lan",
        tr: "Ağ depolama cihazı, nas, yedek, dosya sunucusu, disk",
      },
      sheet: {
        en: "Sheet, spreadsheets, table, excel, csv, xls, xlsx",
        tr: "Çizelge, tablo, excel, hesap tablosu, liste",
      },
      "square-arrow-down-enter": {
        en: "Square arrow down enter, download, press, cell, split",
        tr: "Kareye yukarıdan giriş, aşağı ok, indir, içeri al",
      },
      "square-dashed-bottom": {
        en: "Square dashed bottom, rectangle, aspect ratio, 1:1, shape, snippet, code, coding",
        tr: "Altı kesik kare, şekil, taslak, parça",
      },
      "square-dashed-bottom-code": {
        en: "Square dashed bottom code",
        tr: "Altı kesik karede kod, kod parçası, yazılım, taslak",
      },
      "square-stack": {
        en: "Square stack, versions, clone, copy, duplicate, multiple, revisions, version control, backup, history",
        tr: "Kare yığını, kopyalar, sürümler, çoğalt, geçmiş",
      },
      table: {
        en: "Table, spreadsheet, grid, csv, xls, xlsx, excel",
        tr: "Tablo, excel, çizelge, veri, liste",
      },
      "table-2": { en: "Table 2", tr: "Başlıklı tablo, excel, çizelge, veri, liste" },
      "table-cells-merge": {
        en: "Table cells merge, row",
        tr: "Hücreleri birleştir, tablo, satır, excel",
      },
      "table-cells-split": {
        en: "Table cells split, row",
        tr: "Hücreleri böl, tablo, satır, excel",
      },
      "table-columns-split": {
        en: "Table columns split, cut, break, divide, separate, segment",
        tr: "Sütunları böl, tablo, ayır, düzen",
      },
      "table-dictionary": {
        en: "Table dictionary, lookup, key-value, vocabulary, taxonomy, glossary, lexicon, mapping",
        tr: "Sözlük tablosu, terimler, eşleştirme, kavramlar",
      },
      "table-properties": {
        en: "Table properties, property list, plist, dictionary, object, hash",
        tr: "Özellik tablosu, ayrıntılar, nitelikler, liste",
      },
      "table-rows-split": {
        en: "Table rows split, cut, break, divide, separate, segment",
        tr: "Satırları böl, tablo, ayır, düzen",
      },
      ungroup: {
        en: "Ungroup, cubes, packages, parts, units, collection, cluster, separate",
        tr: "Grubu çöz, ayır, dağıt, seçim",
      },
      upload: { en: "Upload, file", tr: "Yükle, dosya gönder, karşıya yükle, paylaş" },
    },
  },
  {
    id: "education",
    name: { en: "Education", tr: "Eğitim" },
    icons: {
      backpack: {
        en: "Backpack, bag, hiking, travel, camping, school, childhood",
        tr: "Sırt çantası, okul, gezi, kamp, seyahat, öğrenci",
      },
      book: {
        en: "Book, reading, paperback, booklet, magazine, leaflet, pamphlet, tome, library, writing, written, writer, author, story, script, fiction, novel, information, knowledge, education, high school, university, college, academy, student, study, learning, homework, research, documentation",
        tr: "Kitap, okuma, kütüphane, roman, ders, edebiyat",
      },
      "book-bookmark": {
        en: "Book bookmark, dictionary, saved, later, future, reference, index, code, coding, version control, git, repository",
        tr: "Ayraçlı kitap, kaldığım yer, okuma, sonra oku, kaynak",
      },
      "book-check": {
        en: "Book check, read, authored, published, informed, knowledgeable, educated, schooled, examined, tested, marked, passed, graduated, studied, learned, lesson, researched, documented, revealed, blank, plain language, true, truth, corrected",
        tr: "Onaylı kitap, okundu, bitirildi, sınav, öğrenildi",
      },
      "book-copy": {
        en: "Book copy, code, coding, version control, git, repository, fork, books, copies, copied, plagiarism, plagiarised, plagiarized, reading list, informed, knowledgeable, knowledgable, smart, intelligent, intellectual",
        tr: "Kitap kopyası, kitaplar, çoğalt, kopyala, depo",
      },
      "book-exclamation-point": {
        en: "Book exclamation point",
        tr: "Ünlemli kitap, uyarı, önemli, dikkat, kural kitabı",
      },
      "book-minus": {
        en: "Book minus, code, coding, version control, git, repository, censor, forbid, prohibit, ban, uneducated, re-educate, unlearn, downgrade",
        tr: "Kitap çıkar, kitap sil, eksilt, sansür, yasaklı",
      },
      "book-open": {
        en: "Book open, pages, screenplay, revealed, blank, plain",
        tr: "Açık kitap, okuma, ders, sayfa, eğitim, dergi",
      },
      "book-open-check": {
        en: "Book open check, read, authored, published, informed, knowledgeable, educated, schooled, examined, tested, marked, passed, graduated, studied, learned, lesson, researched, documented, plain language, true, truth, corrected",
        tr: "Onaylı açık kitap, okundu, ders bitti, sınav, ödev tamam",
      },
      "book-open-text": {
        en: "Book open text, docs, wiki, knowledge base",
        tr: "Yazılı açık kitap, belge, kılavuz, bilgi bankası, ders notu",
      },
      "book-plus": {
        en: "Book plus, code, coding, version control, git, repository, read, write, publish, inform, graduate, re-educate, learn, improve, upgrade, level up",
        tr: "Kitap ekle, yeni kitap, okuma listesi, kütüphane",
      },
      "book-search": {
        en: "Book search",
        tr: "Kitap ara, araştırma, kütüphane, kaynak bul, inceleme",
      },
      calculator: {
        en: "Calculator, count, calculating machine, budget",
        tr: "Hesap makinesi, hesaplama, bütçe, muhasebe, matematik",
      },
      eraser: {
        en: "Eraser, pencil, drawing, undo, trash",
        tr: "Silgi, silme, kalem, okul, düzelt",
      },
      "graduation-cap": {
        en: "Graduation cap, school, university, learn, study, mortarboard, education, ceremony, academic, hat, diploma, bachelor's, master's, doctorate, skill, skills, expertise",
        tr: "Mezuniyet kepi, okul, üniversite, eğitim, diploma, öğrenci",
      },
      highlighter: {
        en: "Highlighter, mark, text",
        tr: "Fosforlu kalem, işaretleme, vurgula, altını çiz, ders",
      },
      lectern: {
        en: "Lectern, pulpit, podium, stand",
        tr: "Kürsü, konuşma, konferans, sunum, ders, seminer",
      },
      library: {
        en: "Library, books, reading, written, authors, stories, fiction, novels, information, knowledge, education, high school, university, college, academy, learning, study, research, collection, vinyl, records, albums, music, package, wiki, knowledge base",
        tr: "Kitaplık, kütüphane, kitaplar, okuma, raf, eğitim",
      },
      "library-big": { en: "Library big", tr: "Büyük kitaplık, kütüphane, kitaplar, arşiv, raf" },
      notebook: {
        en: "Notebook, notepad, notes, stationery, sketchbook, moleskine, closure, strap, band, elastic, organizer, organiser, planner, diary, journal, writing, written, writer, reading, high school, university, college, academy, student, study, homework, research",
        tr: "Defter, not, ajanda, kırtasiye, günlük",
      },
      "notebook-pen": {
        en: "Notebook pen, noted, eraser, rubber",
        tr: "Defter ve kalem, not al, yazı, ders, günlük",
      },
      "notepad-text": {
        en: "Notepad text, notebook, notes, pages, paper, stationery, sketchbook, organizer, organiser, planner, diary, journal, write, written, reading, high school, university, college, academy, student, study, homework, research, opened",
        tr: "Not defteri, notlar, bloknot, ajanda, planlayıcı",
      },
      "notepad-text-dashed": {
        en: "Notepad text dashed, draft, template",
        tr: "Kesik çizgili not defteri, taslak, şablon, bloknot",
      },
      "pencil-ruler": {
        en: "Pencil ruler, measurements, centimeters, cm, millimeters, mm, metre, foot, feet, inches, units, size, length, width, height, dimensions, depth, breadth, extent",
        tr: "Kalem ve cetvel, tasarım, ölçü, çizim, mimar, okul",
      },
      presentation: {
        en: "Presentation, screen, whiteboard, marker pens, markers, blackboard, chalk, easel, school, learning, lesson, office, meeting, project, planning, ppt, pptx, powerpoint, slides",
        tr: "Sunum, tahta, toplantı, ders, eğitim, slayt",
      },
      ruler: {
        en: "Ruler, measurements, centimeters, cm, millimeters, mm, metre, foot, feet, inches, units, size, length, width, height, dimensions, depth, breadth, extent, stationery",
        tr: "Cetvel, ölçü, uzunluk, santim, okul, çizim",
      },
      "ruler-dimension-line": {
        en: "Ruler dimension line",
        tr: "Ölçü çizgili cetvel, boyut, uzunluk, santim, genişlik",
      },
      school: {
        en: "School, building, education, childhood, university, learning, campus, scholar, student, lecture, degree, course, academia, study, knowledge, classroom, research, diploma, graduation, professor, tutorial, homework, assignment, exam",
        tr: "Okul, eğitim, öğrenci, ders, öğretmen, sınıf",
      },
      "scratch-blocks": {
        en: "Scratch blocks, code, blocks, scratch, turbowarp, mistwarp, visual programming, block-based, drag-and-drop, editor, education, learning, programming, kids, integration",
        tr: "Kodlama blokları, scratch, çocuklar için kodlama, eğitim, robotik",
      },
      "square-library": {
        en: "Square library, books, reading, written, authors, stories, fiction, novels, information, knowledge, education, high school, university, college, academy, learning, study, research, collection, vinyl, records, albums, music, package",
        tr: "Karede kitaplık, kütüphane, kitaplar, okuma, eğitim",
      },
      university: {
        en: "University, building, education, childhood, school, college, academy, institute",
        tr: "Üniversite, fakülte, eğitim, öğrenci, kampüs, yüksekokul",
      },
    },
  },
  {
    id: "shopping",
    name: { en: "Shopping", tr: "Alışveriş" },
    icons: {
      "badge-dollar-sign": {
        en: "Badge dollar sign, discount, offer, sale, voucher, tag, monetization, marketing, finance, financial, exchange, transaction, payment, usd",
        tr: "Dolarlı rozet, indirim, satış, fiyat, kupon, teklif",
      },
      "badge-percent": {
        en: "Badge percent, sell, selling, promotion, promo",
        tr: "Yüzdeli rozet, indirim, kampanya, promosyon, satış",
      },
      "circle-percent": {
        en: "Circle percent, verified, unverified, sticker",
        tr: "Dairede yüzde, indirim, oran, kampanya, faiz",
      },
      "credit-card-check": {
        en: "Credit card check, authorized",
        tr: "Onaylı kredi kartı, ödeme onaylandı, ödendi, banka",
      },
      "credit-card-minus": {
        en: "Credit card minus, unlink, revoke, decline, canceled",
        tr: "Kredi kartı çıkar, kartı kaldır, ödeme iptali, banka",
      },
      "credit-card-plus": {
        en: "Credit card plus, link, save, method, plastic",
        tr: "Kredi kartı ekle, yeni kart, ödeme yöntemi, banka",
      },
      "credit-card-reader": {
        en: "Credit card reader, terminal, kiosk, pos, point of sale",
        tr: "Pos cihazı, kart okuyucu, ödeme, kasa, yazarkasa",
      },
      "credit-card-x": {
        en: "Credit card x, declined, rejected, invalid",
        tr: "Çarpılı kredi kartı, ödeme reddedildi, geçersiz kart, banka",
      },
      "diamond-percent": {
        en: "Diamond percent, verified, unverified, sticker",
        tr: "Baklava diliminde yüzde, indirim, kampanya, oran",
      },
      gift: {
        en: "Gift, present, box, birthday, party",
        tr: "Hediye, doğum günü, sürpriz, kutu, armağan, kampanya",
      },
      groceries: {
        en: "Groceries, food, vegetables, health, grocery, market, farmer, produce, pantry, paper bag, shop, supermarket, retail, delivery, larder, provisions, takeout",
        tr: "Market alışverişi, manav, bakkal, gıda, kese kağıdı, sebze",
      },
      "hand-truck": {
        en: "Hand truck, dolly, trolley, cart, delivery, moving, warehouse, logistics, shipping, package, transport, box, storage, packed, inventory, tracking, order, product, barrow, cargo, freight, hauling, loading, unloading",
        tr: "El arabası, taşıma, depo, nakliye, koli, kargo",
      },
      handbag: {
        en: "Handbag, bag, baggage, carry, clutch, fashion, luggage, purse, tote, travel",
        tr: "El çantası, moda, kadın çantası, alışveriş, aksesuar",
      },
      leather: {
        en: "Leather, animal hide, rawhide, suede, tanning, tannery, material, fabric, upholstery, crafting, offcut, repair, restoration, conditioning, armor, armour",
        tr: "Deri, post, malzeme, döşeme, çanta, kösele",
      },
      "paper-bag": {
        en: "Paper bag, storage, package, lunch, takeout, eco-friendly, kraft, retail, doggy bag",
        tr: "Kese kağıdı, paket servis, alışveriş, öğle yemeği, poşet",
      },
      percent: {
        en: "Percent, modulo, modulus, remainder",
        tr: "Yüzde işareti, oran, indirim, faiz, kdv, komisyon",
      },
      "perfume-bottle": {
        en: "Perfume bottle, eau de parfum, eau de toilette, essence, aftershave, cologne, aroma, fragrance, smell, scent, bouquet, gift, duty free, spray, puff, atomizer, mist, beauty, skincare, cosmetics",
        tr: "Parfüm şişesi, koku, kolonya, esans, kozmetik",
      },
      receipt: {
        en: "Receipt, bill, voucher, slip, check, counterfoil, currency, dollar, usd, cashier",
        tr: "Fiş, fatura, gider, vergi, makbuz, ödeme",
      },
      "receipt-text": {
        en: "Receipt text, details, small print, terms, conditions, contract",
        tr: "Ayrıntılı fiş, fatura, adisyon, hesap dökümü, makbuz",
      },
      scan: {
        en: "Scan, qr-code, barcode, checkout, augmented reality, ar, target, surveillance, camera, lens, focus, frame, select, box, boundary, bounds, area, square, dashed",
        tr: "Tara, kamera, karekod, odak, çerçeve",
      },
      "scan-box": {
        en: "Scan box, 3d, object detection, object recognition, tracking, spatial computing, capture, cube, bounding box, shape, lidar, depth, scanning, mapping, placement",
        tr: "Kutu tara, nesne tanıma, 3d tarama, paket okutma",
      },
      "scan-line": {
        en: "Scan line, till, cart, transaction, purchase, buy, product, packaging, retail, consumer",
        tr: "Satır tara, barkod, tarayıcı, okut",
      },
      "scan-qr-code": {
        en: "Scan qr code, scan, qr code, url, information, digital, scanner",
        tr: "Karekod tara, qr kod, okut, menü, ödeme",
      },
      shirt: {
        en: "Shirt, t-shirt, shopping, store, clothing, clothes",
        tr: "Tişört, giyim, kıyafet, moda, forma, çamaşır",
      },
      "shopping-bag": {
        en: "Shopping bag, ecommerce, cart, purchase, store",
        tr: "Alışveriş çantası, mağaza, satın alma, poşet, moda",
      },
      "shopping-basket": {
        en: "Shopping basket, cart, e-commerce, store, purchase, products, items, ingredients",
        tr: "El sepeti, alışveriş, market, bakkal, satın alma",
      },
      "shopping-cart": {
        en: "Shopping cart, trolley, cart, basket, e-commerce, store, purchase, products, items, ingredients",
        tr: "Alışveriş sepeti, market, satın al, e-ticaret, sipariş, mağaza",
      },
      "shopping-cart-minus": {
        en: "Shopping cart minus, ecommerce, checkout, order, retail, decrease, quantity",
        tr: "Sepetten çıkar, ürün sil, alışveriş, siparişi azalt",
      },
      "shopping-cart-plus": {
        en: "Shopping cart plus, ecommerce, checkout, order, retail, quantity, buy",
        tr: "Sepete ekle, satın al, alışveriş, sipariş, ürün",
      },
      "square-percent": {
        en: "Square percent, verified, unverified, sticker",
        tr: "Karede yüzde, indirim, oran, kampanya",
      },
      tag: {
        en: "Tag, label, badge, ticket, mark, sell, selling, promotion, promo",
        tr: "Etiket, fiyat, indirim, kategori, satış",
      },
      "tag-plus": { en: "Tag plus", tr: "Etiket ekle, yeni etiket, fiyat ekle, kategori" },
      "tag-x": { en: "Tag x", tr: "Çarpılı etiket, etiketi sil, fiyat iptali, kategori" },
      tags: {
        en: "Tags, labels, badges, tickets, marks, copy, multiple",
        tr: "Etiketler, fiyatlar, kategoriler, indirim, satış",
      },
      "ticket-percent": {
        en: "Ticket percent, book, purchase",
        tr: "İndirimli bilet, kupon, kampanya, fırsat, indirim",
      },
      "tube-lotion": {
        en: "Tube lotion, sunscreen, sunblock, spf, uv, cream, skincare, toothpaste, ointment, bottle, toiletries, bathroom, beach, summer",
        tr: "Krem tüpü, güneş kremi, cilt bakımı, diş macunu, merhem",
      },
      wardrobe: {
        en: "Wardrobe, armoire, bedroom, cabinet, closet, clothes, clothing, apparel, cupboard, dresser, drawer, shelves, furniture, storage",
        tr: "Gardırop, dolap, giysi, yatak odası, mobilya",
      },
    },
  },
  {
    id: "logistics",
    name: { en: "Logistics", tr: "Lojistik" },
    icons: {
      barcode: {
        en: "Barcode, scan, checkout, till, cart, transaction, purchase, buy, product, packaging, retail, consumer",
        tr: "Barkod, ürün, kasa, tarama, market, stok, etiket",
      },
      boxes: {
        en: "Boxes, cubes, packages, parts, group, units, collection, cluster, geometry",
        tr: "Kutular, koliler, stok, depo, ürünler, küpler",
      },
      "boxes-linked": {
        en: "Boxes linked, cubes, package, module, dependencies, link, chain, blockchain, supply chain, integration, component, logistics, distributed, interconnected, relationship, coupling, system architecture, distributed systems, inventory",
        tr: "Bağlı kutular, blok zinciri, tedarik zinciri, bağlantı, modül",
      },
      "briefcase-conveyor-belt": {
        en: "Briefcase conveyor belt, baggage, luggage, travel, suitcase, conveyor, carousel",
        tr: "Bagaj bandı, bavul, havalimanı, valiz, seyahat",
      },
      container: {
        en: "Container, storage, shipping, freight, supply chain, environment, devops, code, coding",
        tr: "Konteyner, nakliye, lojistik, yük, ihracat, gümrük",
      },
      "door-closed-package": {
        en: "Door closed package, delivery, parcel, doorstep, shipping, drop-off, courier",
        tr: "Kapıda paket, kapıya teslim, kargo, kurye, teslimat",
      },
      forklift: {
        en: "Forklift, machinery, industrial, warehouse, lifting, storage, equipment, heavy-duty, moving, vehicle, transport, logistics",
        tr: "Forklift, depo, yük, lojistik, sanayi, taşıma",
      },
      package: {
        en: "Package, box, container, storage, sealed, delivery, undelivered, unopened, packed, archive, zip, module, shipping, recipient, inventory, logistics, tracking, order, product",
        tr: "Paket, kargo, koli, teslimat, ürün, sipariş",
      },
      "package-2": { en: "Package 2", tr: "Koli, kargo, paket, teslimat, depo" },
      "package-arrow-bend-up-left": {
        en: "Package arrow bend up left, shipment, move, framed, returned, back, send back, refund, exchange, reverse, revert, undo, return, parcel, return shipping, reverse logistics, restocking, return merchandise authorization, rma",
        tr: "Paket iadesi, iade, geri gönder, değişim, kargo",
      },
      "package-check": {
        en: "Package check, delivered",
        tr: "Onaylı paket, teslim edildi, sipariş tamam, kargo",
      },
      "package-minus": { en: "Package minus", tr: "Paket çıkar, ürün kaldır, stoktan düş, kargo" },
      "package-open": {
        en: "Package open, box, container, storage, unpack, unarchive, unzip, opened, delivered",
        tr: "Açık paket, kutu açılışı, teslim alındı, koli, boş kutu",
      },
      "package-pen": {
        en: "Package pen",
        tr: "Kalemli paket, siparişi düzenle, etiketle, ürün bilgisi",
      },
      "package-plus": {
        en: "Package plus, install, installation",
        tr: "Paket ekle, yeni ürün, stok girişi, yeni sipariş",
      },
      "package-question-mark": {
        en: "Package question mark, unresolved, placeholder, pending, lost, dependency",
        tr: "Soru işaretli paket, kayıp kargo, bilinmeyen paket, nerede",
      },
      "package-search": {
        en: "Package search, product process",
        tr: "Paket ara, kargo takibi, ürün bul, sipariş takibi",
      },
      route: {
        en: "Route, path, journey, planner, points, stops, stations, direction, right, flow, reroute, detour, navigate, forward, auto, map, waypoint, gps, turn, location, directional",
        tr: "Rota, güzergah, yol, yolculuk, durak, harita",
      },
      "route-arrow-right": {
        en: "Route arrow right, one-way, arrow",
        tr: "Sağ oklu rota, tek yön, güzergah, yol",
      },
      "route-off": {
        en: "Route off, reset, clear, closed",
        tr: "Üstü çizili rota, güzergah yok, yolu temizle, iptal",
      },
      "scan-barcode": {
        en: "Scan barcode, till, cart, transaction, purchase, buy, product, packaging, retail, consumer",
        tr: "Barkod tara, ürün, kasa, stok, market",
      },
      "ship-cargo": {
        en: "Ship cargo, cargo, container, freighter, freight, shipping, port, harbor, dock, logistics, import, export",
        tr: "Yük gemisi, konteyner, ihracat, ithalat, lojistik, liman",
      },
      trailer: {
        en: "Trailer, tow, shipping, delivery, haulage, vehicle, equipment, freight",
        tr: "Römork, dorse, nakliye, yük, taşıma",
      },
      truck: {
        en: "Truck, delivery, van, shipping, haulage, lorry",
        tr: "Kamyon, teslimat, kargo, nakliye, lojistik",
      },
      "truck-electric": {
        en: "Truck electric, electric",
        tr: "Elektrikli kamyon, teslimat, çevreci nakliye, şarj, kargo",
      },
      van: {
        en: "Van, minivan, cart, wagon, truck, lorry, trailer, camper, vehicle, drive, trip, journey, transport, carriage, delivery, travel",
        tr: "Minibüs, panelvan, servis, nakliye, araç, dolmuş",
      },
      warehouse: {
        en: "Warehouse, storage, storehouse, depot, depository, repository, stockroom, logistics, building",
        tr: "Depo, stok, ambar, lojistik, antrepo",
      },
    },
  },
  {
    id: "transportation",
    name: { en: "Transportation", tr: "Ulaşım" },
    icons: {
      anchor: { en: "Anchor, ship", tr: "Çapa, gemi, liman, deniz, tekne, demir atma" },
      "baggage-claim": {
        en: "Baggage claim, baggage, luggage, travel, cart, trolley, suitcase",
        tr: "Bagaj alımı, bavul, havalimanı, seyahat, valiz, bagaj arabası",
      },
      bus: {
        en: "Bus, vehicle, transport, trip, coach, road",
        tr: "Otobüs, ulaşım, yolculuk, servis, gezi, toplu taşıma",
      },
      "bus-front": { en: "Bus front", tr: "Otobüs önden, ulaşım, durak, servis, toplu taşıma" },
      "cable-car": {
        en: "Cable car, ski lift, winter holiday, alpine, resort, mountains",
        tr: "Teleferik, kayak, dağ, kış tatili, telesiyej",
      },
      car: {
        en: "Car, vehicle, drive, trip, journey",
        tr: "Araba, otomobil, araç, yolculuk, trafik, sürüş",
      },
      "car-battery": {
        en: "Car battery, battery, automobile, power cell, electric, power, electricity, energy, accumulator, charge, transport, vehicle, car",
        tr: "Araba aküsü, akü, şarj, oto elektrik, enerji, servis",
      },
      "car-front": { en: "Car front", tr: "Araba önden, otomobil, araç, oto, trafik" },
      "car-taxi-front": { en: "Car taxi front, cab", tr: "Taksi, araç, ulaşım, yolcu, şoför" },
      "circle-letter-p": {
        en: "Circle letter p, uppercase, parking, phosphorus, chemistry, p-value, statistics, piano, soft, music, page, probability, math",
        tr: "Dairede P harfi, büyük harf, park yeri, otopark",
      },
      "circle-letter-p-off": {
        en: "Circle letter p off, no parking",
        tr: "Park yasak, park edilmez, otopark yok, trafik",
      },
      construction: {
        en: "Construction, roadwork, maintenance, blockade, barricade",
        tr: "Yol çalışması, inşaat, bariyer, bakım, tadilat, yapım aşamasında",
      },
      drone: {
        en: "Drone, quadcopter, uav, aerial, flight, flying, technology, airborne, robotics",
        tr: "Drone, insansız hava aracı, iha, havadan çekim, uçuş",
      },
      engine: {
        en: "Engine, vehicle, power, energy, drive, repair, car, motor, mechanical, diagnostics, maintenance, warning, dashboard, parts",
        tr: "Motor, araba, tamir, servis, arıza lambası, mekanik",
      },
      "ev-charger": {
        en: "Ev charger, electric, charger, station, vehicle, fast, plug, ev, power, electricity, energy, accumulator, charge",
        tr: "Elektrikli araç şarjı, şarj istasyonu, elektrikli araba, enerji",
      },
      fuel: {
        en: "Fuel, filling-station, gas, petrol, tank",
        tr: "Akaryakıt pompası, benzin, mazot, yakıt, benzinlik",
      },
      helicopter: {
        en: "Helicopter, transport, flying, rotor, aviation, helipad, gear, flyer, technology, aircraft, vehicle",
        tr: "Helikopter, uçuş, hava taşıtı, pilot, ulaşım",
      },
      "hot-air-balloon": {
        en: "Hot air balloon, aircraft, flight, adventure, travel, sky, celebration, festive",
        tr: "Sıcak hava balonu, kapadokya, gezi, uçuş, tatil, macera",
      },
      luggage: {
        en: "Luggage, baggage, travel, suitcase",
        tr: "Bavul, valiz, seyahat, tatil, bagaj, yolculuk",
      },
      moped: {
        en: "Moped, scooter, two-wheeler, commute, urban, city, courier, motorbike, moto, motorcycle, transport, vehicle, drive, ride, race, racing, trip, journey, delivery, off-road, dirt bike, trail, enduro",
        tr: "Moped, scooter, kurye, motosiklet, paket servis",
      },
      motorbike: {
        en: "Motorbike, moto, motorcycle, transport, vehicle, drive, ride, trip, race, racing, journey, delivery",
        tr: "Motosiklet, motor, yarış, sürüş, kurye, ulaşım",
      },
      "octagon-minus": {
        en: "Octagon minus, stop, forbidden, decrease, traffic, halt, restricted",
        tr: "Eksili sekizgen, girilmez, dur, yasak, trafik",
      },
      "parking-meter": {
        en: "Parking meter, driving, car park, pay, sidewalk, pavement",
        tr: "Parkmetre, otopark, park ücreti, araba, cadde",
      },
      plane: { en: "Plane, trip, airplane", tr: "Uçak, seyahat, uçuş, tatil, bilet, havalimanı" },
      "plane-landing": {
        en: "Plane landing, arrival, landing",
        tr: "İnen uçak, varış, iniş, uçuş, havalimanı",
      },
      "plane-off": {
        en: "Plane off",
        tr: "Üstü çizili uçak, uçuş iptali, uçak modu kapalı, sefer yok",
      },
      "plane-takeoff": {
        en: "Plane takeoff, departure, takeoff",
        tr: "Kalkan uçak, kalkış, gidiş, uçuş, havalimanı",
      },
      road: {
        en: "Road, street, highway, route, path, transport, traffic, drive, map",
        tr: "Yol, cadde, otoyol, trafik, seyahat, rota",
      },
      sailboat: {
        en: "Sailboat, ship, boat, harbor, harbour, dock",
        tr: "Yelkenli, tekne, deniz, tatil, yelken, liman",
      },
      scooter: {
        en: "Scooter, vehicle, drive, trip, journey, transport, electric, ride, urban, commute, speed",
        tr: "Elektrikli scooter, ulaşım, sürüş, kiralık, şehir içi",
      },
      ship: {
        en: "Ship, boat, knots, nautical mile, maritime, sailing, yacht, cruise, ocean liner, tanker, vessel, navy, trip, releases",
        tr: "Gemi, vapur, deniz, seyahat, feribot, yolcu",
      },
      "ship-wheel": {
        en: "Ship wheel, steering, rudder",
        tr: "Gemi dümeni, kaptan, yön, denizcilik, tekne",
      },
      "square-letter-m": {
        en: "Square letter m, metro, subway, underground, track, line, uppercase, million, mega, metre, measurement, male, medium, size",
        tr: "Karede M harfi, metro, büyük harf, metre, milyon",
      },
      "square-letter-p": {
        en: "Square letter p, parking lot, car park, uppercase, parking, phosphorus, chemistry, p-value, statistics, piano, soft, music, page, probability, math",
        tr: "Karede P harfi, park yeri, otopark, büyük harf",
      },
      "square-letter-p-off": {
        en: "Square letter p off, no parking",
        tr: "Otopark yok, park yasak, park edilmez, trafik",
      },
      ticket: {
        en: "Ticket, entry, pass, voucher, event, concert, show, perforated, dashed, invite, invitation",
        tr: "Bilet, etkinlik, konser, sinema, kupon, giriş",
      },
      "ticket-check": {
        en: "Ticket check, booked, purchased, receipt, redeemed, certified, checked, used",
        tr: "Onaylı bilet, bilet alındı, geçerli bilet, kullanıldı",
      },
      "ticket-minus": {
        en: "Ticket minus, unbook, decrease",
        tr: "Bilet çıkar, bileti iade et, eksilt, rezervasyon",
      },
      "ticket-plus": {
        en: "Ticket plus, book, purchase",
        tr: "Bilet ekle, bilet al, yeni kupon, rezervasyon",
      },
      "ticket-slash": {
        en: "Ticket slash, redeemed, used, marked, checked, verified, spoiled, invalidated, void, denied, refused, banned, barred, cancellation, refunded, error",
        tr: "Eğik çizgili bilet, kullanılmış, geçersiz bilet, iptal",
      },
      "ticket-x": {
        en: "Ticket x, refunded, used, void, invalidated, spoiled, denied, refused, banned, barred, forbidden, prohibited",
        tr: "Çarpılı bilet, bilet iptali, geçersiz, iade",
      },
      tickets: {
        en: "Tickets, trip, travel, pass, entry, voucher, event, concert, show, perforated, dashed",
        tr: "Biletler, etkinlik, konser, gezi, sinema",
      },
      "tickets-plane": {
        en: "Tickets plane, plane, trip, airplane, flight, travel, fly, takeoff, vacation, passenger, pass, check-in, airport",
        tr: "Uçak biletleri, uçuş, seyahat, tatil, rezervasyon",
      },
      "traffic-cone": {
        en: "Traffic cone, roadworks, tarmac, safety, block",
        tr: "Trafik konisi, yol çalışması, duba, güvenlik, dikkat",
      },
      "train-front": {
        en: "Train front, railway, metro, subway, underground, high-speed, bullet, fast, track, line, station, transportation, vehicle, commute, travel, rail, liner, passenger",
        tr: "Tren, metro, istasyon, ulaşım, yolculuk, gar",
      },
      "train-front-tunnel": {
        en: "Train front tunnel, speed",
        tr: "Tünelde tren, metro, istasyon, ulaşım, marmaray",
      },
      "train-high-speed": { en: "Train high speed", tr: "Hızlı tren, yht, yolculuk, ulaşım, gar" },
      "train-track": { en: "Train track, railway, line", tr: "Tren rayı, demiryolu, hat, ulaşım" },
      "tram-front": {
        en: "Tram front, railway, metro, subway, underground, track, line, tourism",
        tr: "Tramvay, ulaşım, durak, raylı sistem, şehir içi",
      },
    },
  },
  {
    id: "travel",
    name: { en: "Travel", tr: "Seyahat" },
    icons: {
      compass: {
        en: "Compass, direction, north, east, south, west, browser",
        tr: "Pusula, yön, kuzey, keşfet, gezi, harita",
      },
      "concierge-bell": {
        en: "Concierge bell, reception, bell, porter",
        tr: "Resepsiyon zili, otel, hizmet, karşılama, servis",
      },
      "ferris-wheel": {
        en: "Ferris wheel, big wheel, daisy wheel, observation, attraction, entertainment, amusement park, theme park, funfair",
        tr: "Dönme dolap, lunapark, eğlence, panayır, gezi",
      },
      map: {
        en: "Map, location, navigation, travel",
        tr: "Harita, konum, gezi, yol tarifi, seyahat, rota",
      },
      "map-minus": {
        en: "Map minus, drop",
        tr: "Haritadan çıkar, konum sil, bölge kaldır, eksilt",
      },
      "map-pin": {
        en: "Map pin, location, waypoint, marker, drop",
        tr: "Konum iğnesi, adres, yer, harita, işaret",
      },
      "map-pin-check": {
        en: "Map pin check, added",
        tr: "Onaylı konum, adres doğru, varıldı, ziyaret edildi",
      },
      "map-pin-check-inside": {
        en: "Map pin check inside",
        tr: "İçi onaylı konum, adres doğru, varıldı, harita",
      },
      "map-pin-house": {
        en: "Map pin house, home, living, building, residence, architecture, address, poi, real estate, property, navigation, destination, geolocation, place, landmark",
        tr: "Ev konumu, adres, emlak, konut, ikamet",
      },
      "map-pin-minus": { en: "Map pin minus", tr: "Konum çıkar, adres sil, yer kaldır, harita" },
      "map-pin-minus-inside": {
        en: "Map pin minus inside",
        tr: "İçi eksili konum, adres sil, yer kaldır, harita",
      },
      "map-pin-off": {
        en: "Map pin off, remove",
        tr: "Üstü çizili konum iğnesi, adres yok, konum gizli, harita",
      },
      "map-pin-pen": { en: "Map pin pen", tr: "Kalemli konum, adresi düzenle, yer adı, harita" },
      "map-pin-plus": { en: "Map pin plus", tr: "Konum ekle, yeni adres, yer ekle, şube" },
      "map-pin-plus-inside": {
        en: "Map pin plus inside",
        tr: "İçi artılı konum, yeni adres, yer ekle, harita",
      },
      "map-pin-search": {
        en: "Map pin search, navigation, travel",
        tr: "Konum ara, adres bul, yakınımda, harita",
      },
      "map-pin-x": { en: "Map pin x", tr: "Çarpılı konum, adres yanlış, yer sil, iptal" },
      "map-pin-x-inside": {
        en: "Map pin x inside",
        tr: "İçi çarpılı konum, adres yanlış, yer sil, iptal",
      },
      "map-pinned": {
        en: "Map pinned, location, waypoint, marker, drop",
        tr: "Haritada işaretli yer, konum, adres, gezi, rota",
      },
      "map-plus": { en: "Map plus", tr: "Haritaya ekle, yeni bölge, konum ekle, rota" },
      "roller-coaster": {
        en: "Roller coaster, attraction, entertainment, amusement park, theme park, funfair",
        tr: "Hız treni, lunapark, eğlence, heyecan, tema parkı",
      },
    },
  },
  {
    id: "home",
    name: { en: "Home", tr: "Ev" },
    icons: {
      "air-vent": {
        en: "Air vent, air conditioner, ac, central air, cooling, climate-control",
        tr: "Klima, soğutma, havalandırma, serinlik, iklimlendirme",
      },
      "alarm-smoke": {
        en: "Alarm smoke, fire, alert, warning, detector, carbon monoxide, safety, equipment, amenities",
        tr: "Duman dedektörü, yangın alarmı, duman, uyarı, güvenlik, karbonmonoksit",
      },
      armchair: {
        en: "Armchair, sofa, furniture, leisure, lounge, loveseat, couch",
        tr: "Koltuk, mobilya, oturma odası, kanepe, dinlenme, dekorasyon",
      },
      bath: {
        en: "Bath, amenities, services, bathroom, shower",
        tr: "Küvet, banyo, duş, temizlik, yıkanma",
      },
      bed: { en: "Bed, sleep, hotel, furniture", tr: "Yatak, uyku, otel, yatak odası, dinlenme" },
      "bed-double": {
        en: "Bed double",
        tr: "Çift kişilik yatak, otel, uyku, yatak odası, konaklama",
      },
      "bed-single": {
        en: "Bed single",
        tr: "Tek kişilik yatak, otel, uyku, yatak odası, konaklama",
      },
      blender: {
        en: "Blender, mixer, appliances, food, liquid, juicer, vitamizer, mix, emulsify, smoothie, drink, blade, container, kitchen, milkshake, cocktail, beverage, culinary, shredder, processor, cooking, recipe, chef, restaurant",
        tr: "Blender, mikser, mutfak, içecek, smoothie, robot",
      },
      blinds: {
        en: "Blinds, shades, screen, curtain, shutter, roller blind, window, lighting, household, home",
        tr: "Jaluzi, perde, stor, pencere, panjur, ev",
      },
      bubbles: {
        en: "Bubbles, water, cleaning, soap, bath, hygiene, freshness, wash, foam, cleanliness, shampoo, purity, splash, lightness, airy, relaxation, spa, bubbly, fluid, floating, drop",
        tr: "Köpükler, sabun, su, banyo, temizlik, baloncuk",
      },
      "cooking-pot": {
        en: "Cooking pot, pod, cooking, recipe, food, kitchen, chef, restaurant, dinner, lunch, breakfast, meal, eat",
        tr: "Tencere, yemek, mutfak, tarif, akşam yemeği, pişirme",
      },
      fan: {
        en: "Fan, air, cooler, ventilation, ventilator, blower",
        tr: "Vantilatör, pervane, serinleme, havalandırma, fan",
      },
      faucet: {
        en: "Faucet, tap, spigot, water, drinking, fresh, source, pipes, plumbing, plumber, sink, basin, kitchen, bathroom, washroom, fixture, valve, flow, drinkable, potable, amenities, utilities, hydration",
        tr: "Musluk, su, tesisat, lavabo, çeşme, tesisatçı",
      },
      heater: {
        en: "Heater, heating, warmth, comfort, fire, stove, electric, electronics, amenities",
        tr: "Isıtıcı, soba, kalorifer, elektrikli ısıtıcı, kış",
      },
      lamp: {
        en: "Lamp, lighting, household, home, furniture",
        tr: "Abajur, lamba, ışık, aydınlatma, dekorasyon",
      },
      "lamp-ceiling": { en: "Lamp ceiling", tr: "Tavan lambası, avize, aydınlatma, ışık, ev" },
      "lamp-desk": {
        en: "Lamp desk, office, desk",
        tr: "Masa lambası, çalışma masası, ışık, ofis, ders",
      },
      "lamp-floor": {
        en: "Lamp floor, floor",
        tr: "Lambader, ayaklı lamba, ışık, salon, dekorasyon",
      },
      "lamp-wall-down": {
        en: "Lamp wall down, wall",
        tr: "Aşağı bakan aplik, duvar lambası, ışık, aydınlatma",
      },
      "lamp-wall-up": {
        en: "Lamp wall up, wall",
        tr: "Yukarı bakan aplik, duvar lambası, ışık, aydınlatma",
      },
      lightbulb: {
        en: "Lightbulb, idea, bright, lights, suggest, suggestion",
        tr: "Ampul, fikir, öneri, ışık, ilham, aydınlatma",
      },
      "lightbulb-off": {
        en: "Lightbulb off",
        tr: "Ampul kapalı, ışık kapalı, fikir yok, elektrik kesintisi",
      },
      microwave: {
        en: "Microwave, oven, cooker, toaster oven, bake",
        tr: "Mikrodalga, fırın, mutfak, ısıtma, beyaz eşya",
      },
      refrigerator: {
        en: "Refrigerator, fridge, freezer, cooler, icebox, chiller, cold storage",
        tr: "Buzdolabı, mutfak, beyaz eşya, soğutucu, yemek",
      },
      "robot-vacuum": {
        en: "Robot vacuum, appliance, cleaning, household, housekeeping, tool, maintenance, sweeping, hygiene, chores, automation, smart home, device, floor, dust, debris, navigation, sensor",
        tr: "Robot süpürge, temizlik, ev işi, akıllı ev",
      },
      "rocking-chair": {
        en: "Rocking chair, chair, furniture, seat, comfort, relax",
        tr: "Sallanan sandalye, mobilya, dinlenme, emeklilik, rahatlık",
      },
      "shelving-unit": {
        en: "Shelving unit, ledge, rack, storage, inventory, furniture, sill, shelves, shelf, organize, display, store, arrange, unit, cabinet, fixture, retail, warehouse",
        tr: "Raf, depo, stok, dolap, mobilya, düzen",
      },
      "shower-head": {
        en: "Shower head, shower, bath, bathroom, amenities, services",
        tr: "Duş başlığı, banyo, yıkanma, su, tesisat",
      },
      "soap-dispenser-droplet": {
        en: "Soap dispenser droplet, wash, bath, water, liquid, fluid, wet, moisture, damp, bead, globule",
        tr: "Sıvı sabunluk, el yıkama, hijyen, banyo, temizlik",
      },
      sofa: {
        en: "Sofa, armchair, furniture, leisure, lounge, loveseat, couch",
        tr: "Kanepe, koltuk, mobilya, salon, oturma odası",
      },
      toilet: { en: "Toilet, potty, bathroom, washroom", tr: "Klozet, tuvalet, wc, lavabo, banyo" },
      "towel-rack": {
        en: "Towel rack, flannel, bathroom, toiletries, sanitation, clean, fresh, dry, laundry, laundrette, hospitality, housekeeping, room service, spa break, health club, amenities, hanging",
        tr: "Havluluk, havlu, banyo, otel, çamaşır, temiz",
      },
      turntable: {
        en: "Turntable, record player, gramophone, stereo, phonograph, vinyl, lp, disc, platter, cut, music, analog, retro, dj deck, disc jockey, scratch, spinning",
        tr: "Pikap, plak çalar, plak, müzik, dj, nostalji",
      },
      "washing-machine": {
        en: "Washing machine, tumble dryer, amenities, electronics, cycle, clothes, rinse, spin, drum",
        tr: "Çamaşır makinesi, çamaşır, beyaz eşya, yıkama, ev işi",
      },
    },
  },
  {
    id: "buildings",
    name: { en: "Buildings", tr: "Binalar" },
    icons: {
      balcony: {
        en: "Balcony, accommodation, architecture, balustrade, booking, building, building management, home, home design, hotel, outdoor, patio, property, railing, real estate, terrace, veranda",
        tr: "Balkon, ev, apartman, otel, teras, emlak",
      },
      "brick-wall": {
        en: "Brick wall, bricks, mortar, cement, materials, construction, builder, labourer, quantity surveyor, blocks, stone",
        tr: "Tuğla duvar, inşaat, yapı, örme, usta, bina",
      },
      bridge: {
        en: "Bridge, overpass, cross over, traverse, viaduct, suspension, infrastructure, transportation, crossing, road, river, gate, golden, travel, landmark, route, maritime, clearance",
        tr: "Köprü, yol, geçit, boğaz, ulaşım, nehir",
      },
      building: {
        en: "Building, organisation, organization",
        tr: "Bina, şirket, ofis, apartman, kurum, emlak",
      },
      "building-complex": {
        en: "Building complex, business, company, enterprise, skyscraper, city",
        tr: "Bina grubu, şirket, plaza, gökdelen, site, şehir",
      },
      "building-complex-plus": {
        en: "Building complex plus, office, headquarters, startup, registration, onboarding, real estate, property",
        tr: "Bina grubu ekle, yeni şirket, yeni ofis, emlak, kayıt",
      },
      castle: {
        en: "Castle, fortress, stronghold, palace, chateau, building",
        tr: "Kale, hisar, şato, tarih, saray, gezi",
      },
      church: { en: "Church, temple, building", tr: "Kilise, ibadet, hristiyan, din, nikah, yapı" },
      dome: {
        en: "Dome, roof, cupola, rotunda, shelter, building, architecture, structure, church, christian, orthodox, byzantine, cathedral, basilica, chapel, monument, landmark, museum, observatory, heritage",
        tr: "Kubbe, cami, mimari, çatı, yapı",
      },
      "door-stairwell": {
        en: "Door stairwell, staircase, stairway, stairs, steps, ladder, transition, access, structure, spiral, building, vertical, movement, floor, level, entrance, entry, exit, egress, route, indoor, emergency exit",
        tr: "Merdiven boşluğu kapısı, yangın merdiveni, basamak, kat, bina",
      },
      factory: {
        en: "Factory, building, business, energy, industry, manufacture, sector",
        tr: "Fabrika, sanayi, üretim, imalat, endüstri",
      },
      fence: {
        en: "Fence, picket, panels, woodwork, diy, materials, suburban, garden, property, territory",
        tr: "Çit, bahçe, ahşap, sınır, arsa",
      },
      hospital: {
        en: "Hospital, infirmary, sanatorium, healthcare, doctor, hospice, clinic, emergency room, ward, building, medical, vet, sick, patient",
        tr: "Hastane, sağlık, doktor, klinik, acil servis, muayene",
      },
      hotel: {
        en: "Hotel, building, hostel, motel, inn",
        tr: "Otel, konaklama, tatil, rezervasyon, pansiyon",
      },
      house: {
        en: "House, home, living, building, residence, architecture, homepage",
        tr: "Ev, konut, yuva, ana sayfa, emlak, aile",
      },
      "house-arrow-left": {
        en: "House arrow left, enter, entry, check-in, arrival, ingress, sign in, automation, check in, arriving, sign-in, signin, login, presence, presence detection, smart home, iot, geofencing, access, welcome",
        tr: "Eve giriş, taşınma, konut girişi, varış, eve dönüş",
      },
      "house-arrow-right": {
        en: "House arrow right, exit, checkout, departure, egress, sign out, automation, rental, booking, vacating, move-out, guest, tenant, property management, presence detection, away mode, security, logout",
        tr: "Evden çıkış, taşınma, tahliye, ayrılış, kiralık",
      },
      "house-cog": {
        en: "House cog, property, automation",
        tr: "Ev ayarları, akıllı ev, ev bakımı, otomasyon, tadilat",
      },
      "house-heart": {
        en: "House heart, home sweet home, abode, healthy living, lifestyle",
        tr: "Kalpli ev, yuva, aile, huzur, evim güzel evim",
      },
      "house-plus": { en: "House plus, medical", tr: "Ev ekle, yeni konut, emlak, adres ekle" },
      "house-plus-center": {
        en: "House plus center, house, medical, health, clinic, healthcare, cross, first aid, doctor, home care, home visit, telemedicine, remote care",
        tr: "Artılı ev, evde bakım, sağlık ocağı, klinik, doktor",
      },
      "house-wifi": {
        en: "House wifi, connectivity",
        tr: "Evde wifi, internet, kablosuz, akıllı ev, modem",
      },
      houses: {
        en: "Houses, homes, housing, estate, living, buildings, development, residences, residential, village, neighbourhood, accommodation, community, dwellings, architecture",
        tr: "Evler, mahalle, site, konutlar, emlak, komşu",
      },
      landmark: {
        en: "Landmark, bank, building, capitol, finance, money, museum, art gallery, hall, institute, pediment, portico, doric, columns, pillars, classical, architecture, government, institution, monument, site, history, historic, library, temple, ancient, structure, loan, lending",
        tr: "Sütunlu bina, banka, müze, devlet dairesi, belediye, finans",
      },
      lighthouse: {
        en: "Lighthouse, beacon, coast, navigation, tower, sea, ocean, maritime, guide, safety, light, shine, port, marine, faro, signal, nautical, harbor, shore, light beam, wayfinding, guidance, onboarding, help, landmark",
        tr: "Deniz feneri, sahil, rehber, denizcilik, ışık, liman",
      },
      mosque: {
        en: "Mosque, masjid, islam, muslim, ramadan, eid, prayer, worship, building, minaret, dome, architecture, faith, religion, holy, sacred, landmark, community, spiritual, tourism, map, heritage",
        tr: "Cami, ibadet, namaz, islam, ramazan, bayram, minare",
      },
      "stairs-arrow-down-left": {
        en: "Stairs arrow down left, steps, stairwell, staircase, descending, downstairs, floor, level, wayfinding, signage, direction, diagonal, descent, egress, emergency exit, route",
        tr: "İnen merdiven, alt kat, basamak, aşağı in, bodrum",
      },
      "stairs-arrow-up-right": {
        en: "Stairs arrow up right, steps, stairwell, staircase, ascending, upstairs, floor, level, wayfinding, signage, direction, diagonal, access, transition, route, vertical",
        tr: "Çıkan merdiven, üst kat, basamak, yukarı çık",
      },
      store: {
        en: "Store, shop, supermarket, stand, boutique, building, sell, selling, merchant",
        tr: "Dükkan, mağaza, market, bakkal, esnaf, satış",
      },
      theater: {
        en: "Theater, theatre, entertainment, podium, stage, musical",
        tr: "Tiyatro sahnesi, gösteri, oyun, perde, konser",
      },
      "tower-control": {
        en: "Tower control, airport, travel, tower, transportation, lighthouse",
        tr: "Kontrol kulesi, havalimanı, uçuş, hava trafiği",
      },
      "warehouse-waves": {
        en: "Warehouse waves, lakehouse, lake warehouse, data lake, data warehouse, data platform, analytics, big data, water, lake",
        tr: "Dalgalı depo, veri gölü, veri ambarı, büyük veri, analiz",
      },
    },
  },
  {
    id: "food-beverage",
    name: { en: "Food & beverage", tr: "Yiyecek ve içecek" },
    icons: {
      amphora: {
        en: "Amphora, pottery, artifact, artefact, vase, ceramics, clay, archaeology, museum, wine, oil",
        tr: "Amfora, çömlek, vazo, arkeoloji, müze, seramik, testi",
      },
      apple: {
        en: "Apple, fruit, food, healthy, snack, nutrition, fresh, produce, grocery, organic, harvest, vitamin, red, green, juicy, sweet, tart, bite, orchard, plant, core, raw, diet",
        tr: "Elma, meyve, sağlıklı, manav, beslenme, diyet",
      },
      avocado: {
        en: "Avocado, fruit, snack, meal, lunch, ingredient, cooking, cookery, kitchen, cuisine, eating, healthy, nutrition, diet, guacamole, mexican, green, pit, seed, half, produce, vegetarian, vegan, grocery, supermarket, toast, superfood, plant based, ripe",
        tr: "Avokado, meyve, sağlıklı, kahvaltı, yemek, beslenme",
      },
      bacon: {
        en: "Bacon, rashers, smoked, streaky, crispy, meat, fast food, junk food, snack, dish, restaurant, brunch, lunch, meal, savory, savoury, cookery, cooking, grilled, barbecue, barbeque, bbq, pig, pork, breakfast, cured, butcher, sandwich, protein, grocery, kitchen",
        tr: "Domuz pastırması, bacon, et, kahvaltı, yemek",
      },
      banana: { en: "Banana, fruit, food", tr: "Muz, meyve, sağlıklı, manav, atıştırmalık" },
      barrel: {
        en: "Barrel, keg, drum, tank, wine, beer, oak, wood, firkin, hogshead, kilderkin, barrique, solera, aging, whiskey, brewery, distillery, winery, vineyard",
        tr: "Fıçı, varil, şarap, bira, petrol, depo",
      },
      bean: {
        en: "Bean, legume, soy, food, seed",
        tr: "Fasulye tanesi, baklagil, soya, tohum, yemek, kuru fasulye",
      },
      "bean-off": {
        en: "Bean off, soy free, allergy, intolerance, diet",
        tr: "Baklagilsiz, soyasız, alerji, diyet, fasulye yok",
      },
      beef: {
        en: "Beef, food, dish, restaurant, course, meal, meat, bbq, steak",
        tr: "Kırmızı et, biftek, mangal, yemek, kasap, sığır",
      },
      "beef-off": { en: "Beef off, vegetarian", tr: "Etsiz, vejetaryen, diyet, et yok, vegan" },
      beer: {
        en: "Beer, alcohol, bar, beverage, brewery, drink",
        tr: "Bira, alkol, bar, içki, birahane",
      },
      "beer-off": { en: "Beer off", tr: "Bira yok, alkolsüz, içki yasak, ayık" },
      "bottle-wine": {
        en: "Bottle wine, alcohol, drink, glass, goblet, chalice, vineyard, winery, red, white, rose, dry, sparkling, bar, party, nightclub, nightlife, sommelier, restaurant, dinner, meal",
        tr: "Şarap şişesi, alkol, içki, bağ, kadeh, kutlama",
      },
      "bowl-chopsticks": {
        en: "Bowl chopsticks, ramen, noodles, soup, cuisine, japanese, asian food, broth, udon, soba, pho, miso, noodle soup, noodle bowl, dining, poke, culinary, asian, chinese, oriental, eastern, brunch, lunch, dinner",
        tr: "Çubuklu kase, erişte, ramen, çorba, uzak doğu, japon mutfağı",
      },
      broccoli: {
        en: "Broccoli, leafy, crisp, fresh, culinary, vegetation, vegetable, food, healthy, vegan, vegetarian, nutrition, diet, plant, green, produce",
        tr: "Brokoli, sebze, sağlıklı, vegan, diyet, yemek",
      },
      cake: {
        en: "Cake, birthday, birthdate, celebration, party, surprise, gateaux, dessert, fondant, icing sugar, sweet, baking, candles, wish",
        tr: "Pasta, doğum günü, kutlama, tatlı, yaş günü, mum",
      },
      "cake-slice": { en: "Cake slice", tr: "Pasta dilimi, tatlı, kek, ikram, pastane" },
      can: {
        en: "Can, food, storage, groceries, tin, metal, recyclable, container, pantry, grocery, preserved",
        tr: "Konserve kutusu, teneke, gıda, kiler, market",
      },
      "can-soda": {
        en: "Can soda, beverage, drink, food, soda, tin, beer, alcohol, waste",
        tr: "Teneke içecek, gazoz, kola, meşrubat, kutu içecek",
      },
      candy: { en: "Candy, sugar, food, sweet", tr: "Şeker, şekerleme, tatlı, bayram, bonbon" },
      "candy-cane": {
        en: "Candy cane, christmas, xmas",
        tr: "Baston şeker, yılbaşı, noel, tatlı, kış",
      },
      "candy-off": {
        en: "Candy off, sugar free, allergy, intolerance, diet",
        tr: "Şekersiz, diyet, diyabet, şeker yok, alerji",
      },
      carrot: {
        en: "Carrot, orange, healthy, nature, fresh, root, produce, organic, nutrition, vegetable, food, eat",
        tr: "Havuç, sebze, sağlıklı, manav, tavşan, beslenme",
      },
      carton: {
        en: "Carton, milk, dairy, beverage, drink, diet, lactose, liquid, liter, litre, pint, pints, pasteurized, skim, skimmed, container, packaging, grocery, juice, cream, cow",
        tr: "Karton süt kutusu, süt, meyve suyu, içecek, market",
      },
      "carton-off": {
        en: "Carton off, lactose free, non dairy, allergy, intolerance, vegan",
        tr: "Sütsüz, laktozsuz, vegan, alerji, süt yok",
      },
      cheese: {
        en: "Cheese, swiss, holes, fondue, emmental, gouda, edam, cheddar, brie, mozzarella, feta, halloumi, gorgonzola, roquefort, camembert, dairy, snack, dish, restaurant, lunch, meal, savory, savoury, cookery, cooking, grilled",
        tr: "Peynir, kahvaltı, kaşar, süt ürünü, şarküteri",
      },
      "chef-hat": {
        en: "Chef hat, toque blanche, culinary cap, cooking, baking, culinary, gastronomy, food, kitchen, restaurant, cuisine, catering, meal, dining, gourmet, apron, uniform, menu, toque, cook, baker, cookery, headwear, headgear, cap, kitchen staff, culinary professional, food service, hospitality",
        tr: "Aşçı şapkası, şef, mutfak, yemek, tarif, restoran",
      },
      cherry: { en: "Cherry, fruit, food", tr: "Kiraz, meyve, vişne, yaz, manav" },
      "chocolate-bar": {
        en: "Chocolate bar, candy, dessert, snack, sweet, confectionery, cocoa, treat, sugar, nibble, munch",
        tr: "Çikolata, tatlı, kakao, atıştırmalık, bitter",
      },
      citrus: {
        en: "Citrus, lemon, orange, grapefruit, fruit",
        tr: "Narenciye, portakal, limon, mandalina, greyfurt, meyve",
      },
      coffee: {
        en: "Coffee, drink, cup, mug, tea, cafe, hot, beverage",
        tr: "Kahve, çay, mola, fincan, kafe, sıcak içecek",
      },
      cookie: {
        en: "Cookie, biscuit, snack, dessert, food, sweet, bakery, consent, privacy, legal, tracking, browser, website",
        tr: "Kurabiye, bisküvi, tatlı, çerez, gizlilik, atıştırmalık",
      },
      croissant: {
        en: "Croissant, bakery, cooking, food, pastry",
        tr: "Kruvasan, kahvaltı, fırın, pastane, hamur işi",
      },
      "cup-soda": {
        en: "Cup soda, beverage, cup, drink, soda, straw, water",
        tr: "Pipetli bardak, kola, soğuk içecek, gazoz, limonata",
      },
      cupcake: {
        en: "Cupcake, cake, dessert, food, celebration, sweet, baking, cooking",
        tr: "Kap kek, tatlı, pasta, kutlama, fırın",
      },
      dessert: {
        en: "Dessert, pudding, christmas, xmas, custard, iced bun, icing, fondant, cake, ice cream, gelato, sundae, scoop, dollop, sugar, food, sweet",
        tr: "Tatlı, puding, dondurma, pasta, ikram",
      },
      donut: {
        en: "Donut, doughnut, sprinkles, topping, fast food, junk food, snack, treat, sweet, sugar, dessert, hollow, ring",
        tr: "Donut, tatlı, çörek, atıştırmalık, halka tatlı",
      },
      drumstick: {
        en: "Drumstick, food, chicken, meat",
        tr: "Tavuk budu, et, yemek, kızartma, piliç",
      },
      "egg-fried": {
        en: "Egg fried, food, breakfast",
        tr: "Sahanda yumurta, kahvaltı, omlet, yemek",
      },
      "egg-off": {
        en: "Egg off, egg free, vegan, hatched, bad egg",
        tr: "Yumurtasız, vegan, alerji, diyet, yumurta yok",
      },
      "glass-water": {
        en: "Glass water, beverage, drink, glass, water",
        tr: "Bir bardak su, içecek, susuzluk, içme suyu, sağlık",
      },
      grape: { en: "Grape, fruit, wine, food", tr: "Üzüm, meyve, bağ, şarap, salkım" },
      ham: {
        en: "Ham, food, pork, pig, meat, bone, hock, knuckle, gammon, cured",
        tr: "Jambon, et, but, domuz, şarküteri",
      },
      hamburger: {
        en: "Hamburger, burger, cheeseburger, meat, beef, patty, bun, fast food, junk food, takeaway, takeout, snack, dish, restaurant, lunch, meal, savory, savoury, cookery, cooking, grilled, barbecue, barbeque, bbq, lettuce, tomato, relish, pickles, onions, ketchup, mustard, mayonnaise",
        tr: "Hamburger, burger, köfte, fast food, yemek siparişi",
      },
      hop: { en: "Hop, beer, brewery, drink", tr: "Şerbetçi otu, bira, bitki, mayalama" },
      "hop-off": {
        en: "Hop off, hop free, allergy, intolerance, diet",
        tr: "Şerbetçi otu yok, alerji, diyet, birasız",
      },
      "ice-cream-bowl": {
        en: "Ice cream bowl, gelato, food, dessert, dish, restaurant, course, meal",
        tr: "Kasede dondurma, tatlı, yaz, kup, pastane",
      },
      "ice-cream-cone": {
        en: "Ice cream cone, gelato, food",
        tr: "Külahta dondurma, tatlı, yaz, kornet, serinlik",
      },
      lollipop: {
        en: "Lollipop, lolly, candy, sugar, food, sweet, dessert, spiral",
        tr: "Lolipop, şeker, tatlı, çocuk, şekerleme",
      },
      mango: {
        en: "Mango, fruit, food, tropical, summer, exotic, healthy, ripe, yellow, juice, smoothie, snack, produce",
        tr: "Mango, meyve, tropikal, yaz, meyve suyu",
      },
      martini: {
        en: "Martini, cocktail, alcohol, beverage, bar, drink, glass, spirit, party, celebration, mixer",
        tr: "Martini, kokteyl, alkol, bar, parti, kadeh",
      },
      milk: {
        en: "Milk, lactose, bottle, beverage, drink, water, diet",
        tr: "Süt şişesi, süt, içecek, kahvaltı, market",
      },
      "milk-off": {
        en: "Milk off, lactose free, allergy, intolerance",
        tr: "Süt yok, laktozsuz, vegan, alerji, sütsüz",
      },
      nut: {
        en: "Nut, hazelnut, acorn, food, diet",
        tr: "Fındık, kuruyemiş, meşe palamudu, çerez, atıştırmalık",
      },
      "nut-off": {
        en: "Nut off, allergy, intolerance",
        tr: "Kuruyemişsiz, fındıksız, alerji, fıstık yok, diyet",
      },
      pizza: { en: "Pizza, pie, quiche, food", tr: "Pizza, yemek, dilim, sipariş, fast food" },
      popcorn: {
        en: "Popcorn, cinema, movies, films, salted, sweet, sugar, candy, snack",
        tr: "Patlamış mısır, sinema, film, atıştırmalık, dizi gecesi",
      },
      popsicle: {
        en: "Popsicle, ice lolly, ice cream, sweet, food",
        tr: "Çubuk dondurma, buzlu dondurma, yaz, tatlı, serinlik",
      },
      salad: {
        en: "Salad, food, vegetarian, dish, restaurant, course, meal, side, vegetables, health",
        tr: "Salata, sağlıklı, diyet, sebze, yemek, vejetaryen",
      },
      sandwich: {
        en: "Sandwich, food, snack, dish, restaurant, lunch, meal",
        tr: "Sandviç, öğle yemeği, atıştırmalık, tost, ekmek arası",
      },
      soup: {
        en: "Soup, food, dish, restaurant, course, meal, bowl, starter",
        tr: "Çorba, yemek, kase, sıcak, lokanta, mercimek",
      },
      utensils: {
        en: "Utensils, fork, knife, cutlery, flatware, tableware, silverware, food, restaurant, meal, breakfast, dinner, supper",
        tr: "Çatal bıçak, yemek, restoran, lokanta, sofra",
      },
      "utensils-crossed": {
        en: "Utensils crossed",
        tr: "Çapraz çatal bıçak, yemek, restoran, lokanta, mutfak",
      },
      wheat: {
        en: "Wheat, corn, cereal, grain, gluten",
        tr: "Buğday, tahıl, başak, un, ekmek, gluten, tarım",
      },
      "wheat-off": {
        en: "Wheat off, gluten free, allergy, intolerance, diet",
        tr: "Glütensiz, çölyak, buğday yok, diyet, alerji",
      },
      wine: {
        en: "Wine, alcohol, beverage, bar, drink, glass, sommelier, vineyard, winery",
        tr: "Şarap kadehi, alkol, içki, bar, akşam yemeği",
      },
      "wine-off": {
        en: "Wine off, alcohol free, abstinence, abstaining, teetotalism, allergy, intolerance",
        tr: "Alkolsüz, içki yok, şarap yasak, ayık",
      },
    },
  },
  {
    id: "medical",
    name: { en: "Medical", tr: "Sağlık" },
    icons: {
      activity: {
        en: "Activity, pulse, action, motion, movement, exercise, fitness, healthcare, heart rate monitor, vital signs, vitals, emergency room, er, intensive care, hospital, defibrillator, earthquake, seismic, magnitude, richter scale, aftershock, tremor, shockwave, audio, waveform, synthesizer, synthesiser, music",
        tr: "Hareketlilik, nabız, etkinlik, kalp atışı, egzersiz, sağlık, aktivite",
      },
      ambulance: {
        en: "Ambulance, emergency, medical, vehicle, siren, healthcare, transportation, rescue, urgent, first aid",
        tr: "Ambulans, acil, hastane, ilk yardım, sağlık, siren",
      },
      bandage: {
        en: "Bandage, plaster, band-aid, first aid, medical, health, wound, injury, care, treatment, healing, protection, emergency, aid, safety, patch, patient",
        tr: "Yara bandı, ilk yardım, yara, sağlık, tedavi, pansuman",
      },
      "bone-fracture": {
        en: "Bone fracture, bone, fracture, injury, orthopedic, medical, anatomy, skeletal, broken, xray, trauma, health, vet, veterinary, crack, break, damage",
        tr: "Kırık kemik, kırık, ortopedi, sakatlık, röntgen, yaralanma",
      },
      "briefcase-medical": {
        en: "Briefcase medical, doctor, medicine, first aid",
        tr: "İlk yardım çantası, doktor, sağlık, ecza, acil, tıbbi",
      },
      cigarette: { en: "Cigarette, smoking", tr: "Sigara, tütün, içmek, sigara molası, izmarit" },
      "cigarette-off": {
        en: "Cigarette off, no-smoking",
        tr: "Sigara içilmez, sigara yasak, sigarayı bırakma, dumansız",
      },
      "clipboard-plus": {
        en: "Clipboard plus, document, medical, report, doctor",
        tr: "Panoya ekle, tıbbi rapor, yeni form, doktor, belge",
      },
      cross: {
        en: "Cross, healthcare, first aid",
        tr: "Sağlık haçı, ilk yardım, hastane, eczane, artı",
      },
      "heart-pulse": {
        en: "Heart pulse, heartbeat, pulse, health, medical, blood pressure, cardiac, systole, diastole",
        tr: "Kalp atışı, nabız, sağlık, tansiyon, kardiyoloji, doktor",
      },
      "iv-bag": {
        en: "Iv bag, intravenous, therapy, infusion, medicine, medication, treatment, healthcare, hydration, vitamin, supplement, blood, donation, chemotherapy, clinic, feeding tube, administration, health, regeneration",
        tr: "Serum torbası, hastane, tedavi, ilaç, damar yolu, vitamin",
      },
      pill: {
        en: "Pill, medicine, medication, drug, prescription, tablet, pharmacy, sick, illness",
        tr: "Hap, ilaç, eczane, tedavi, kapsül, reçete",
      },
      "pill-bottle": {
        en: "Pill bottle, supplement, vitamin, capsule, jar, container, healthcare, pharmaceutical",
        tr: "İlaç kutusu, hap, vitamin, eczane, takviye, reçete",
      },
      "scan-heart": {
        en: "Scan heart, heart rate, pulse, monitoring, healthiness, screening",
        tr: "Kalp taraması, nabız, sağlık kontrolü, ekg, check-up",
      },
      "shield-plus": {
        en: "Shield plus, professional, enterprise, full, maximum, upgraded, ultra, activate, enable, medic",
        tr: "Kalkan ekle, koruma ekle, sağlık sigortası, güvenlik artır",
      },
      tablets: {
        en: "Tablets, medicine, medication, drug, prescription, pills, pharmacy",
        tr: "Tablet ilaçlar, hap, eczane, tedavi, reçete",
      },
      toothbrush: {
        en: "Toothbrush, dental care, oral hygiene, brushing, teeth, dentist, bathroom, toiletries, personal care, cleaning, bristles, handle, plaque, toothpaste, self care, grooming",
        tr: "Diş fırçası, ağız bakımı, diş hekimi, banyo, hijyen",
      },
      "toothbrush-sparkles": {
        en: "Toothbrush sparkles, fresh, clean",
        tr: "Parıltılı diş fırçası, temiz dişler, ağız bakımı, ferahlık",
      },
      "user-round-stethoscope": {
        en: "User round stethoscope, doctor, physician, clinician, practitioner, healthcare, medical, medicine, hospital, clinic, stethoscope, health, consultation, examination, diagnosis, care provider, medical staff",
        tr: "Doktor, hekim, muayene, sağlık, hastane, randevu",
      },
    },
  },
  {
    id: "sports",
    name: { en: "Sports", tr: "Spor" },
    icons: {
      award: {
        en: "Award, achievement, badge, rosette, prize, winner, skill, skills, expertise",
        tr: "Ödül rozeti, başarı, madalya, kazanan, birincilik, uzmanlık",
      },
      "ball-wave": {
        en: "Ball wave, polo, watercraft, athlete, feature, sport, ball, aquatic, swimming, pool, team, game, competition, olympic, water, match, aquatic sports, water polo, aquatics, water sports, pool sport, team sport, tournament, league",
        tr: "Su topu, havuz, yüzme, top, spor, takım",
      },
      baseball: {
        en: "Baseball, home run, pitcher, bat, innings, rounders, softball, diamond, catcher",
        tr: "Beyzbol topu, spor, maç, top, atıcı",
      },
      basketball: {
        en: "Basketball, bounce, hoop, netball, court, dribble, slam dunk, alley-oop, team, score, nba",
        tr: "Basketbol topu, basket, spor, maç, pota, nba",
      },
      "beach-ball": {
        en: "Beach ball, inflatable, summer, holiday, vacation, seaside, toys, kids, children, play, pool",
        tr: "Plaj topu, deniz, yaz, tatil, kumsal, oyun, çocuk",
      },
      "bow-arrow": {
        en: "Bow arrow, archer, archery, game, war, weapon",
        tr: "Yay ve ok, okçuluk, spor, silah, av, hedef",
      },
      bowling: {
        en: "Bowling, ten-pin, 10 pin, pins, ball, lane, alley, strike, spare, score, indoor",
        tr: "Bowling, lobut, top, spor, eğlence, oyun",
      },
      "boxing-glove": {
        en: "Boxing glove, sports, mma, fight, combat, martial arts, training, equipment, athlete, competition, ultimate, fighting, championship, punch, hand, fist, jab, protection, padding",
        tr: "Boks eldiveni, dövüş, spor, maç, antrenman, kavga",
      },
      cap: {
        en: "Cap, hat, baseball, baseball cap, snapback, trucker hat, visor, peak, brim, headwear, headgear, sports, merchandise, apparel, fashion, accessory, casual, shopping, store, clothing, clothes",
        tr: "Şapka, kep, beyzbol şapkası, giyim, aksesuar",
      },
      "circle-gauge": {
        en: "Circle gauge, dashboard, dial, meter, speed, pressure, measure, level",
        tr: "Yuvarlak gösterge, hız, kadran, basınç, performans, kilometre",
      },
      "circle-star": {
        en: "Circle star, badge, medal, honour, decoration, order, pin, laurel, trophy, medallion, insignia, bronze, silver, gold",
        tr: "Dairede yıldız, madalya, rozet, favori, ödül, nişan",
      },
      dumbbell: {
        en: "Dumbbell, barbell, weight, workout, gym",
        tr: "Dambıl, spor, ağırlık, spor salonu, egzersiz, fitness",
      },
      "fishing-hook": {
        en: "Fishing hook, sea, boating, angler, bait, reel, tackle, marine, outdoors, fish, fishing, hook, sports, travel",
        tr: "Olta iğnesi, balık tutma, balıkçılık, deniz, kanca",
      },
      "fishing-rod": {
        en: "Fishing rod, fishing, rod, hobby, equipment, reel",
        tr: "Olta, balık tutma, balıkçılık, hobi, kamış",
      },
      football: {
        en: "Football, soccer, futbol, kick, pitch, goal, score, bounce",
        tr: "Futbol topu, maç, spor, gol, halı saha, takım",
      },
      "football-helmet": {
        en: "Football helmet, american, gridiron, team, protective equipment, protection, padding, headgear, safety, concussion, nfl",
        tr: "Amerikan futbolu kaskı, spor, koruma, maç, takım",
      },
      "golf-ball": {
        en: "Golf ball, score, club, course, tee, fairway, green, putting, putt, golfer, hole, tournament, recreation, leisure, outdoor",
        tr: "Golf topu, spor, saha, sopa, delik",
      },
      "hockey-stick": {
        en: "Hockey stick, sport, campus, puck, athlete, ice, player, goal, cricket, bat, sports, game, equipment, stick, ball, match, play",
        tr: "Hokey sopası, spor, buz hokeyi, maç, takım",
      },
      "ice-skate": {
        en: "Ice skate, skates, ice rink, figure skating, speed skating, boots, shoes, footwear, winter",
        tr: "Buz pateni, kış sporu, artistik patinaj, pist, ayakkabı",
      },
      jacket: {
        en: "Jacket, outerwear, fashion, apparel, styled, warm, outfit, wear, coat, blazer, tuxedo, tailor, uniform, attire, clothing, clothes, shopping, cold, warmth, winter, outdoors",
        tr: "Ceket, mont, giyim, moda, kıyafet, kaban",
      },
      kayak: {
        en: "Kayak, boat, paddle, water, sport, recreation, adventure, outdoors, equipment, lake, ocean",
        tr: "Kano, kayak teknesi, kürek, su sporu, nehir",
      },
      medal: {
        en: "Medal, prize, sports, winner, trophy, award, achievement",
        tr: "Madalya, ödül, başarı, birincilik, spor, şampiyon",
      },
      podium: {
        en: "Podium, award, stage, winner, celebration, performance, medal, success, achievement, highlight, ranking, winning, place, placing, leaderboard, first, second, third, gold, silver, bronze",
        tr: "Ödül kürsüsü, birincilik, sıralama, yarışma, kazanan, podyum",
      },
      "rugby-ball": {
        en: "Rugby ball, rugby, american football, goal, sport, american, gridiron, pigskin, quarterback, touchdown, kick, team, score, super bowl, nfl, pitch, bounce",
        tr: "Ragbi topu, amerikan futbolu, spor, maç",
      },
      shuttlecock: {
        en: "Shuttlecock, badminton, birdie, feather, racket, racquet, net, sports, equipment",
        tr: "Badminton topu, tüylü top, spor, raket",
      },
      "sport-shoe": {
        en: "Sport shoe, footwear, sports, running, athletic, shoe, sneaker, training, exercise, fitness",
        tr: "Spor ayakkabı, koşu, egzersiz, sneaker, yürüyüş",
      },
      "square-star": {
        en: "Square star, badge, medal, honour, decoration, order, pin, laurel, trophy, medallion, insignia, bronze, silver, gold",
        tr: "Karede yıldız, favori, rozet, ödül, madalya",
      },
      "steering-wheel": {
        en: "Steering wheel, driving, driver, steering, wheel, helm, racing, racer, motor sport, formula one, formula 1, f1, car, vehicle, direction, cockpit, automotive",
        tr: "Direksiyon, araba, şoför, sürüş, ehliyet, yarış",
      },
      "table-tennis": {
        en: "Table tennis, ping-pong, bat, paddle, racquet, racket, net, bounce, score",
        tr: "Masa tenisi, pinpon, raket, spor, top",
      },
      "tennis-ball": {
        en: "Tennis ball, court, racquet, racket, net, deuce, love, bounce",
        tr: "Tenis topu, spor, raket, kort, maç",
      },
      trophy: {
        en: "Trophy, prize, sports, winner, achievement, award, champion, celebration, victory, competition, tournament, leaderboard, ranking, success, reward, cup, first, gold, result",
        tr: "Kupa, şampiyon, ödül, yarışma, birincilik, zafer",
      },
      volleyball: {
        en: "Volleyball, beach, sand, net, holiday, vacation, summer, soccer, football, futbol, kick, pitch, goal, score, bounce, leather, wool, yarn, knitting, sewing, thread, embroidery, textile",
        tr: "Voleybol topu, spor, maç, file, plaj voleybolu",
      },
      "waves-ladder": {
        en: "Waves ladder, swimming, water, pool, lifeguard, ocean",
        tr: "Yüzme havuzu, havuz, yüzme, su, tatil, otel",
      },
      whistle: {
        en: "Whistle, alert, signal, sound, blow, noise, coach, trainer, referee, gym, game, training, sports, traffic cops, police, lifeguard, safety, rescue, emergency",
        tr: "Düdük, hakem, antrenör, maç, uyarı, spor",
      },
    },
  },
  {
    id: "gaming",
    name: { en: "Gaming", tr: "Oyun" },
    icons: {
      bomb: {
        en: "Bomb, fatal, error, crash, blockbuster, mine, explosion, explode, explosive",
        tr: "Bomba, patlama, patlayıcı, tehlike, çökme, hata",
      },
      "book-a": {
        en: "Book a, dictionary, define, definition, thesaurus, encyclopedia, encyclopaedia, language, translate, alphabetical, a-z, ordered",
        tr: "Sözlük, dil, çeviri, alfabe, kelime, ansiklopedi",
      },
      "book-text": {
        en: "Book text, docs, wiki, knowledge base",
        tr: "Yazılı kitap, kılavuz, belge, bilgi bankası, wiki",
      },
      "book-type": {
        en: "Book type, thesaurus, synonym, language, translate, fonts, collection",
        tr: "Yazı tipi kitabı, font, tipografi, eş anlamlılar, dil",
      },
      "book-x": {
        en: "Book x, code, coding, version control, git, repository, misinformation, disinformation, misinformed, charlatan, sophistry, false, lies, untruth, propaganda, censored, forbidden, prohibited, banned, uneducated, re-education, unlearn",
        tr: "Çarpılı kitap, iptal, yanlış bilgi, kitap sil, geçersiz",
      },
      "chess-bishop": {
        en: "Chess bishop, mitre, miter, piece, board game, religion",
        tr: "Satrançta fil, taş, oyun, strateji, satranç",
      },
      "chess-king": {
        en: "Chess king, ruler, crown, piece, board game, stalemate",
        tr: "Satrançta şah, kral, taş, oyun, strateji, satranç",
      },
      "chess-knight": {
        en: "Chess knight, piece, horse, board game",
        tr: "Satrançta at, taş, oyun, strateji, satranç",
      },
      "chess-pawn": {
        en: "Chess pawn, piece, board game",
        tr: "Satrançta piyon, taş, oyun, strateji, satranç",
      },
      "chess-queen": {
        en: "Chess queen, ruler, crown, piece, board game, stalemate",
        tr: "Satrançta vezir, kraliçe, taş, oyun, strateji, satranç",
      },
      "chess-rook": {
        en: "Chess rook, castle, piece, board game",
        tr: "Satrançta kale, taş, oyun, strateji, satranç",
      },
      computer: {
        en: "Computer, pc, chassis, codespaces",
        tr: "Bilgisayar, masaüstü, kasa, ekran, ofis, pc",
      },
      crown: {
        en: "Crown, diadem, tiara, circlet, corona, king, ruler, winner, favorite, favourite, premium, vip, exclusive, pro",
        tr: "Taç, kral, kraliçe, lider, birinci, premium",
      },
      "dice-1": {
        en: "Dice 1, dice, random, tabletop, 1, board, game",
        tr: "Zarda bir, oyun, şans, tavla, yek",
      },
      "dice-2": {
        en: "Dice 2, dice, random, tabletop, 2, board, game",
        tr: "Zarda iki, oyun, şans, tavla, dü",
      },
      "dice-3": {
        en: "Dice 3, dice, random, tabletop, 3, board, game",
        tr: "Zarda üç, oyun, şans, tavla, se",
      },
      "dice-4": {
        en: "Dice 4, dice, random, tabletop, 4, board, game",
        tr: "Zarda dört, oyun, şans, tavla, cihar",
      },
      "dice-5": {
        en: "Dice 5, dice, random, tabletop, 5, board, game",
        tr: "Zarda beş, oyun, şans, tavla, penç",
      },
      "dice-6": {
        en: "Dice 6, dice, random, tabletop, 6, board, game",
        tr: "Zarda altı, oyun, şans, tavla, şeş",
      },
      dices: {
        en: "Dices, dice, random, tabletop, board, game",
        tr: "Zarlar, oyun, şans, tavla, kumar, rastgele",
      },
      gamepad: { en: "Gamepad, console", tr: "Oyun kumandası, oyun, konsol, eğlence, gamepad" },
      "gamepad-2": {
        en: "Gamepad 2",
        tr: "Modern oyun kumandası, oyun, konsol, playstation, xbox",
      },
      "gamepad-directional": {
        en: "Gamepad directional, direction, arrow, controller, navigation, button, move, pointer, arrowhead, game, gaming",
        tr: "Yön tuşları, oyun, konsol, kumanda, hareket",
      },
      ghost: {
        en: "Ghost, spirit, haunt, specter, apparition, wraith, shade, phantom, entity, shadow, silhouette, pac-man, spooky, halloween, haunted, invisible, hidden, empty, dead, obsolete, outdated, arcade, classic, retro, costume, sheet",
        tr: "Hayalet, cadılar bayramı, korku, ruh, gizli",
      },
      goal: {
        en: "Goal, flag, bullseye, result, outcome, objective, okr",
        tr: "Hedefte bayrak, hedef, amaç, başarı, sonuç",
      },
      gpu: {
        en: "Gpu, processor, cores, technology, computer, chip, circuit, specs, graphics processing unit, video card, display adapter, gddr, rendering, digital image processing, crypto mining",
        tr: "Ekran kartı, grafik kartı, bilgisayar, donanım, oyun",
      },
      joystick: {
        en: "Joystick, game, console, control stick",
        tr: "Joystick, oyun kolu, atari, konsol, kumanda",
      },
      "monitor-pc": { en: "Monitor pc", tr: "Masaüstü bilgisayar, pc, kasa, ekran, ofis" },
      "pc-case": {
        en: "Pc case, personal computer, computer, chassis, workstation, tower, hardware, setup, gaming",
        tr: "Bilgisayar kasası, pc, donanım, masaüstü, oyuncu bilgisayarı",
      },
      "playing-card": {
        en: "Playing card, deck, draw, deal, shuffle, chance, random, selection, tabletop, flashcard, study, learning, prompt, icebreaker, conversation, collectible, trading, poker, casino, game, gambling, suit",
        tr: "İskambil kartı, oyun, şans, kart, deste",
      },
      "playing-cards": {
        en: "Playing cards, deck, stack, shuffle, deal, draw, hand, tabletop, planning poker, scrum, agile, estimation, estimate, flashcards, study, learning, collectible, collection, trading, poker, casino, game, gambling, suit",
        tr: "İskambil destesi, oyun, kartlar, kağıt oyunu, poker",
      },
      puzzle: {
        en: "Puzzle, component, module, part, piece",
        tr: "Yapboz parçası, puzzle, eklenti, oyun, parça, çözüm",
      },
      "rectangle-goggles": {
        en: "Rectangle goggles, vr, virtual, augmented, reality, headset, goggles",
        tr: "Sanal gerçeklik gözlüğü, vr, artırılmış gerçeklik, oyun, teknoloji",
      },
      rocket: {
        en: "Rocket, release, boost, launch, space, version, deploy, deployment",
        tr: "Roket, lansman, uzay, başlangıç, hız, girişim",
      },
      scroll: {
        en: "Scroll, paper, log, scripture, document, notes, parchment, list, long, script, story, code, coding",
        tr: "Parşömen, tarih, belge, ferman, hikaye, rulo",
      },
      "scroll-text": {
        en: "Scroll text, changelog, release notes",
        tr: "Yazılı parşömen, sürüm notları, belge, kurallar, tarih",
      },
      skull: {
        en: "Skull, death, danger, bone",
        tr: "Kurukafa, ölüm, tehlike, iskelet, korsan, zehir",
      },
      sword: {
        en: "Sword, battle, challenge, combat, duel, fantasy, game, knight, melee, medieval, offense, rpg, sharp, weapon, war, warrior",
        tr: "Kılıç, savaş, oyun, şövalye, silah",
      },
      swords: {
        en: "Swords, battle, challenge, combat, conflict, crossed, duel, faction, fantasy, game, melee, medieval, opponent, rivalry, rpg, versus, weapon, war, warrior",
        tr: "Çapraz kılıçlar, savaş, düello, rekabet, oyun, mücadele",
      },
      target: {
        en: "Target, logo, bullseye, deadline, projects, overview, work, productivity, result, outcome, objective, okr",
        tr: "Hedef, amaç, nişan, dart, odak, verim",
      },
      "tic-tac-toe": {
        en: "Tic tac toe, game, board, grid, strategy, noughts and crosses",
        tr: "XOX oyunu, oyun, strateji, üçtaş, eğlence",
      },
      "toy-brick": {
        en: "Toy brick, lego, block, addon, plugin, integration",
        tr: "Oyuncak blok, lego, çocuk, oyun, eklenti",
      },
    },
  },
  {
    id: "animals",
    name: { en: "Animals", tr: "Hayvanlar" },
    icons: {
      bird: {
        en: "Bird, peace, freedom, wing, avian, tweet",
        tr: "Kuş, özgürlük, barış, doğa, hayvan, kanat",
      },
      birdhouse: {
        en: "Birdhouse, bird, garden, home, house, woodwork",
        tr: "Kuş yuvası, kuş evi, bahçe, doğa, ahşap",
      },
      bone: {
        en: "Bone, health, skeleton, skull, death, pets, dog",
        tr: "Kemik, köpek, iskelet, sağlık, ortopedi, mama",
      },
      bug: {
        en: "Bug, issue, error, defect, testing, troubleshoot, problem, report, debug, code, insect, beetle",
        tr: "Böcek, hata, yazılım hatası, sorun, haşere, test",
      },
      "bug-off": {
        en: "Bug off, fixed, resolved, kill, exterminate, pest control",
        tr: "Böcek yok, hata giderildi, ilaçlama, haşere kontrolü, çözüldü",
      },
      "bug-play": {
        en: "Bug play, reproduce",
        tr: "Oynat düğmeli böcek, hatayı tekrarla, test, yazılım hatası",
      },
      "bug-stop": {
        en: "Bug stop",
        tr: "Dur işaretli böcek, hata ayıklamayı durdur, yazılım hatası, test",
      },
      "bug-x": {
        en: "Bug x, invalid, unresolved",
        tr: "Çarpılı böcek, geçersiz hata, çözülmedi, yazılım hatası",
      },
      cat: {
        en: "Cat, animal, pet, kitten, feline",
        tr: "Kedi, evcil hayvan, yavru kedi, pati, veteriner",
      },
      dog: {
        en: "Dog, animal, pet, puppy, hound, canine",
        tr: "Köpek, evcil hayvan, yavru köpek, pati, veteriner",
      },
      doghouse: {
        en: "Doghouse, kennel, pet, shelter, canine, puppy, backyard",
        tr: "Köpek kulübesi, evcil hayvan, bahçe, barınak",
      },
      duck: {
        en: "Duck, waterfowl, quack, feather, swan, mallard, duvet, nature, ducky, rubber duck, wildlife, animal, bird, fowl, avian",
        tr: "Ördek, kuş, hayvan, göl, banyo ördeği",
      },
      egg: {
        en: "Egg, bird, chicken, nest, hatch, shell, incubate, soft boiled, hard, breakfast, brunch, morning, easter",
        tr: "Yumurta, kahvaltı, tavuk, protein, paskalya",
      },
      "egg-crack": {
        en: "Egg crack, life, chick, poultry, oval, break, fragile, damaged, broken, cooking, recipe, baking, farm, surprise, reveal, reward",
        tr: "Çatlak yumurta, kırık, civciv, tarif, kırılgan",
      },
      feather: {
        en: "Feather, quill, plume, writing, author, literature, poetry, manuscript, bird, plumage, lightweight, soft",
        tr: "Tüy, kuş, yazar, edebiyat, hafif, şiir",
      },
      fish: {
        en: "Fish, dish, restaurant, course, meal, seafood, pet, sea, marine",
        tr: "Balık, deniz ürünü, yemek, akvaryum, balıkçı",
      },
      "fish-off": {
        en: "Fish off, food, animal, allergy, intolerance, diet",
        tr: "Balıksız, alerji, diyet, balık yok, vegan",
      },
      "fish-symbol": {
        en: "Fish symbol",
        tr: "Balık simgesi, deniz ürünü, balıkçı, hristiyan, alerjen",
      },
      origami: { en: "Origami, paper, bird", tr: "Origami, kağıt katlama, kuş, el işi, turna" },
      panda: {
        en: "Panda, animal, wildlife, bear, zoo, bamboo",
        tr: "Panda, hayvan, ayı, hayvanat bahçesi, bambu",
      },
      "paw-print": {
        en: "Paw print, pets, vets, veterinarian, domesticated, cat, dog, bear",
        tr: "Pati, evcil hayvan, kedi, köpek, veteriner",
      },
      rabbit: {
        en: "Rabbit, animal, rodent, pet, pest, bunny, hare, fast, speed, hop",
        tr: "Tavşan, hayvan, hızlı, evcil hayvan, paskalya",
      },
      rat: {
        en: "Rat, mouse, mice, gerbil, rodent, pet, pest, plague, disease",
        tr: "Sıçan, fare, kemirgen, hayvan, haşere",
      },
      shell: {
        en: "Shell, beach, sand, holiday, sea life, fossil, ammonite, biology, ocean, terminal, command line, session, bash, zsh, roll, wrap, chewing gum, bubble gum, sweet, sugar, hosepipe, carpet, string, spiral, spinner, hypnotise, hypnosis",
        tr: "Deniz kabuğu, sahil, kumsal, tatil, midye, salyangoz",
      },
      shrimp: {
        en: "Shrimp, seafood, shellfish, crustacean, prawn, scallop, whelk, arthropod, littleneck, quahog, marine, creature, fisherman, ocean, fresh, cuisine, marine-life",
        tr: "Karides, deniz ürünü, yemek, balıkçı",
      },
      "shrimp-off": {
        en: "Shrimp off, allergy, intolerance, diet",
        tr: "Karidessiz, kabuklu deniz ürünü yok, alerji, diyet",
      },
      snail: {
        en: "Snail, animal, insect, slow, speed, delicacy, spiral",
        tr: "Salyangoz, yavaş, hayvan, bahçe, spiral",
      },
      squirrel: {
        en: "Squirrel, animal, rodent, pet, pest, nuts, retrieve, updates, storage, stash",
        tr: "Sincap, hayvan, orman, fındık, doğa, park",
      },
      turtle: {
        en: "Turtle, animal, pet, tortoise, slow, speed",
        tr: "Kaplumbağa, yavaş, hayvan, evcil hayvan, deniz",
      },
      worm: {
        en: "Worm, invertebrate, grub, larva, snake, crawl, wiggle, slither, pest control, computer virus, malware",
        tr: "Solucan, kurtçuk, toprak, yem, zararlı yazılım",
      },
    },
  },
  {
    id: "nature",
    name: { en: "Nature", tr: "Doğa" },
    icons: {
      "big-wave": {
        en: "Big wave, tsunami, water, sea, ocean, surf, swell, tide, coast, flood, disaster, hazard",
        tr: "Büyük dalga, deniz, sörf, tsunami, okyanus, sel",
      },
      binoculars: {
        en: "Binoculars, field glasses, lorgnette, pince-nez, observation, sightseeing, nature, wildlife, birdwatching, scouting, surveillance, search, discovery, monitoring, lookout, viewpoint, travel, tourism, research",
        tr: "Dürbün, gözlem, keşif, arama, doğa, kuş gözlemi",
      },
      cannabis: { en: "Cannabis, weed, leaf", tr: "Kenevir, esrar, yaprak, bitki, ot" },
      "cannabis-off": {
        en: "Cannabis off",
        tr: "Kenevir yasak, esrar yok, uyuşturucuya hayır, bitki",
      },
      caravan: {
        en: "Caravan, trailer, tow, camping, campsite, mobile home, holiday, nomadic, wilderness, outdoors",
        tr: "Karavan, kamp, tatil, gezi, doğa, çekme",
      },
      clover: {
        en: "Clover, leaf, luck, plant",
        tr: "Yonca, şans, dört yapraklı yonca, bitki, uğur",
      },
      "flame-kindling": {
        en: "Flame kindling, campfire, camping, wilderness, outdoors, lit, warmth, wood, twigs, sticks",
        tr: "Kamp ateşi, odun, doğa, kamp, ateş yakma",
      },
      "hiking-stick": {
        en: "Hiking stick, hiking, walking, stick, trekking, trail, pole, backpacking, outdoors, mountains",
        tr: "Yürüyüş batonu, doğa yürüyüşü, dağ, trekking, kamp",
      },
      "house-crack-ground": {
        en: "House crack ground, earthquake, quake, seismic, tremor, disaster, hazard, damage, fracture, insurance",
        tr: "Deprem, sarsıntı, afet, hasar, sigorta, çatlak",
      },
      "mound-shovel": {
        en: "Mound shovel, sand, pile, grain, desert, nature, dirt pile, sand pile, dirt, soil, earth, gravel, heap, stockpile, aggregate, excavation, earthworks, mine, mining, quarry, sand mine, frac sand, construction, construction site, landscaping, beach",
        tr: "Kürekli yığın, kum, toprak, inşaat, kazı, hafriyat",
      },
      mountain: {
        en: "Mountain, climb, hike, rock, peak, summit, terrain, elevation, altitude, landscape, outdoors, wilderness, hiking, trekking, mountaineering, alpine, ridge, cliff",
        tr: "Dağ, doğa, zirve, tırmanış, yürüyüş, manzara",
      },
      "mountain-snow": {
        en: "Mountain snow, winter, ice, glacier, ski, skiing, snowboarding, resort, cold",
        tr: "Karlı dağ, kış, kayak, zirve, tatil, soğuk",
      },
      park: {
        en: "Park, nature, green, trees, landscape, rest, walk, leisure, environment, tree, bench, outdoors, recreation",
        tr: "Park, ağaç, bank, doğa, yürüyüş, piknik",
      },
      "plant-pot": {
        en: "Plant pot, plant, leaf, nature, pot, houseplant, gardening, planter, decor, indoor",
        tr: "Saksı bitkisi, saksı, ev bitkisi, bahçe, çiçek, yaprak",
      },
      rose: {
        en: "Rose, roses, thorns, petals, plant, stem, leaves, spring, bloom, blossom, gardening, botanical, flora, florist, bouquet, bunch, gift, date, romance, romantic, valentines day, special occasion",
        tr: "Gül, çiçek, aşk, sevgililer günü, bahçe, buket",
      },
      shovel: {
        en: "Shovel, dig, spade, treasure",
        tr: "Kürek, kazı, bahçe, toprak, inşaat, kar küreme",
      },
      shrub: {
        en: "Shrub, forest, undergrowth, park, nature",
        tr: "Çalı, bitki, bahçe, doğa, peyzaj",
      },
      stone: {
        en: "Stone, mineral, geology, nature, solid, pebble, crystal, ore, hard, coal, rock, boulder",
        tr: "Taş, kaya, mineral, çakıl, doğa, mermer",
      },
      tent: {
        en: "Tent, tipi, teepee, wigwam, lodge, camping, campsite, holiday, retreat, nomadic, native american, indian, wilderness, outdoors",
        tr: "Çadır, kamp, tatil, doğa, festival",
      },
      "tent-tree": { en: "Tent tree", tr: "Ağaç altında çadır, kamp, doğa, tatil, orman" },
      volcano: {
        en: "Volcano, eruption, lava, magma, ash, crater, mountain, geology, disaster, hazard, nature",
        tr: "Yanardağ, volkan, lav, patlama, afet, dağ",
      },
    },
  },
  {
    id: "sustainability",
    name: { en: "Sustainability", tr: "Sürdürülebilirlik" },
    icons: {
      dam: {
        en: "Dam, electricity, energy, water",
        tr: "Baraj, su, elektrik, enerji, hidroelektrik",
      },
      flower: {
        en: "Flower, sustainability, nature, plant, spring",
        tr: "Çiçek, bahar, doğa, bitki, bahçe, çiçekçi",
      },
      "flower-2": { en: "Flower 2", tr: "Saplı çiçek, lale, papatya, bahar, bitki, bahçe" },
      "house-plug": {
        en: "House plug, autarky, energy",
        tr: "Fişli ev, elektrik, enerji, akıllı ev, güneş enerjisi",
      },
      leaf: {
        en: "Leaf, sustainability, nature, energy, plant, autumn",
        tr: "Yaprak, doğa, bitki, çevre, sonbahar, organik",
      },
      "leafy-green": {
        en: "Leafy green, salad, lettuce, vegetable, chard, cabbage, bok choy",
        tr: "Yeşil yapraklı sebze, marul, salata, ıspanak, sağlıklı",
      },
      recycle: {
        en: "Recycle, sustainability, salvage, arrows",
        tr: "Geri dönüşüm, çevre, atık, doğa, sürdürülebilirlik",
      },
      "solar-panel": {
        en: "Solar panel, solar, panel, sun, energy, electricity, light",
        tr: "Güneş paneli, güneş enerjisi, elektrik, çatı, yenilenebilir enerji",
      },
      sprout: {
        en: "Sprout, eco, green, growth, leaf, nature, plant, seed, spring, sustainability",
        tr: "Filiz, fidan, büyüme, doğa, tohum, bahçe, tarım",
      },
      sun: {
        en: "Sun, brightness, weather, light, summer",
        tr: "Güneş, hava durumu, yaz, aydınlık mod, sıcak",
      },
      tractor: {
        en: "Tractor, farming, farmer, ranch, harvest, equipment, vehicle",
        tr: "Traktör, tarım, çiftçi, tarla, hasat, köy",
      },
      "trash-leaf": {
        en: "Trash leaf, compost, organic, biodegradable, eco, green, environment, sustainability, composting, food waste, garden waste, yard waste",
        tr: "Organik çöp kutusu, kompost, geri dönüşüm, bahçe atığı, yemek artığı",
      },
      "tree-deciduous": {
        en: "Tree deciduous, tree, forest, park, nature",
        tr: "Yapraklı ağaç, doğa, orman, park, bahçe",
      },
      "tree-palm": {
        en: "Tree palm, vacation, leisure, island",
        tr: "Palmiye, tatil, sahil, ada, yaz",
      },
      "tree-pine": {
        en: "Tree pine, tree, pine, forest, park, nature",
        tr: "Çam ağacı, orman, doğa, yılbaşı, kış",
      },
      trees: {
        en: "Trees, tree, forest, park, nature",
        tr: "Ağaçlar, orman, park, doğa, yeşil alan",
      },
      "utility-pole": {
        en: "Utility pole, electricity, energy, transmission line, telegraph pole, power lines, phone",
        tr: "Elektrik direği, enerji hattı, telefon direği, kablo",
      },
      vegan: {
        en: "Vegan, vegetarian, fruitarian, herbivorous, animal rights, diet",
        tr: "Vegan, vejetaryen, bitkisel, diyet, etsiz",
      },
      "waves-arrow-down": {
        en: "Waves arrow down, water, sea, level, sound, hertz, wavelength, vibrate, low, tide, ocean, rising, down, falling",
        tr: "Alçalan dalgalar, su seviyesi, gelgit, deniz, azalma",
      },
      "waves-arrow-up": {
        en: "Waves arrow up, water, sea, level, sound, hertz, wavelength, vibrate, high, tide, ocean, rising",
        tr: "Yükselen dalgalar, su seviyesi, gelgit, deniz, sel",
      },
      "waves-horizontal": {
        en: "Waves horizontal, water, sea, sound, hertz, wavelength, vibrate, ocean, swimming, frequency",
        tr: "Dalgalar, deniz, su, yüzme, okyanus",
      },
      wind: { en: "Wind, weather, air, blow", tr: "Rüzgar, hava durumu, esinti, fırtına, hava" },
      "wind-arrow-down": {
        en: "Wind arrow down, pressure",
        tr: "Aşağı oklu rüzgar, basınç, azalan rüzgar, hava akımı",
      },
      "wind-arrow-up": {
        en: "Wind arrow up, pressure, gust, windy, sort, increase",
        tr: "Yukarı oklu rüzgar, basınç, artan rüzgar, hava akımı",
      },
    },
  },
  {
    id: "weather",
    name: { en: "Weather", tr: "Hava durumu" },
    icons: {
      cloud: {
        en: "Cloud, weather",
        tr: "Bulut, hava durumu, gökyüzü, bulut depolama, kapalı hava",
      },
      "cloud-drizzle": {
        en: "Cloud drizzle, shower",
        tr: "Çiseleyen bulut, çisenti, hafif yağmur, hava durumu",
      },
      "cloud-exclamation-point": {
        en: "Cloud exclamation point, sync, network",
        tr: "Ünlemli bulut, bağlantı sorunu, eşitleme hatası, uyarı",
      },
      "cloud-fog": { en: "Cloud fog, mist", tr: "Sisli bulut, sis, pus, hava durumu, görüş" },
      "cloud-hail": {
        en: "Cloud hail, rainfall",
        tr: "Dolu yağan bulut, dolu, yağış, hava durumu, fırtına",
      },
      "cloud-lightning": {
        en: "Cloud lightning, bolt, thunder, thunderstorm, thunderbolt",
        tr: "Şimşekli bulut, fırtına, yıldırım, gök gürültüsü, hava durumu",
      },
      "cloud-moon": {
        en: "Cloud moon, night",
        tr: "Aylı bulut, gece, parçalı bulutlu, hava durumu",
      },
      "cloud-moon-rain": {
        en: "Cloud moon rain, partly, rainfall",
        tr: "Gece yağmuru, ay, sağanak, hava durumu, yağış",
      },
      "cloud-off": {
        en: "Cloud off, disconnect",
        tr: "Üstü çizili bulut, çevrimdışı, bağlantı yok, eşitlenmedi",
      },
      "cloud-rain": {
        en: "Cloud rain, rainfall",
        tr: "Yağmurlu bulut, yağış, sağanak, hava durumu, şemsiye",
      },
      "cloud-rain-wind": {
        en: "Cloud rain wind",
        tr: "Rüzgarlı yağmur, fırtına, sağanak, hava durumu, yağış",
      },
      "cloud-snow": { en: "Cloud snow, blizzard", tr: "Karlı bulut, kar, tipi, kış, hava durumu" },
      "cloud-sun": {
        en: "Cloud sun, partly",
        tr: "Güneşli bulut, parçalı bulutlu, hava durumu, gündüz",
      },
      "cloud-sun-rain": {
        en: "Cloud sun rain, rainfall",
        tr: "Güneşli yağmur, hava durumu, bahar yağmuru, sağanak",
      },
      cloudy: { en: "Cloudy, weather, clouds", tr: "Bulutlu, hava durumu, kapalı hava, gökyüzü" },
      droplet: {
        en: "Droplet, water, weather, liquid, fluid, wet, moisture, damp, bead, globule",
        tr: "Damla, su, sıvı, yağmur, nem, kan",
      },
      "droplet-off": {
        en: "Droplet off",
        tr: "Üstü çizili damla, su kesintisi, susuz, kuru, su geçirmez",
      },
      droplets: {
        en: "Droplets, water, weather, liquid, fluid, wet, moisture, damp, bead, globule",
        tr: "Damlalar, su, nem, yağmur, terleme, sıvı",
      },
      flame: {
        en: "Flame, heat, burn, light, glow, ignite, passion, ember, fire, lit, burning, spark, embers, smoke, firefighter, fireman, department, brigade, station, emergency",
        tr: "Alev, ateş, yangın, sıcak, popüler, gündem",
      },
      haze: { en: "Haze, mist, fog", tr: "Pus, sis, hava durumu, ufuk, puslu" },
      parasol: {
        en: "Parasol, umbrella, sunshade, beach, shade, sun, protection, cover, canopy, garden, outdoors, resort, travel, vacation, holiday, summer, apparel, accessory, sunbathing, relax, tropical",
        tr: "Güneş şemsiyesi, plaj, deniz, yaz, gölge, tatil",
      },
      rainbow: {
        en: "Rainbow, colors, colours, spectrum, light, prism, arc, clear, sunshine",
        tr: "Gökkuşağı, renkler, hava durumu, umut, yağmur sonrası",
      },
      snowflake: {
        en: "Snowflake, cold, weather, freeze, snow, winter",
        tr: "Kar tanesi, kış, soğuk, dondurucu, kar, klima",
      },
      "sun-snow": {
        en: "Sun snow, weather, air conditioning, temperature, hot, cold, seasons",
        tr: "Güneş ve kar, mevsimler, sıcak soğuk, klima, sıcaklık",
      },
      sunrise: {
        en: "Sunrise, weather, time, morning, day",
        tr: "Gün doğumu, sabah, güneş, erken, şafak",
      },
      sunset: {
        en: "Sunset, weather, time, evening, night",
        tr: "Gün batımı, akşam, güneş, manzara, iftar",
      },
      thermometer: {
        en: "Thermometer, temperature, celsius, fahrenheit, weather",
        tr: "Termometre, sıcaklık, ateş, derece, hava durumu",
      },
      "thermometer-snowflake": {
        en: "Thermometer snowflake, cold, freeze, freezing",
        tr: "Soğuk termometre, don, kış, düşük sıcaklık, dondurucu",
      },
      "thermometer-sun": {
        en: "Thermometer sun, warm, hot",
        tr: "Sıcak termometre, yaz, yüksek sıcaklık, bunaltıcı hava",
      },
      tornado: {
        en: "Tornado, weather, wind, storm, hurricane",
        tr: "Hortum, kasırga, fırtına, rüzgar, afet",
      },
      umbrella: {
        en: "Umbrella, rain, weather, insurance, coverage",
        tr: "Şemsiye, yağmur, sigorta, hava durumu, koruma",
      },
      "umbrella-off": {
        en: "Umbrella off, uncovered, uninsured, antivirus, unprotected, risky",
        tr: "Üstü çizili şemsiye, sigortasız, korumasız, yağmursuz",
      },
      "waves-vertical": {
        en: "Waves vertical, steam, warmth, temperature, burn, hot, boiling, heat, smoke, vapor, smell, aroma, sauna",
        tr: "Buhar, sıcak, ısı, duman, koku, kaynama",
      },
      zap: {
        en: "Zap, flash, camera, lightning, electricity, energy, power, quick, thunder, thunderbolt",
        tr: "Şimşek, elektrik, hızlı, enerji, yıldırım, flaş",
      },
    },
  },
  {
    id: "science",
    name: { en: "Science", tr: "Bilim" },
    icons: {
      atom: {
        en: "Atom, atomic, nuclear, physics, particle, element, molecule, electricity, energy, chemistry",
        tr: "Atom, fizik, bilim, nükleer, kimya, molekül, enerji",
      },
      beaker: {
        en: "Beaker, cup, lab, chemistry, experiment, test",
        tr: "Beher, laboratuvar, deney, kimya, test, bilim",
      },
      biohazard: {
        en: "Biohazard, fallout, waste, biology, chemistry, chemical, element",
        tr: "Biyolojik tehlike, zehirli, atık, uyarı, virüs, kimyasal",
      },
      "braces-sigma": {
        en: "Braces sigma, latex, math, formula, sum, expression, structure, curly braces, parse tree, syntax tree, summation notation, equation editor",
        tr: "Parantezli sigma, formül, matematik, toplam, denklem",
      },
      "circle-bounce": {
        en: "Circle bounce, ball, trajectory, rebound, motion, physics, animation, easing, analytics, collision, impact, curve, arc, kinematics",
        tr: "Seken top, zıplama, hareket, fizik, animasyon",
      },
      "circuit-board": {
        en: "Circuit board, computing, electricity, electronics",
        tr: "Devre kartı, elektronik, anakart, donanım, teknoloji",
      },
      dna: {
        en: "Dna, gene, gmo, helix, heredity, chromosome, nucleic acid",
        tr: "DNA, genetik, gen, kalıtım, biyoloji, soy ağacı",
      },
      "dna-off": {
        en: "Dna off, gmo free",
        tr: "Üstü çizili DNA, gdosuz, genetiği değiştirilmemiş, gen",
      },
      "equal-approximately-not": {
        en: "Equal approximately not, not, approximately, unequal, ≇, tolerance, threshold, mismatch, comparison, assertion, variance",
        tr: "Yaklaşık eşit değil, farklı, uyuşmuyor, matematik",
      },
      "flask-conical": {
        en: "Flask conical, beaker, erlenmeyer, lab, chemistry, experiment, test",
        tr: "Erlen, deney, laboratuvar, kimya, test, bilim",
      },
      "flask-conical-off": {
        en: "Flask conical off, non toxic",
        tr: "Üstü çizili erlen, kimyasal yok, deney yok, zararsız",
      },
      "flask-round": {
        en: "Flask round, beaker, lab, chemistry, experiment, test",
        tr: "Yuvarlak deney şişesi, balon joje, laboratuvar, kimya, iksir",
      },
      galaxy: {
        en: "Galaxy, astronomy, space, stars, cosmos, universe, spiral, milky way, nebula, cosmology, interstellar, celestial, constellation, stargazing, spaceflight",
        tr: "Galaksi, uzay, samanyolu, yıldızlar, evren, gökada",
      },
      germ: {
        en: "Germ, virus, microbe, bacterium, bacteria, organism, cilia, pathogen, infection, disease, contagion, contamination, microbiology, health, medicine, biology, science, microorganism, pandemic, epidemic, outbreak, amoeba, flu, security, single cell, unicellular, vaccine, immunity, quarantine",
        tr: "Mikrop, virüs, bakteri, hastalık, enfeksiyon",
      },
      "germ-off": { en: "Germ off", tr: "Mikropsuz, hijyen, steril, dezenfekte, virüs yok" },
      lambda: {
        en: "Lambda, greek, symbol, math, function, programming, serverless, anonymous, functional, cloud, wavelength, calculus, linear algebra",
        tr: "Lambda, yunan harfi, matematik, fonksiyon, yazılım",
      },
      lens: {
        en: "Lens, optics, reflection, camera, photography, focus, effect, shader, post-process, visual, contact lens, glass, magnify, translucent, transparent, orb, bubble, zoom",
        tr: "Mercek, optik, objektif, kamera, lens",
      },
      "lens-concave": {
        en: "Lens concave, concave, lens, optics, light, magnification, curved, focus, refraction, science, physics, eyeglass, telescope, microscope",
        tr: "İçbükey mercek, optik, fizik, gözlük, ışık",
      },
      "lens-convex": {
        en: "Lens convex, convex, lens, optics, magnification, focus, light, refraction, physics, eyeglass, telescope, microscope, curved, science",
        tr: "Dışbükey mercek, optik, fizik, büyüteç, ışık",
      },
      magnet: {
        en: "Magnet, horseshoe, lock, science, snap",
        tr: "Mıknatıs, çekim, manyetik, fizik, müşteri çekme",
      },
      microscope: {
        en: "Microscope, medical, education, science, imaging, research",
        tr: "Mikroskop, laboratuvar, araştırma, bilim, tıp, tahlil",
      },
      "mirror-rectangular": {
        en: "Mirror rectangular, reflection, optics, glass, surface, image, physics, science, bathroom, decor, cosmetic, shiny, periscope, vanity",
        tr: "Dikdörtgen ayna, yansıma, banyo, dekorasyon, makyaj",
      },
      "mirror-round": {
        en: "Mirror round, reflection, optics, glass, surface, image, physics, science, bathroom, vanity, makeup, decor, cosmetic, shiny, periscope",
        tr: "Yuvarlak ayna, yansıma, makyaj, banyo, güzellik",
      },
      omega: {
        en: "Omega, greek, symbol, mathematics, education, physics, engineering, ohms, electrical resistance, angular frequency, dynamical systems, astronomy, constellations, philosophy",
        tr: "Omega, yunan harfi, direnç, ohm, fizik, matematik",
      },
      orbit: {
        en: "Orbit, planet, space, physics, satellites, moons",
        tr: "Yörünge, uzay, gezegen, uydu, güneş sistemi",
      },
      phi: {
        en: "Phi, math, golden-ratio, symbol, greek, letter, constant, flux, magnetic-flux",
        tr: "Fi, yunan harfi, altın oran, matematik",
      },
      pipette: {
        en: "Pipette, eye dropper, color picker, lab, chemistry",
        tr: "Damlalık, renk seçici, laboratuvar, kimya",
      },
      radiation: {
        en: "Radiation, radioactive, nuclear, fallout, waste, atomic, physics, particle, element, molecule",
        tr: "Radyasyon, nükleer, radyoaktif, tehlike, röntgen",
      },
      "robot-arm": {
        en: "Robot arm, mechanical, automation, factory, manufacture, technology, cyborg, industrial, hardware, machinery",
        tr: "Robot kol, fabrika, otomasyon, üretim, sanayi",
      },
      satellite: {
        en: "Satellite, space station, orbit, transmitter",
        tr: "Uydu, uzay, yörünge, iletişim, sinyal",
      },
      scale: {
        en: "Scale, balance, legal, license, right, rule, law, justice, weight, measure, compare, judge, fair, ethics, decision",
        tr: "Terazi, hukuk, sözleşme, adalet, tartı, denge",
      },
      sigma: {
        en: "Sigma, sum, calculate, formula, math, enumeration, enumerate",
        tr: "Sigma, toplam, matematik, formül, yunan harfi",
      },
      "square-activity": {
        en: "Square activity, pulse, action, motion, movement, exercise, fitness, healthcare, heart rate monitor, vital signs, vitals, emergency room, er, intensive care, hospital, defibrillator, earthquake, seismic, magnitude, richter scale, aftershock, tremor, shockwave, audio, waveform, synthesizer, synthesiser, music",
        tr: "Karede nabız, hareketlilik, sağlık, kalp atışı, ekg",
      },
      stethoscope: {
        en: "Stethoscope, phonendoscope, medical, heart, lungs, sound, patient",
        tr: "Stetoskop, doktor, muayene, sağlık, hastane, randevu",
      },
      syringe: {
        en: "Syringe, medicine, medical, needle, pump, plunger, nozzle, blood",
        tr: "Şırınga, aşı, iğne, sağlık, kan tahlili, hastane",
      },
      telescope: {
        en: "Telescope, astronomy, space, discovery, exploration, explore, vision, perspective, focus, stargazing, observe, view",
        tr: "Teleskop, uzay, yıldızlar, keşif, astronomi, vizyon",
      },
      "test-tube": {
        en: "Test tube, tube, vial, phial, flask, ampoule, ampule, lab, chemistry, experiment, test",
        tr: "Deney tüpü, laboratuvar, tahlil, kimya, test",
      },
      "test-tube-diagonal": {
        en: "Test tube diagonal",
        tr: "Eğik deney tüpü, laboratuvar, tahlil, kimya, test",
      },
      "test-tubes": {
        en: "Test tubes, tubes, vials, phials, flasks, ampoules, ampules, lab, chemistry, experiment, test",
        tr: "Deney tüpleri, laboratuvar, tahlil, kimya, testler",
      },
      virus: {
        en: "Virus, pathogen, infection, disease, illness, contagion, outbreak, pandemic, epidemic, covid, coronavirus, germ, microbe, microorganism, biology, medical, healthcare, malware, cybersecurity, threat",
        tr: "Virüs, hastalık, salgın, enfeksiyon, korona, grip",
      },
      "virus-off": {
        en: "Virus off, antivirus, removed, clean, safe, prevention, quarantine",
        tr: "Virüs yok, antivirüs, temiz, aşılı, korunma",
      },
    },
  },
  {
    id: "tools",
    name: { en: "Tools", tr: "Aletler" },
    icons: {
      anvil: {
        en: "Anvil, metal, iron, alloy, materials, heavy, weight, blacksmith, forge, acme",
        tr: "Örs, demirci, metal, demir, ağır, dövme",
      },
      axe: {
        en: "Axe, hatchet, weapon, chop, sharp, equipment, fireman, firefighter, brigade, lumberjack, woodcutter, logger, forestry",
        tr: "Balta, odun, kesmek, itfaiye, oduncu, alet",
      },
      bolt: {
        en: "Bolt, nut, screw, settings, preferences, configuration, controls, edit, diy, fixed, build, construction, parts",
        tr: "Cıvata, somun, vida, ayarlar, tamir, hırdavat, montaj",
      },
      broom: {
        en: "Broom, broomstick, brush, sweep, sweeping, floor, cleaning, housekeeping, chores, tidy, spotless, dust, debris, bristles, handle, janitor, maintenance, witch, halloween",
        tr: "Süpürge, temizlik, süpürme, ev işi, düzen",
      },
      "broom-sparkles": {
        en: "Broom sparkles, pristine",
        tr: "Parıltılı süpürge, tertemiz, temizlik, pırıl pırıl, düzen",
      },
      brush: {
        en: "Brush, clean, sweep, refactor, remove, draw, paint, color, artist",
        tr: "Fırça, boya, resim, sanat, çizim, renk",
      },
      "brush-cleaning": {
        en: "Brush cleaning, cleaning, utensil, housekeeping, tool, sweeping, scrubbing, hygiene, maintenance, household, cleaner, chores, equipment, sanitation, bristles, handle, home care, sanitize, purify, wash, disinfect, sterilize, scrub, polish, decontaminate, wipe, spotless, remove, empty, erase, purge, eliminate",
        tr: "Temizlik fırçası, hijyen, ovma, ev işi, temizlik malzemesi",
      },
      diameter: {
        en: "Diameter, shape, circle, geometry, trigonometry, width, height, size, calculate, measure",
        tr: "Çap, daire, geometri, ölçü, matematik",
      },
      "drafting-compass": {
        en: "Drafting compass, geometry, trigonometry, radius, diameter, circumference, calculate, measure, arc, curve, draw, sketch",
        tr: "Pergel, geometri, çizim, mimar, ölçü, okul",
      },
      drill: {
        en: "Drill, power, bit, head, hole, diy, toolbox, build, construction",
        tr: "Matkap, tamir, delik, alet, tadilat, usta",
      },
      "fire-extinguisher": {
        en: "Fire extinguisher, flames, smoke, foam, water, spray, hose, firefighter, fireman, department, brigade, station, emergency, suppress, compressed, tank, cylinder, safety, equipment, amenities",
        tr: "Yangın tüpü, yangın söndürücü, itfaiye, acil durum, iş güvenliği",
      },
      gavel: {
        en: "Gavel, justice, law, court, judgment, legal, hands, penalty, decision, authority, hammer, mallet",
        tr: "Hakim tokmağı, mahkeme, hukuk, dava, karar, avukat, adalet",
      },
      "grid-lines": {
        en: "Grid lines, cells, borders, dividers, separators, spreadsheet, borderless, frameless, guides, number, pound, tic-tac-toe, noughts and crosses",
        tr: "Izgara çizgileri, kılavuz, tablo, kenarlık, hücre",
      },
      hammer: {
        en: "Hammer, mallet, nails, diy, toolbox, build, construction",
        tr: "Çekiç, tamir, alet, inşaat, çivi, tadilat",
      },
      "hammer-ball-peen": {
        en: "Hammer ball peen, hammer, mallet, bumping, bodywork, auto, repair, machinist, metalwork",
        tr: "Yuvarlak başlı çekiç, tamir, metal işi, kaporta, alet",
      },
      "hard-hat": {
        en: "Hard hat, helmet, construction, safety",
        tr: "Baret, inşaat, iş güvenliği, kask, şantiye, usta",
      },
      hole: {
        en: "Hole, opening, cavity, pit, void, tunnel, portal, bore, aperture, cutout, pothole, drilling, 3d, cad, terrain, hazard",
        tr: "Delik, çukur, boşluk, oyuk, tünel",
      },
      "inspection-panel": {
        en: "Inspection panel, access, cover, tile, metal, materials, screws",
        tr: "Bakım kapağı, servis kapağı, vida, tesisat, pano",
      },
      laser: {
        en: "Laser, annotation, beam, draw, guide, highlight, pointer, presentation, screen, spotlight, pointer device, projection",
        tr: "Lazer, işaretçi, ışın, sunum, epilasyon",
      },
      mop: {
        en: "Mop, cleaning, sweeping, scrubbing, housekeeping, hygiene, sanitation, chores, swab, tidy, floor, janitor, maintenance, wash, wipe, spotless, pristine, disinfect",
        tr: "Paspas, temizlik, yer silme, vileda, ev işi",
      },
      "mop-sparkles": {
        en: "Mop sparkles",
        tr: "Parıltılı paspas, tertemiz, yer silme, temizlik, pırıl pırıl",
      },
      "paint-bucket": {
        en: "Paint bucket, fill, paint, bucket, color, colour",
        tr: "Boya kovası, renk doldur, badana, tadilat",
      },
      "paint-gun": {
        en: "Paint gun, spray, airbrush, aerosol, painter, tool, diy, automotive, finishing, coating, color, colour, painting, sprayer, spraying, varnish, lacquer, enamel, pneumatic",
        tr: "Boya tabancası, sprey boya, oto boya, airbrush, usta",
      },
      "paint-roller": {
        en: "Paint roller, brush, color, colour, decoration, diy",
        tr: "Boya rulosu, badana, duvar boyama, tadilat, dekorasyon",
      },
      paintbrush: {
        en: "Paintbrush, brush, design, color, colour, decoration, diy",
        tr: "Boya fırçası, resim, renk, sanat, tasarım",
      },
      "paintbrush-vertical": {
        en: "Paintbrush vertical",
        tr: "Dik boya fırçası, badana, boyama, tadilat, renk",
      },
      pen: {
        en: "Pen, biro, ink, marker, felt tip, stationery, artist",
        tr: "Kalem, yaz, düzenle, imza, tükenmez, kırtasiye",
      },
      "pen-line": { en: "Pen line", tr: "Çizgi çizen kalem, yaz, imza, düzenle, not al" },
      "pen-off": {
        en: "Pen off, non-editable, locked, read-only, unmodifiable, frozen",
        tr: "Üstü çizili kalem, düzenlenemez, salt okunur, yazılamaz",
      },
      "pencil-line": {
        en: "Pencil line, biro, ink, marker, felt tip",
        tr: "Çizgi çizen kurşun kalem, yaz, düzenle, not al",
      },
      pickaxe: {
        en: "Pickaxe, mining, mine, land worker, extraction, labor, construction, progress, advancement, crafting, building, creation",
        tr: "Kazma, maden, kazı, madenci, inşaat",
      },
      "pocket-knife": {
        en: "Pocket knife, swiss army knife, penknife, multi-tool, multitask, blade, cutter, gadget, corkscrew",
        tr: "Çakı, bıçak, kamp, isviçre çakısı, alet",
      },
      "printer-3d": {
        en: "Printer 3d, model, hardware, technology, device, factory, manufacturing, art, extruder, stl, obj, step, additive, fabrication, rapid prototype, layer, filament, nozzle, maker, machine",
        tr: "3D yazıcı, üç boyutlu baskı, model, üretim, teknoloji",
      },
      radius: {
        en: "Radius, shape, circle, geometry, trigonometry, radii, calculate, measure, size",
        tr: "Yarıçap, daire, geometri, ölçü, matematik",
      },
      "rectangle-horizontal-plus": {
        en: "Rectangle horizontal plus, positive, button",
        tr: "Yatay dikdörtgende artı, ekle, düğme, yeni kart",
      },
      scissors: {
        en: "Scissors, cut, snip, chop, stationery, crafts",
        tr: "Makas, kes, kırtasiye, kuaför, el işi, terzi",
      },
      "scissors-line-dashed": {
        en: "Scissors line dashed, cut here, along, instructions, diagram",
        tr: "Kesik çizgide makas, buradan kes, kupon, talimat",
      },
      screw: {
        en: "Screw, fastener, hardware, bolt, screwdriver, repair, assembly, diy, flathead",
        tr: "Vida, tamir, montaj, hırdavat, mobilya kurulumu",
      },
      screwdriver: {
        en: "Screwdriver, tool, hardware, repair, screw, flathead, phillips, diy, fix, maintenance, construction, fastener, fastening, assembly, workshop, mechanic, furniture",
        tr: "Tornavida, tamir, montaj, alet, servis, usta",
      },
      spool: {
        en: "Spool, bobbin, spindle, yarn, thread, string, sewing, needlework",
        tr: "İplik makarası, dikiş, terzi, iğne iplik, kumaş",
      },
      "spray-can": {
        en: "Spray can, paint, color, graffiti, decoration, aerosol, deodorant, shaving foam, air freshener",
        tr: "Sprey kutusu, boya, grafiti, deodorant, oda kokusu",
      },
      "square-bottom-dashed-scissors": {
        en: "Square bottom dashed scissors, cut, snippet, chop, stationery, crafts",
        tr: "Altı kesik karede makas, kes, kupon, parça al",
      },
      "square-scissors": {
        en: "Square scissors, cut, snippet, chop, stationery, crafts, toolbar, button",
        tr: "Karede makas, kes, kırp, parça al",
      },
      stamp: {
        en: "Stamp, mark, print, clone, loyalty, library",
        tr: "Damga, mühür, kaşe, onay, noter, resmi",
      },
      "tool-case": {
        en: "Tool case, tools, maintenance, repair",
        tr: "Alet çantası, tamir, bakım, usta, servis",
      },
      toolbox: {
        en: "Toolbox, toolkit, tools, trunk, chest, box, storage, utility, utilities, container, kit, set, repair, fix, service, maintenance, mechanic, workshop, construction, hardware, equipment, gear, handyman, engineering, craft, diy",
        tr: "Alet kutusu, takım çantası, tamir, bakım, usta",
      },
      trowel: {
        en: "Trowel, masonry, mortar, bricklaying, builder, construction, tool, hand tool, bricklayer, brick, cement, plaster, plastering, pointing, concrete",
        tr: "Mala, duvarcı, inşaat, sıva, usta, çimento",
      },
      wrench: {
        en: "Wrench, account, settings, spanner, diy, toolbox, build, construction",
        tr: "İngiliz anahtarı, tamir, ayarlar, bakım, tesisat, usta",
      },
      "wrench-off": {
        en: "Wrench off, service, maintenance",
        tr: "Üstü çizili İngiliz anahtarı, bakım yok, tamir edilemez, servis dışı",
      },
    },
  },
  {
    id: "security",
    name: { en: "Security", tr: "Güvenlik" },
    icons: {
      "book-key": {
        en: "Book key, code, coding, version control, git, repository, hidden, revealed",
        tr: "Anahtarlı kitap, gizli, erişim, şifre, özel",
      },
      "book-lock": {
        en: "Book lock, code, coding, version control, git, repository, secret, hidden",
        tr: "Kilitli kitap, gizli, özel, günlük, korumalı",
      },
      "brick-wall-fire": {
        en: "Brick wall fire, firewall, security, campfire, camping, wilderness, outdoors, lit, warmth, wood, twigs, sticks",
        tr: "Ateşli tuğla duvar, güvenlik duvarı, firewall, koruma, şömine",
      },
      "brick-wall-shield": {
        en: "Brick wall shield, firewall, armored, armoured, block, threat, antivirus, vigilance, vigilant, detection, scan, find, strength, strong, tough, invincible, invincibility, invulnerable, undamaged, audit, admin, verification, crest, bravery, knight, foot soldier, infantry, trooper, pawn, battle, war, military, army, cadet, scout",
        tr: "Kalkanlı tuğla duvar, güvenlik duvarı, firewall, antivirüs, koruma",
      },
      cctv: {
        en: "Cctv, camera, surveillance, recording, film, videotape, crime, watching",
        tr: "Güvenlik kamerası, gözetleme, kayıt, izleme, alarm",
      },
      "cctv-off": {
        en: "Cctv off",
        tr: "Güvenlik kamerası kapalı, kayıt yok, izleme kapalı, gözetleme",
      },
      certificate: {
        en: "Certificate, award, ribbon, medal, achievement, pinned, badge, recognition, laurel, commendation, diploma, official, proof, fact, verified, license, warrant, authorization, legal, ownership, credential, ssl, tls, security, trust, cybersecurity, authority, graduation, study",
        tr: "Sertifika, diploma, belge, ödül, başarı, mezuniyet",
      },
      "door-closed": {
        en: "Door closed, entrance, entry, exit, ingress, egress, gate, gateway, emergency exit",
        tr: "Kapalı kapı, giriş, çıkış, oda, ev",
      },
      "door-closed-cog": {
        en: "Door closed cog, room, access, automation",
        tr: "Kapı ayarları, akıllı ev, erişim, oda, otomasyon",
      },
      "door-closed-locked": {
        en: "Door closed locked",
        tr: "Kilitli kapı, güvenlik, giriş yok, anahtar, oda",
      },
      "door-open": {
        en: "Door open, entrance, entry, exit, ingress, egress, gate, gateway, emergency exit, quit",
        tr: "Açık kapı, giriş, çıkış, ayrılma, hoş geldin",
      },
      "earth-lock": {
        en: "Earth lock, vpn, network, encryption, connection",
        tr: "Kilitli yerküre, vpn, güvenli internet, şifreli bağlantı, gizlilik",
      },
      "file-key": { en: "File key", tr: "Anahtarlı dosya, şifreli, erişim, güvenlik, gizli belge" },
      "file-lock": { en: "File lock", tr: "Kilitli dosya, gizli belge, korumalı, şifreli, özel" },
      "fingerprint-pattern": {
        en: "Fingerprint pattern, 2fa, authentication, biometric, identity, security",
        tr: "Parmak izi, kimlik, güvenlik, giriş, doğrulama",
      },
      "folder-key": { en: "Folder key", tr: "Anahtarlı klasör, erişim, şifre, güvenlik, gizli" },
      "folder-lock": { en: "Folder lock", tr: "Kilitli klasör, gizli, özel, korumalı, şifreli" },
      "globe-ban": {
        en: "Globe ban, web, banned, geo blocking, offline, parental controls, content filter, region lock, public access, access control, domain blocking, region restriction",
        tr: "Yasaklı küre, site engeli, erişim yasağı, filtre, internet yok",
      },
      "globe-lock": {
        en: "Globe lock, vpn, encryption",
        tr: "Kilitli küre, vpn, güvenli internet, gizlilik, şifreleme",
      },
      "hat-glasses": {
        en: "Hat glasses, incognito, disguise, costume, masked, anonymous, anonymity, privacy, private browsing, stealth, hidden, undercover, cloak, invisible, ghost, spy, agent, detective, identity, cap, fedora, spectacles, shades, sunglasses, eyewear",
        tr: "Şapka ve gözlük, gizli, anonim, dedektif, gizli sekme, kılık değiştirme",
      },
      "id-card": {
        en: "Id card, card, badge, identity, authentication, secure",
        tr: "Kimlik kartı, nüfus cüzdanı, ehliyet, personel kartı, üyelik",
      },
      "id-card-lanyard": {
        en: "Id card lanyard, id-card, id-card-lanyard, employee, gate-pass, job, career, employment, hiring, experience",
        tr: "Askılı kimlik kartı, yaka kartı, personel, giriş kartı, etkinlik",
      },
      key: { en: "Key, login, fob", tr: "Anahtar, şifre, kilit, giriş, erişim, ev anahtarı" },
      "key-round": { en: "Key round", tr: "Yuvarlak anahtar, şifre, parola, kilit, erişim" },
      "key-square": {
        en: "Key square, car key",
        tr: "Kare anahtar, araba anahtarı, kilit, erişim, kiralama",
      },
      lock: { en: "Lock, admin", tr: "Kilit, güvenlik, gizli, özel, şifre, asma kilit" },
      "lock-keyhole": {
        en: "Lock keyhole",
        tr: "Anahtar delikli kilit, güvenlik, gizli, özel, şifre",
      },
      "lock-keyhole-open": {
        en: "Lock keyhole open",
        tr: "Anahtar delikli açık kilit, kilidi aç, erişim, serbest",
      },
      "lock-open": { en: "Lock open", tr: "Açık kilit, kilidi aç, erişim, herkese açık" },
      "message-square-lock": {
        en: "Message square lock",
        tr: "Kilitli köşeli mesaj, gizli sohbet, özel mesaj, şifreli",
      },
      radar: {
        en: "Radar, scan, sonar, detect, find, locate",
        tr: "Radar, tarama, tespit, takip, konum",
      },
      "rotate-ccw-key": {
        en: "Rotate ccw key, change",
        tr: "Anahtarı yenile, şifre sıfırla, parola değiştir, güvenlik",
      },
      "scan-eye": {
        en: "Scan eye, preview, zoom, expand, fullscreen, gallery, image, watch, retina, biometric, identification, authentication, access, login",
        tr: "Göz tarama, retina, kimlik doğrulama, önizleme",
      },
      "scan-face": {
        en: "Scan face, face, biometric, identification, authentication, 2fa, access, login",
        tr: "Yüz tanıma, kimlik doğrulama, giriş, biyometrik, güvenlik",
      },
      shield: {
        en: "Shield, armored, armoured, block, threat, antivirus, vigilance, vigilant, detection, scan, find, strength, strong, tough, invincible, invincibility, invulnerable, undamaged, audit, admin, verification, crest, bravery, knight, foot soldier, infantry, trooper, pawn, battle, war, military, army, cadet, scout",
        tr: "Kalkan, güvenlik, sigorta, koruma, antivirüs",
      },
      "shield-arrow-right-enter": {
        en: "Shield arrow right enter, private endpoint, private link, secure access, zero trust, inbound, firewall, sign in",
        tr: "Kalkana giren ok, güvenli giriş, korumalı erişim, güvenlik duvarı",
      },
      "shield-ban": {
        en: "Shield ban, unshielded, insecure, unsecured, unsafe, unprotected, unguarded, unarmored, unarmoured, defenseless, defenceless, undefended, stopped, intercepted, interception, saved, thwarted, unprevented, detected, scanned, found, exploit, vulnerability, vulnerable, weakness, infection, infected, compromised, data leak, audited, unverified, uncertified, error, attacked, damaged, injured, hit, expired, eliminated",
        tr: "Yasaklı kalkan, engellendi, koruma yok, güvenlik",
      },
      "shield-check": {
        en: "Shield check, secured, guarded, defended, blocked, prevented, active, activated, scanned, found, audited, certification, certified, tested, passed, qualified, cleared, cleaned, disinfected, uninfected, checked, insurance, guarantee, warranty",
        tr: "Onaylı kalkan, güvenli, korunuyor, sigortalı, garanti",
      },
      "shield-cog": { en: "Shield cog", tr: "Kalkan ayarları, güvenlik ayarı, koruma, yönetim" },
      "shield-cog-corner": {
        en: "Shield cog corner, shield cog",
        tr: "Köşesi dişlili kalkan, güvenlik ayarı, koruma, yönetim",
      },
      "shield-ellipsis": {
        en: "Shield ellipsis, securing, protecting, guarding, armoring, armouring, defending, blocking, preventing, detecting, scanning, finding, auditing, verifying, upgrading, loader, loading, throbber, progress, dots, more, etc, ..., …",
        tr: "Üç noktalı kalkan, güvenlik taraması, koruma sürüyor, bekliyor",
      },
      "shield-half": {
        en: "Shield half, logo, sigil, flag, team, faction, fraternity, university, college, academy, school, education, uniform, ranking",
        tr: "Yarım kalkan, arma, takım, kulüp, okul amblemi",
      },
      "shield-house": {
        en: "Shield house, property, household, connectivity, building, residence",
        tr: "Evli kalkan, konut sigortası, ev güvenliği, alarm, dask",
      },
      "shield-keyhole": {
        en: "Shield keyhole",
        tr: "Anahtar delikli kalkan, güvenlik, şifre, erişim, gizlilik",
      },
      "shield-lock": {
        en: "Shield lock, authentication, credentials, data protection, encryption, login, ssl, tls, two-factor authentication, vpn",
        tr: "Kilitli kalkan, veri koruma, şifreleme, güvenli giriş, gizlilik",
      },
      "shield-minus": {
        en: "Shield minus, unshield, unsecure, unguard, unblock, clean, disinfect, patch, fix, stop, relax, weakened, damaged, hit, unarm, disable, deactivate, decommission, downgraded, minimum",
        tr: "Kalkan çıkar, korumayı kaldır, güvenlik azalt, sigorta iptali",
      },
      "shield-off": {
        en: "Shield off, unshielded, insecure, unsecured, unsafe, unprotected, unguarded, unarmored, unarmoured, defenseless, defenceless, undefended, interception, unprevented, undetected, exploit, vulnerability, vulnerable, weakness, infected, infection, compromised, data leak, unaudited, unverified, error, damaged, injured, hit, expired, eliminated",
        tr: "Üstü çizili kalkan, korumasız, güvenlik yok, sigortasız",
      },
      "shield-question-mark": {
        en: "Shield question mark, unshielded, insecure, unsecured, unsafe, unprotected, unguarded, unarmored, unarmoured, defenseless, defenceless, undefended, unprevented, undetected, exploit, vulnerability, vulnerable, weakness, infection, compromised, data leak, unverified, uncertified, inactive",
        tr: "Soru işaretli kalkan, güvenlik sorusu, bilinmeyen risk, şüpheli",
      },
      "shield-user": {
        en: "Shield user",
        tr: "Kullanıcılı kalkan, yönetici, hesap güvenliği, güvenlik görevlisi",
      },
      "shield-x": {
        en: "Shield x, unshielded, insecure, unsecured, unsafe, unprotected, unguarded, unarmored, unarmoured, defenseless, defenceless, undefended, blocked, stopped, intercepted, interception, saved, thwarted, prevented, detected, scanned, found, exploit, vulnerability, vulnerable, weakness, infection, infected, compromised, data leak, audited, unverified, inactive, wrong, false, attacked, damaged, injured, hit, dead, deceased, expired, eliminated, exterminated",
        tr: "Çarpılı kalkan, güvensiz, tehdit, koruma başarısız",
      },
      shredder: {
        en: "Shredder, file, paper, tear, cut, destroy, document, destruction, secure, security, confidential, data, trash, dispose, disposal, information, waste, permanent",
        tr: "Kağıt imha makinesi, evrak imha, gizli belge, ofis, yok et",
      },
      "square-asterisk": {
        en: "Square asterisk, password, secret, access, key, multiply, multiplication, glob pattern, wildcard, *, required, mandatory",
        tr: "Karede yıldız işareti, şifre, parola, zorunlu alan, gizli",
      },
      "user-key": {
        en: "User key, login, roles, permissions",
        tr: "Anahtarlı kullanıcı, yetki, rol, giriş izni, erişim",
      },
      "user-lock": {
        en: "User lock",
        tr: "Kilitli kullanıcı, hesap kilitli, gizli profil, engelli hesap",
      },
      "user-round-key": {
        en: "User round key, login, roles, permissions",
        tr: "Anahtarlı yuvarlak kullanıcı, yetki, rol, giriş izni, erişim",
      },
      "user-round-shield": {
        en: "User round shield, security, protection, admin, guard, privacy, account, role, permissions, profile, identity, trusted",
        tr: "Kalkanlı yuvarlak kullanıcı, yönetici, güvenlik görevlisi, hesap güvenliği",
      },
      waypoints: {
        en: "Waypoints, indirection, vpn, virtual private network, proxy, bounce, reroute, path, journey, planner, stops, stations, shared, spread, viral",
        tr: "Ara noktalar, rota, duraklar, bağlantı, vpn, güzergah",
      },
      "wifi-lock": {
        en: "Wifi lock, admin, hotspot, ssid, guest, router, access, authentication",
        tr: "Kilitli wifi, şifreli ağ, wifi şifresi, misafir ağı",
      },
    },
  },
  {
    id: "devices",
    name: { en: "Devices", tr: "Cihazlar" },
    icons: {
      battery: {
        en: "Battery, power, electricity, energy, accumulator, charge",
        tr: "Pil, batarya, şarj, enerji, güç",
      },
      "battery-charging": {
        en: "Battery charging",
        tr: "Şarj olan pil, batarya, şarj, elektrik, doluyor",
      },
      "battery-exclamation-point": {
        en: "Battery exclamation point",
        tr: "Ünlemli pil, batarya uyarısı, şarj bitti, sorun",
      },
      "battery-full": { en: "Battery full", tr: "Dolu pil, batarya, tam şarj, enerji" },
      "battery-low": {
        en: "Battery low",
        tr: "Az dolu pil, düşük batarya, şarj bitiyor, zayıf pil",
      },
      "battery-medium": { en: "Battery medium", tr: "Yarı dolu pil, batarya, orta şarj, enerji" },
      "battery-plus": {
        en: "Battery plus, economy, health, maximum, upgrade",
        tr: "Pil ekle, batarya, güç artır, yükseltme, enerji",
      },
      "circle-power": {
        en: "Circle power, on, off, device, switch, toggle, binary, boolean, reboot, restart, button, keyboard, troubleshoot",
        tr: "Dairede güç düğmesi, aç kapat, yeniden başlat, kapatma, elektrik",
      },
      cpu: {
        en: "Cpu, processor, cores, technology, computer, chip, circuit, memory, ram, specs, gigahertz, ghz",
        tr: "İşlemci, çip, bilgisayar, donanım, teknoloji",
      },
      database: {
        en: "Database, storage, memory, container, tin, pot, bytes, servers, sql, db, query, sqlite, mysql, backup, export, import, dump, restore, migration, schema, records, tables, snapshot, archive, server, attachment, artifact, log, relational, dataset, dbms, structured data, data source, data",
        tr: "Veritabanı, veri, depolama, sunucu, kayıtlar",
      },
      "database-arrow-down": {
        en: "Database arrow down, download, pull, downsize",
        tr: "Aşağı oklu veritabanı, veri indir, dışa aktar, kayıtlar",
      },
      "database-arrow-up": {
        en: "Database arrow up, upload, push, upscale",
        tr: "Yukarı oklu veritabanı, veri yükle, içe aktar, kayıtlar",
      },
      "database-backup": {
        en: "Database backup, time machine, rotate, arrow, left",
        tr: "Veritabanı yedeği, geri yükle, veri yedekleme, kayıtlar",
      },
      "database-check": {
        en: "Database check",
        tr: "Onaylı veritabanı, veri hazır, sağlam, kayıtlar",
      },
      "database-minus": {
        en: "Database minus",
        tr: "Veritabanı çıkar, veri sil, eksilt, kayıtlar",
      },
      "database-plus": {
        en: "Database plus, expand",
        tr: "Veritabanı ekle, yeni veri, kayıt ekle, genişlet",
      },
      "database-search": {
        en: "Database search",
        tr: "Veritabanında ara, veri bul, sorgu, kayıt ara",
      },
      "database-x": {
        en: "Database x, invalid, rejected, denied, disconnect",
        tr: "Çarpılı veritabanı, veri hatası, bağlantı yok, reddedildi",
      },
      "database-zap": {
        en: "Database zap, cache busting, crash",
        tr: "Şimşekli veritabanı, önbellek temizle, hızlı veri, çökme",
      },
      earbuds: {
        en: "Earbuds, earphones, audio, sound, bluetooth, wireless, music, noise cancelling, acoustics, stereo, media, listen, pairing, hands-free, speaker, volume",
        tr: "Kulak içi kulaklık, müzik, ses, bluetooth, dinleme",
      },
      "earbuds-off": {
        en: "Earbuds off, earphones, audio, sound, bluetooth, wireless, music, noise cancelling, acoustics, stereo, media, listen, pairing, hands-free, speaker, volume, disconnected, disabled, inactive",
        tr: "Kulak içi kulaklık kapalı, ses yok, müzik kapalı, bağlantı yok",
      },
      keyboard: {
        en: "Keyboard, layout, spell, settings, mouse",
        tr: "Klavye, yazı, bilgisayar, tuşlar, kısayol",
      },
      "keyboard-off": {
        en: "Keyboard off, unkeys",
        tr: "Klavye kapalı, klavyeyi gizle, tuşlar kapalı, yazılamaz",
      },
      laptop: {
        en: "Laptop, computer, screen, remote",
        tr: "Dizüstü bilgisayar, laptop, uzaktan çalışma, ekran, iş",
      },
      "laptop-minimal": {
        en: "Laptop minimal",
        tr: "Sade dizüstü bilgisayar, laptop, ekran, cihaz",
      },
      "memory-stick": {
        en: "Memory stick, ram, random access, technology, computer, chip, circuit, specs, capacity, gigabytes, gb",
        tr: "RAM bellek, hafıza, bilgisayar, donanım, gigabayt",
      },
      microchip: {
        en: "Microchip, processor, cores, technology, computer, chip, integrated circuit, memory, ram, specs, gpu, gigahertz, ghz",
        tr: "Mikroçip, çip, işlemci, elektronik, donanım",
      },
      monitor: {
        en: "Monitor, tv, computer, desktop, screen, display, external display, screen sharing, virtual machine, vm",
        tr: "Monitör, ekran, bilgisayar, televizyon, masaüstü",
      },
      "monitor-check": {
        en: "Monitor check, connected, running, active",
        tr: "Onaylı monitör, bağlı, çalışıyor, ekran, bilgisayar",
      },
      "monitor-cloud": {
        en: "Monitor cloud, virtual desktop, vdi, computing, remote work, monitoring, infrastructure, software as a service, saas, workstation, environment",
        tr: "Bulutlu monitör, uzak masaüstü, bulut bilişim, uzaktan çalışma",
      },
      "monitor-cog": {
        en: "Monitor cog, executable, system, network, computing",
        tr: "Monitör ayarları, sistem, ekran ayarı, bilgisayar",
      },
      "monitor-dot": {
        en: "Monitor dot, running",
        tr: "Noktalı monitör, çalışıyor, ekran, bildirim, bilgisayar",
      },
      "monitor-down": {
        en: "Monitor down, download, remote, cast",
        tr: "Monitöre indir, indirme, bilgisayar, ekran",
      },
      "monitor-off": {
        en: "Monitor off, offline, disconnected, power",
        tr: "Monitör kapalı, ekran kapalı, bilgisayar kapalı, çevrimdışı",
      },
      "monitor-smartphone": {
        en: "Monitor smartphone, screens, sync, cast",
        tr: "Monitör ve telefon, cihazlar, eşitleme, mobil uyumlu, ekran",
      },
      "monitor-up": {
        en: "Monitor up, upload, connect, remote, cast",
        tr: "Monitörden yükle, ekran paylaş, yansıt, gönder",
      },
      "monitor-x": {
        en: "Monitor x, disconnected, stop, suspend",
        tr: "Çarpılı monitör, bağlantı kesildi, ekran hatası, iptal",
      },
      mouse: {
        en: "Mouse, device, scroll, click",
        tr: "Bilgisayar faresi, mouse, tıklama, kaydırma, donanım",
      },
      "mouse-left": { en: "Mouse left", tr: "Farenin sol tuşu, sol tık, tıklama, mouse" },
      "mouse-off": {
        en: "Mouse off",
        tr: "Bilgisayar faresi kapalı, mouse yok, tıklama kapalı, bağlantı yok",
      },
      "mouse-right": { en: "Mouse right", tr: "Farenin sağ tuşu, sağ tık, tıklama, mouse" },
      "plug-zap": {
        en: "Plug zap, charge, charging, battery, connect",
        tr: "Şimşekli fiş, şarj, elektrik, bağlan, enerji",
      },
      power: {
        en: "Power, on, off, device, switch, toggle, binary, boolean, reboot, restart, button, keyboard, troubleshoot, quit",
        tr: "Güç düğmesi, aç, kapat, yeniden başlat, elektrik",
      },
      "power-off": { en: "Power off", tr: "Güç kapalı, kapalı, enerji yok, devre dışı" },
      printer: {
        en: "Printer, fax, office, device",
        tr: "Yazıcı, çıktı, yazdır, ofis, belge, faks",
      },
      "printer-check": {
        en: "Printer check, printed",
        tr: "Onaylı yazıcı, yazdırıldı, çıktı alındı, tamam",
      },
      "printer-x": {
        en: "Printer x",
        tr: "Çarpılı yazıcı, yazdırma hatası, çıktı iptali, kağıt sıkıştı",
      },
      "scan-text": {
        en: "Scan text, recognition, read, translate, copy",
        tr: "Metin tara, yazı tanıma, belge oku, ocr",
      },
      server: {
        en: "Server, cloud, storage",
        tr: "Sunucu, bilgisayar, barındırma, veri merkezi, hosting",
      },
      "server-cog": {
        en: "Server cog, computing",
        tr: "Sunucu ayarları, sistem, yönetim, barındırma",
      },
      "server-crash": {
        en: "Server crash, problem, error",
        tr: "Çöken sunucu, sistem hatası, arıza, site çöktü",
      },
      "server-off": { en: "Server off", tr: "Sunucu kapalı, sistem kapalı, çevrimdışı, kesinti" },
      "server-plus": {
        en: "Server plus, computing",
        tr: "Sunucu ekle, yeni sunucu, barındırma, genişlet",
      },
      smartphone: {
        en: "Smartphone, phone, cellphone, device, mobile, screen, display, touchscreen, portable, responsive",
        tr: "Akıllı telefon, cep telefonu, mobil, cihaz, ekran",
      },
      "smartphone-charging": {
        en: "Smartphone charging, power",
        tr: "Şarj olan telefon, cep telefonu, batarya, şarj",
      },
      "square-power": {
        en: "Square power, on, off, device, switch, toggle, binary, boolean, reboot, restart, button, keyboard, troubleshoot",
        tr: "Karede güç düğmesi, aç kapat, yeniden başlat, elektrik",
      },
      tablet: {
        en: "Tablet, device, mobile, screen, display, touchscreen, portable, responsive",
        tr: "Tablet, ipad, ekran, cihaz, mobil",
      },
      "tablet-smartphone": {
        en: "Tablet smartphone, phone, cellphone, screens, browser, testing",
        tr: "Tablet ve telefon, cihazlar, mobil uyumlu, ekranlar",
      },
      touchpad: {
        en: "Touchpad, trackpad, cursor",
        tr: "Dokunmatik yüzey, touchpad, laptop, imleç",
      },
      "touchpad-off": {
        en: "Touchpad off",
        tr: "Dokunmatik yüzey kapalı, touchpad kapalı, laptop, devre dışı",
      },
    },
  },
  {
    id: "connectivity",
    name: { en: "Connectivity", tr: "Bağlantı" },
    icons: {
      airplay: {
        en: "Airplay, stream, cast, mirroring, screen, monitor, macos, osx",
        tr: "Ekrana yansıt, yayın, ekran paylaşımı, airplay, monitör, aktarma",
      },
      antenna: {
        en: "Antenna, signal, connection, connectivity, tv, television, broadcast, live, frequency, tune, scan, channels, aerial, receiver, transmission, transducer, terrestrial, satellite, cable",
        tr: "Anten, sinyal, yayın, televizyon, radyo, bağlantı",
      },
      bluetooth: {
        en: "Bluetooth, wireless",
        tr: "Bluetooth, kablosuz, bağlantı, kulaklık, eşleştirme",
      },
      "bluetooth-connected": {
        en: "Bluetooth connected, paired",
        tr: "Bağlı Bluetooth, eşleşti, kablosuz, bağlantı var",
      },
      "bluetooth-off": {
        en: "Bluetooth off, lost",
        tr: "Bluetooth kapalı, bağlantı yok, kablosuz kapalı",
      },
      "bluetooth-searching": {
        en: "Bluetooth searching, pairing",
        tr: "Bluetooth aranıyor, eşleştirme, cihaz ara, kablosuz",
      },
      cable: {
        en: "Cable, cord, wire, connector, connection, link, signal, console, computer, equipment, electricity, energy, electronics, recharging, charger, power, supply, disconnected, unplugged, plugs, interface, input, output, audio video, av, rca, scart, tv, television, optical",
        tr: "Kablo, bağlantı, fiş, elektrik, hat, donanım",
      },
      "card-sim": {
        en: "Card sim, cellphone, smartphone, mobile, network, cellular, service, provider, signal, coverage, disk, data, format, storage, flash, digital, contacts, phone book, contractual, circuit board, chip",
        tr: "SIM kart, cep telefonu, hat, operatör, mobil şebeke",
      },
      cast: {
        en: "Cast, stream, streaming, screen, display, wireless, broadcast, transmit, media, receiver, remote display, screen sharing, media streaming",
        tr: "Ekrana yayınla, televizyona yansıt, kablosuz, yayın, aktarma",
      },
      "chevrons-left-right-ellipsis": {
        en: "Chevrons left right ellipsis, internet, network, connection, cable, lan, port, router, switch, hub, modem, web, online, networking, communication, socket, plug, slot, controller, connector, interface, console, signal, data, input, output",
        tr: "Üç noktalı ok uçları, ağ, bağlantı, internet, kablo, modem",
      },
      "display-port": {
        en: "Display port, cable, monitor, screen, digital display, video interface, display interface, computer display, graphics, high resolution",
        tr: "Görüntü girişi, displayport, monitör, kablo, ekran bağlantısı",
      },
      "ethernet-port": {
        en: "Ethernet port, internet, network, connection, cable, lan, port, router, switch, hub, modem, web, online, networking, communication, socket, plug, slot, controller, connector, interface, console, signal, data, input, output",
        tr: "Ethernet girişi, internet, kablo, modem, ağ, bağlantı",
      },
      "folder-network": {
        en: "Folder network, network, ftp, sftp, file transfer, file transfer protocol, shared folder, file sharing, network drive, network storage, remote, server, nas, smb, nfs",
        tr: "Ağ klasörü, ortak klasör, dosya paylaşımı, sunucu",
      },
      globe: {
        en: "Globe, world, browser, language, translate, location, country, coverage, publish, connection, global, earth, internet, planet, network, www, http, https, website",
        tr: "Küre, dünya, internet, web sitesi, dil, ülke",
      },
      "globe-check": {
        en: "Globe check, web, available, online, status",
        tr: "Onaylı küre, site yayında, çevrimiçi, internet var",
      },
      "globe-clock": {
        en: "Globe clock, world clock, timezone, international time, time conversion, time difference, local time",
        tr: "Dünya saati, saat dilimi, saat farkı, uluslararası",
      },
      "globe-code": {
        en: "Globe code, digital, access, link",
        tr: "Kodlu küre, web sitesi, yazılım, internet",
      },
      "globe-off": {
        en: "Globe off, mute, avoid, offline, disconnected, no connection, network failure, signal off",
        tr: "Üstü çizili küre, çevrimdışı, internet yok, bağlantı kesik",
      },
      "globe-plus": { en: "Globe plus", tr: "Küre ekle, yeni site, web sitesi ekle, dil ekle" },
      "globe-x": {
        en: "Globe x, offline, disconnected, no connection, network failure, signal off",
        tr: "Çarpılı küre, bağlantı yok, site hatası, çevrimdışı",
      },
      "graph-hub": {
        en: "Graph hub, load balancer, distribute, traffic, parallel, branch, hierarchy, routing, dispatcher, cluster, backend, fan-out, orchestration",
        tr: "Merkezden dağılan ağ, dağıtım, dallanma, sunucu, hiyerarşi",
      },
      "hdmi-port": {
        en: "Hdmi port, socket, plug, slot, controller, connector, interface, console, signal, audio, video, visual, av, data, input, output",
        tr: "HDMI girişi, televizyon, kablo, monitör, bağlantı",
      },
      "mic-signal": {
        en: "Mic signal, audio, broadcast, signal, wireless, airwaves, talk, voice, speech, stream, live, voice chat, push to talk, transmission",
        tr: "Sinyalli mikrofon, canlı yayın, kablosuz, radyo, podcast",
      },
      "midi-port": {
        en: "Midi port, musical instrument digital interface, port, connector, socket, jack, din, 5-pin, audio, music, synthesizer, keyboard, controller, interface, input, output, io",
        tr: "MIDI girişi, müzik aleti, bağlantı, ses, kablo",
      },
      "monitor-activity": {
        en: "Monitor activity, heartbeat, health, performance, diagnostics, metrics, telemetry, network, observability, uptime, server, infrastructure, resource usage, system status, real-time, monitoring, dashboard",
        tr: "Etkinlik monitörü, performans, izleme, sistem sağlığı, nabız",
      },
      "monitor-speaker": {
        en: "Monitor speaker, connect, cast, audio, sound, volume, presentation",
        tr: "Monitör ve hoparlör, ses sistemi, sunum, medya, bağlantı",
      },
      network: { en: "Network, tree", tr: "Ağ, şebeke, bağlantı, hiyerarşi, organizasyon şeması" },
      phone: { en: "Phone, call", tr: "Telefon, ara, arama, iletişim, numara" },
      "phone-call": {
        en: "Phone call, ring",
        tr: "Çalan telefon, arama, görüşme, ara, sesli görüşme",
      },
      "phone-forwarded": {
        en: "Phone forwarded",
        tr: "Yönlendirilen arama, telefon, çağrı aktarma, ilet",
      },
      "phone-incoming": { en: "Phone incoming", tr: "Gelen arama, telefon, çağrı, arayan" },
      "phone-log": {
        en: "Phone log, telephone, communication, mobile, device, contact, history, data, information",
        tr: "Arama kayıtları, telefon, çağrı geçmişi, rehber, son aramalar",
      },
      "phone-missed": { en: "Phone missed", tr: "Cevapsız arama, telefon, kaçan çağrı, geri ara" },
      "phone-off": { en: "Phone off, mute", tr: "Telefon kapalı, aramayı bitir, sessiz, meşgul" },
      "phone-outgoing": { en: "Phone outgoing", tr: "Giden arama, telefon, çağrı, dış arama" },
      plug: {
        en: "Plug, electricity, energy, electronics, socket, outlet, power, voltage, current, charger",
        tr: "Elektrik fişi, priz, şarj, enerji, bağlantı",
      },
      "plug-2": { en: "Plug 2", tr: "Dik elektrik fişi, priz, güç, bağlantı, şarj" },
      radio: {
        en: "Radio, signal, broadcast, connectivity, live, frequency",
        tr: "Radyo sinyali, yayın, canlı, frekans, kablosuz",
      },
      "radio-off": {
        en: "Radio off",
        tr: "Radyo sinyali kapalı, yayın yok, bağlantı kesik, sinyal yok",
      },
      "radio-tower": { en: "Radio tower", tr: "Radyo kulesi, baz istasyonu, verici, anten, yayın" },
      "rectangle-vertical-arrow-down": {
        en: "Rectangle vertical arrow down, smartphone, cellphone, mobile, iphone, app, file, application",
        tr: "Dikey dikdörtgende aşağı ok, uygulama indir, telefona kaydet, mobil",
      },
      router: {
        en: "Router, computer, server, cloud",
        tr: "Modem, internet, wifi, ağ, yönlendirici",
      },
      "satellite-dish": {
        en: "Satellite dish, antenna, receiver, dish aerial, saucer, communication, broadcast, signal",
        tr: "Çanak anten, uydu, televizyon, yayın, sinyal",
      },
      "screen-share": {
        en: "Screen share, host, desktop, monitor",
        tr: "Ekran paylaş, sunum, toplantı, yansıt, monitör",
      },
      "screen-share-off": {
        en: "Screen share off, disconnect",
        tr: "Ekran paylaşımı kapalı, paylaşımı durdur, yansıtma yok",
      },
      signal: {
        en: "Signal, connection, wireless, gsm, phone, 2g, 3g, 4g, 5g",
        tr: "Tam sinyal, çekim gücü, telefon, şebeke, 5g",
      },
      "signal-high": { en: "Signal high", tr: "Yüksek sinyal, çekim gücü, telefon, şebeke" },
      "signal-low": { en: "Signal low", tr: "Düşük sinyal, zayıf çekim, telefon, şebeke" },
      "signal-medium": { en: "Signal medium", tr: "Orta sinyal, çekim gücü, telefon, şebeke" },
      "signal-zero": {
        en: "Signal zero, lost",
        tr: "Sinyal yok, çekmiyor, şebeke yok, bağlantı kesik",
      },
      unplug: {
        en: "Unplug, electricity, energy, electronics, socket, outlet, disconnect",
        tr: "Çekilmiş fiş, bağlantı kesik, elektrik yok, priz",
      },
      usb: {
        en: "Usb, universal, serial, bus, controller, connector, interface",
        tr: "USB simgesi, flash bellek, kablo, bağlantı, donanım",
      },
      "usb-c-port": {
        en: "Usb c port, socket, plug, slot, data, input, output",
        tr: "USB-C girişi, şarj, kablo, telefon, bağlantı",
      },
      wifi: {
        en: "Wifi, connection, signal, wireless, network",
        tr: "Wifi, internet, kablosuz ağ, bağlantı, sinyal",
      },
      "wifi-cog": {
        en: "Wifi cog, directory, control",
        tr: "Wifi ayarları, internet ayarı, modem, kablosuz ağ",
      },
      "wifi-high": { en: "Wifi high", tr: "Güçlü wifi, iyi çekim, internet, kablosuz ağ" },
      "wifi-low": { en: "Wifi low", tr: "Zayıf wifi, kötü çekim, internet yavaş, kablosuz ağ" },
      "wifi-off": {
        en: "Wifi off, disconnected",
        tr: "Wifi kapalı, internet yok, çevrimdışı, bağlantı kesik",
      },
      "wifi-pen": { en: "Wifi pen", tr: "Kalemli wifi, ağ adını düzenle, internet, kablosuz ağ" },
      "wifi-sync": {
        en: "Wifi sync, reset, restart",
        tr: "Wifi yenileme, yeniden bağlan, modemi sıfırla, internet",
      },
      "wifi-zero": { en: "Wifi zero", tr: "Çekmeyen wifi, sinyal yok, internet yok, kablosuz ağ" },
    },
  },
  {
    id: "development",
    name: { en: "Coding & development", tr: "Yazılım ve kodlama" },
    icons: {
      ampersand: {
        en: "Ampersand, and, typography, operator, join, concatenate, code, &",
        tr: "Ve işareti, ampersan, sembol, bağlaç, tipografi",
      },
      ampersands: {
        en: "Ampersands, and, operator, then, code, &&",
        tr: "Çift ve işareti, ampersan, kod, mantık, sembol",
      },
      binary: {
        en: "Binary, code, digits, computer, zero, one, boolean",
        tr: "İkili kod, sıfır bir, bilgisayar, yazılım, veri",
      },
      "book-dashed": {
        en: "Book dashed, code, coding, version control, git, repository, template, draft, screenplay, unwritten, unpublished, untold",
        tr: "Kesik çizgili kitap, taslak, şablon, yazılmamış, senaryo",
      },
      "book-down": {
        en: "Book down, code, coding, version control, git, repository, pull",
        tr: "Aşağı oklu kitap, indir, e-kitap, çek, kaydet",
      },
      "book-up": {
        en: "Book up, code, coding, version control, git, repository, push",
        tr: "Yukarı oklu kitap, yükle, yayınla, gönder",
      },
      "book-up-2": { en: "Book up 2, force", tr: "Çift oklu kitap, yükle, zorla gönder, yayınla" },
      "case-lower": {
        en: "Case lower, letters, characters",
        tr: "Küçük harfler, yazı, metin, harf boyutu",
      },
      "case-upper": {
        en: "Case upper, letters, characters",
        tr: "Büyük harfler, yazı, metin, başlık",
      },
      "cloud-check": {
        en: "Cloud check, sync, network, saved, persisted",
        tr: "Onaylı bulut, kaydedildi, eşitlendi, yedeklendi, çevrimiçi",
      },
      "cloud-cog": {
        en: "Cloud cog, computing, ai, cluster, network",
        tr: "Bulut ayarları, sunucu, bulut bilişim, sistem, yapılandırma",
      },
      code: { en: "Code, source, html, xml", tr: "Kod, yazılım, programlama, html, geliştirici" },
      "code-xml": {
        en: "Code xml",
        tr: "Eğik çizgili kod, yazılım, programlama, html, web sitesi",
      },
      command: {
        en: "Command, keyboard, key, mac, cmd, button",
        tr: "Komut tuşu, klavye, mac, kısayol, cmd",
      },
      "database-cog": {
        en: "Database cog, db, settings, configuration, preferences, gear, admin, sql, storage, server, maintenance, schema, query, relational",
        tr: "Veritabanı ayarları, veri, sunucu, yönetim, bakım",
      },
      form: {
        en: "Form, document, page, file, layout, paper, stub, formality, structure, template, inputs, design, components",
        tr: "Form, başvuru, anket, kayıt, belge",
      },
      "git-branch": {
        en: "Git branch, code, version control, vcs, repository",
        tr: "Git dalı, yazılım, sürüm, kod, branch",
      },
      "git-branch-minus": { en: "Git branch minus", tr: "Git dalı çıkar, dal sil, yazılım, sürüm" },
      "git-branch-plus": { en: "Git branch plus", tr: "Git dalı ekle, yeni dal, yazılım, sürüm" },
      "git-compare": {
        en: "Git compare, code, version control, diff",
        tr: "Git karşılaştırma, yazılım, sürüm, fark, kod",
      },
      "git-compare-arrows": {
        en: "Git compare arrows",
        tr: "Oklu git karşılaştırma, yazılım, sürüm, fark, kod",
      },
      "git-fork": {
        en: "Git fork, code, version control",
        tr: "Git çatallama, fork, yazılım, kopya, kod",
      },
      "git-graph": {
        en: "Git graph, code, version control, commit graph, commits, gitlens",
        tr: "Git grafiği, yazılım, sürüm geçmişi, dallar",
      },
      "git-merge": {
        en: "Git merge, code, version control, ci/cd, cicd",
        tr: "Git birleştirme, merge, yazılım, sürüm, kod",
      },
      "git-merge-conflict": {
        en: "Git merge conflict, commits, diff, error, conflict",
        tr: "Git birleştirme çakışması, yazılım, hata, uyuşmazlık, kod",
      },
      "git-pull-request": {
        en: "Git pull request, code, version control, open",
        tr: "Çekme isteği, pull request, yazılım, kod inceleme, git",
      },
      "git-pull-request-arrow": {
        en: "Git pull request arrow",
        tr: "Oklu çekme isteği, pull request, yazılım, git",
      },
      "git-pull-request-closed": {
        en: "Git pull request closed, rejected, closed, cancelled, x",
        tr: "Kapatılmış çekme isteği, pull request, reddedildi, yazılım, git",
      },
      "git-pull-request-create": {
        en: "Git pull request create",
        tr: "Çekme isteği oluştur, pull request, yeni, yazılım, git",
      },
      "git-pull-request-create-arrow": {
        en: "Git pull request create arrow",
        tr: "Oklu çekme isteği oluştur, pull request, yeni, yazılım, git",
      },
      "git-pull-request-draft": {
        en: "Git pull request draft, draft, dashed",
        tr: "Taslak çekme isteği, pull request, yazılım, git",
      },
      "list-indent-decrease": {
        en: "List indent decrease, tab",
        tr: "Girintiyi azalt, paragraf, metin, sola kaydır",
      },
      "list-indent-increase": {
        en: "List indent increase, tab",
        tr: "Girintiyi artır, paragraf, metin, sağa kaydır",
      },
      logs: {
        en: "Logs, options, list, menu, order, queue, tasks",
        tr: "Kayıt dökümü, günlük, log, liste, işlem geçmişi",
      },
      option: {
        en: "Option, keyboard, key, mac, alt, button",
        tr: "Option tuşu, klavye, mac, alt tuşu, kısayol",
      },
      "rectangle-circle": {
        en: "Rectangle circle, compose, keyboard, key, button",
        tr: "Dikdörtgende daire, düğme, tuş, kayıt, şekil",
      },
      "rectangle-ellipsis": {
        en: "Rectangle ellipsis, login, password, authenticate, 2fa, field, fill, ellipsis, et cetera, etc, loader, loading, progress, pending, throbber, menu, options, operator, code, spread, rest, more, further, extra, overflow, dots, …, ...",
        tr: "Dikdörtgende üç nokta, şifre, parola, giriş alanı, doğrulama kodu",
      },
      regex: { en: "Regex, search, text, code", tr: "Düzenli ifade, regex, arama, metin, kod" },
      "search-code": {
        en: "Search code, grep, chevrons, <>",
        tr: "Kod ara, büyüteç, yazılım, bul",
      },
      "spell-check": {
        en: "Spell check, spelling, error, mistake, oversight, typo, correction, code, linter, a",
        tr: "Yazım denetimi, imla, düzeltme, hata, metin",
      },
      "spell-check-2": {
        en: "Spell check 2",
        tr: "Dalgalı çizgili yazım denetimi, imla, düzeltme, hata, metin",
      },
      "square-code": {
        en: "Square code, gist, source, html, xml",
        tr: "Karede kod, yazılım, html, programlama",
      },
      "square-dot": {
        en: "Square dot, git, diff, modified, .",
        tr: "Noktalı kare, değiştirildi, işaret, şekil",
      },
      "square-terminal": {
        en: "Square terminal, code, command line, prompt, shell",
        tr: "Karede komut satırı, terminal, yazılım, kod",
      },
      terminal: {
        en: "Terminal, code, command line, prompt, shell",
        tr: "Komut satırı, terminal, yazılım, kod, konsol",
      },
      "text-pen": {
        en: "Text pen, quick, autosave, prompt, scratch, authoring",
        tr: "Metin ve kalem, yazı yaz, taslak, düzenle, not",
      },
      webhook: {
        en: "Webhook, push, api, interface, callback",
        tr: "Webhook, entegrasyon, api, yazılım, bağlantı",
      },
      "webhook-off": { en: "Webhook off", tr: "Webhook kapalı, entegrasyon yok, api, yazılım" },
      workflow: {
        en: "Workflow, action, continuous integration, ci, automation, devops, node, connection, ci/cd, cicd, pipeline, deploy",
        tr: "İş akışı, süreç, otomasyon, adımlar, şema",
      },
    },
  },
  {
    id: "ai",
    name: { en: "AI", tr: "Yapay zeka" },
    icons: {
      bot: {
        en: "Bot, robot, ai, chat, assistant, chatbot, automation, machine-learning, ai-assistant, intelligent-assistant, agent",
        tr: "Bot, robot, yapay zeka, asistan, otomasyon, sohbet robotu",
      },
      "bot-check": {
        en: "Bot check, connected",
        tr: "Onaylı bot, robot, bağlandı, yapay zeka, çalışıyor",
      },
      "bot-message-square": {
        en: "Bot message square",
        tr: "Bot mesajı, sohbet robotu, yapay zeka, asistan, robot",
      },
      "bot-minus": {
        en: "Bot minus, integration, deactivate",
        tr: "Bot çıkar, robotu kaldır, devre dışı, yapay zeka",
      },
      "bot-off": { en: "Bot off", tr: "Bot kapalı, robot kapalı, devre dışı, yapay zeka yok" },
      "bot-plus": { en: "Bot plus", tr: "Bot ekle, yeni robot, yapay zeka, asistan ekle" },
      "bot-x": {
        en: "Bot x, disconnected, offline, integration",
        tr: "Çarpılı bot, robot, bağlantı kesildi, çevrimdışı, hata",
      },
      brain: {
        en: "Brain, medical, mind, mental, intellect, cerebral, consciousness, genius, artificial intelligence, ai, think, thought, insight, intelligent, smart, deep learning, machine learning, computing, skill, skills, expertise",
        tr: "Beyin, zeka, akıl, düşünme, psikoloji, yapay zeka",
      },
      "brain-circuit": {
        en: "Brain circuit",
        tr: "Devreli beyin, yapay zeka, makine öğrenmesi, teknoloji",
      },
      "brain-cog": {
        en: "Brain cog",
        tr: "Dişlili beyin, düşünme, yapay zeka, zihin, çözüm üretme",
      },
      "brain-off": {
        en: "Brain off",
        tr: "Üstü çizili beyin, düşünmeden, yorgun, dinlenme, dalgın",
      },
      "cpu-ai": {
        en: "Cpu ai, ai, artificial intelligence, machine learning, neural network, automation, intelligence, generative, assistant, chatbot, llm, deep learning, inference, training, mlops, model, predictive, on-device, edge, api, service, cognitive, processor, chip",
        tr: "Yapay zeka çipi, işlemci, yapay zeka, makine öğrenmesi, teknoloji",
      },
      "file-text-sparkles": {
        en: "File text sparkles, summarize, enhance",
        tr: "Parıltılı metin dosyası, yapay zeka özeti, metni iyileştir, belge",
      },
      "image-sparkles": {
        en: "Image sparkles, enhance",
        tr: "Parıltılı görsel, resmi iyileştir, yapay zeka görseli, filtre",
      },
      "pencil-sparkles": {
        en: "Pencil sparkles, tools, wizard, magician",
        tr: "Parıltılı kurşun kalem, yapay zeka ile yaz, metni iyileştir, düzenle",
      },
      "search-sparkles": {
        en: "Search sparkles, semantic",
        tr: "Parıltılı arama, akıllı arama, yapay zeka, büyüteç",
      },
      sparkle: {
        en: "Sparkle, effect, filter, night, celebration",
        tr: "Parıltı, ışıltı, efekt, yeni, yıldız",
      },
      sparkles: {
        en: "Sparkles, effect, filter, night",
        tr: "Parıltılar, yapay zeka, ışıltı, sihir, temiz, yeni",
      },
      "square-sparkles": {
        en: "Square sparkles, picture, photo",
        tr: "Karede parıltılar, yapay zeka, sihir, görsel oluştur",
      },
      summary: {
        en: "Summary, brief, abstract, synopsis, report, digest, outline, recap, condensation, ai, overview",
        tr: "Özet, kısaca, rapor, özetle, ana hatlar",
      },
      "wand-sparkles": {
        en: "Wand sparkles",
        tr: "Parıltılı sihirli değnek, sihir, yapay zeka, otomatik düzelt, efekt",
      },
    },
  },
  {
    id: "multimedia",
    name: { en: "Multimedia", tr: "Ses ve video" },
    icons: {
      "book-audio": {
        en: "Book audio, audiobook, listening",
        tr: "Sesli kitap, dinleme, hikaye, podcast, ses",
      },
      "book-headphones": {
        en: "Book headphones, audiobook, listening",
        tr: "Kulaklıklı kitap, sesli kitap, dinleme, dil öğrenme",
      },
      "boom-box": {
        en: "Boom box, radio, speakers, audio, music, sound, broadcast, live, frequency",
        tr: "Taşınabilir teyp, radyo, müzik, kasetçalar, hoparlör",
      },
      "cassette-tape": {
        en: "Cassette tape, audio, music, recording, play",
        tr: "Kaset, müzik, nostalji, teyp, kayıt",
      },
      cinema: {
        en: "Cinema, movie, theater, theatre, screen, projector, seats, film, watching, streaming, entertainment, auditorium, show times, tickets, venue",
        tr: "Sinema, film, salon, perde, seans, vizyon",
      },
      "circle-chevrons-left": {
        en: "Circle chevrons left, previous, rewind, first, start, music, caret, button, pagination, skip, skip-back, seek-back, media-controls, player, playlist, track, chapter, jump, timeline, controls",
        tr: "Dairede çift sol ok, geri sar, başa dön, müzik",
      },
      "circle-chevrons-right": {
        en: "Circle chevrons right, next, skip, fast forward, last, music, caret, button, pagination, jump, seek, seek forward, player control, chapter, track, timeline, navigation control",
        tr: "Dairede çift sağ ok, ileri sar, sona git, müzik",
      },
      "circle-pause": {
        en: "Circle pause, music, audio",
        tr: "Dairede duraklat, beklet, müzik, ara ver, durdur",
      },
      "circle-play": { en: "Circle play, music", tr: "Dairede oynat, başlat, video, müzik, izle" },
      "circle-stop": {
        en: "Circle stop, media, music",
        tr: "Dairede durdur, müzik, bitir, kayıt durdur",
      },
      clapperboard: {
        en: "Clapperboard, movie, film, video, camera, cinema, cut, action, television, tv, show, entertainment",
        tr: "Klaket, film, çekim, sinema, yönetmen, video",
      },
      "clef-alto": {
        en: "Clef alto, do, c, music, note, key, soprano, mezzo, alto, staff, pitch, baritone, major, scale",
        tr: "Do anahtarı, nota, müzik, viyola, porte",
      },
      "clef-bass": {
        en: "Clef bass, fa, f, music, note, key, baritone, staff, pitch, bass, subbass, major, scale",
        tr: "Fa anahtarı, nota, müzik, bas, porte",
      },
      "clef-treble": {
        en: "Clef treble, sol, g, music, note, key, treble, staff, pitch, violin, solfege, major, scale",
        tr: "Sol anahtarı, nota, müzik, keman, porte, solfej",
      },
      "diamond-minus": {
        en: "Diamond minus, keyframe, decrease, calculator, button, keyboard, line, divider, separator, horizontal rule, hr, html, markup, markdown, ---, toolbar, operator, code, coding, minimum, downgrade",
        tr: "Baklava diliminde eksi, çıkar, azalt, şekil",
      },
      "diamond-plus": {
        en: "Diamond plus, keyframe, positive, calculate, toolbar, crosshair, aim, target, scope, sight, reticule, maximum, upgrade",
        tr: "Baklava diliminde artı, ekle, yeni, şekil",
      },
      disc: {
        en: "Disc, album, music, songs, format, cd, dvd, vinyl, sleeve, cover, platinum, compilation, ep, recording, playback, spin, rotate, rpm, dj",
        tr: "Disk, cd, dvd, albüm, müzik, plak",
      },
      "disc-2": { en: "Disc 2, record", tr: "Halkalı plak, müzik, albüm, pikap, vinil" },
      "disc-3": { en: "Disc 3, record", tr: "Çizgili plak, müzik, albüm, dj, vinil" },
      "disc-album": { en: "Disc album", tr: "Albüm kapağı, müzik, plak, şarkılar, cd" },
      drama: {
        en: "Drama, masks, theater, theatre, entertainment, show",
        tr: "Tiyatro maskeleri, sahne, oyun, drama, gösteri, sanat",
      },
      drum: {
        en: "Drum, drummer, kit, sticks, instrument, beat, bang, bass, backing track, band, play, performance, concert, march, music, audio, sound, noise, loud",
        tr: "Davul, bateri, müzik, ritim, çalgı, trampet",
      },
      "eighth-note": {
        en: "Eighth note, audio, music, sound, note, quaver",
        tr: "Sekizlik nota, müzik, şarkı, melodi, ses",
      },
      "eighth-notes": {
        en: "Eighth notes, audio, music, sound, notes, quavers",
        tr: "Sekizlik notalar, müzik, şarkı, melodi, çalma listesi",
      },
      eject: {
        en: "Eject, disc, drive, dvd, blu-ray, cd, media, optical, optical drive, removable media, storage, tray, unmount, usb",
        tr: "Çıkar düğmesi, disk çıkar, cd, usb, medya",
      },
      "fast-forward": { en: "Fast forward, music", tr: "İleri sar, hızlandır, atla, müzik, video" },
      "file-headphone": {
        en: "File headphone, headphones",
        tr: "Kulaklıklı dosya, ses dosyası, müzik, dinleme, kayıt",
      },
      "file-music": {
        en: "File music, audio, sound, noise, track, digital, recording, playback, piano, keyboard, keys, notes, chord, midi, octave",
        tr: "Müzik dosyası, şarkı, ses, mp3, nota",
      },
      "file-signal": {
        en: "File signal, audio, music, volume",
        tr: "Sinyalli dosya, ses, yayın, belge akışı",
      },
      "file-video-camera": {
        en: "File video camera, video",
        tr: "Kameralı dosya, video dosyası, film, çekim",
      },
      "file-volume": {
        en: "File volume, audio, volume",
        tr: "Ses dosyası, ses kaydı, müzik, dinle",
      },
      guitar: {
        en: "Guitar, acoustic, instrument, strings, riff, rock, band, country, concert, performance, play, lead, loud, music, audio, sound, noise",
        tr: "Gitar, müzik, akustik, konser, çalgı, tel",
      },
      "guitar-electric": {
        en: "Guitar electric",
        tr: "Elektro gitar, rock, müzik, konser, grup, çalgı",
      },
      "half-note": {
        en: "Half note, audio, music, sound, note, crotchet, minim, quarter note",
        tr: "İkilik nota, müzik, melodi, ses, yarım nota",
      },
      hd: {
        en: "Hd, tv, resolution, video, high definition, 720p, 1080p",
        tr: "Yüksek çözünürlük, hd, video, televizyon, görüntü kalitesi",
      },
      "headphone-off": {
        en: "Headphone off, music, audio, sound, mute",
        tr: "Kulaklık kapalı, sessiz, müzik yok, ses kapalı",
      },
      headphones: {
        en: "Headphones, music, audio, sound",
        tr: "Kulaklık, müzik, dinleme, ses, podcast",
      },
      "keyboard-music": {
        en: "Keyboard music, music, audio, sound, noise, notes, keys, chord, octave, midi, controller, instrument, electric, signal, digital, studio, production, producer, pianist, piano, play, performance, concert",
        tr: "Müzik klavyesi, org, piyano, tuşlar, sentezleyici",
      },
      "list-end": {
        en: "List end, queue, bottom, end, playlist",
        tr: "Liste sonuna ekle, kuyruk, çalma listesi, en sona",
      },
      "list-minus": {
        en: "List minus, playlist, song, unqueue",
        tr: "Listeden çıkar, madde sil, çalma listesi, eksilt",
      },
      "list-music": {
        en: "List music, playlist, queue, music, audio, playback",
        tr: "Çalma listesi, müzik, şarkılar, playlist, albüm",
      },
      "list-plus": {
        en: "List plus, playlist, song, track",
        tr: "Listeye ekle, yeni madde, çalma listesi, görev ekle",
      },
      "list-restart": {
        en: "List restart, reset, refresh, reload, playlist, replay",
        tr: "Listeyi yeniden başlat, sıfırla, yenile, tekrar çal",
      },
      "list-start": {
        en: "List start, queue, top, start, next, playlist",
        tr: "Liste başına ekle, kuyruk, sıradaki, en üste",
      },
      "list-video": {
        en: "List video, playlist, video, playback",
        tr: "Video listesi, oynatma listesi, izlenecekler, dizi, film",
      },
      "list-x": {
        en: "List x, playlist, subtract, unqueue",
        tr: "Çarpılı liste, listeyi temizle, madde sil, iptal",
      },
      "list-x-corner": {
        en: "List x corner, mark, sharp, options, bottom, to-do, checklist, item, task, entry, queue",
        tr: "Köşesi çarpılı liste, listeyi temizle, madde sil, iptal",
      },
      "mic-vocal": {
        en: "Mic vocal, lyrics, voice, music, karaoke, singing",
        tr: "Sahne mikrofonu, şarkı, karaoke, konser, vokal",
      },
      "monitor-pause": {
        en: "Monitor pause, video, movie, film, hibernate, boot",
        tr: "Duraklatılmış monitör, video beklet, ekran, uyku modu",
      },
      "monitor-play": {
        en: "Monitor play, video, movie, film, boot",
        tr: "Oynatan monitör, video, film, izle, eğitim videosu",
      },
      "monitor-stop": {
        en: "Monitor stop, video, movie, film, shutdown",
        tr: "Durdurulmuş monitör, video durdur, ekran paylaşımını bitir",
      },
      pause: { en: "Pause, music", tr: "Duraklat, beklet, müzik, ara ver, durdur" },
      piano: {
        en: "Piano, music, audio, sound, noise, notes, chord, keys, octave, acoustic, instrument, play, pianist, performance, concert",
        tr: "Piyano, müzik, tuşlar, çalgı, konser, nota",
      },
      "picture-in-picture": {
        en: "Picture in picture, display, play, video, pop out, always on top, window, inset, multitask",
        tr: "Resim içinde resim, küçük pencere, video, çoklu görev",
      },
      "picture-in-picture-2": {
        en: "Picture in picture 2",
        tr: "Ayrık küçük pencere, resim içinde resim, video, çoklu görev",
      },
      play: { en: "Play, music, audio, video", tr: "Oynat, başlat, müzik, video, dinle, izle" },
      "play-off": { en: "Play off", tr: "Oynatma kapalı, video yok, oynatılamaz, durdu" },
      "radio-receiver": {
        en: "Radio receiver, device, music, connect",
        tr: "Radyo, müzik, haber, yayın, alıcı",
      },
      "rectangle-horizontal-play": {
        en: "Rectangle horizontal play, music, video, start, movie",
        tr: "Yatay dikdörtgende oynat, video, izle, film, başlat",
      },
      repeat: { en: "Repeat, loop, arrows", tr: "Tekrarla, döngü, yinele, müzik, düzenli" },
      "repeat-1": { en: "Repeat 1, replay", tr: "Bir kez tekrarla, tek şarkı, yinele, müzik" },
      "repeat-off": {
        en: "Repeat off, recurring, again",
        tr: "Tekrar kapalı, tek seferlik, döngü yok, müzik",
      },
      rewind: { en: "Rewind, music", tr: "Geri sar, müzik, video, başa al" },
      shuffle: {
        en: "Shuffle, music, random, reorder",
        tr: "Karıştır, rastgele, müzik, karışık çal",
      },
      "sixteenth-notes": {
        en: "Sixteenth notes, audio, music, sound, notes, semiquavers",
        tr: "On altılık notalar, müzik, melodi, şarkı, ses",
      },
      "skip-back": {
        en: "Skip back, arrow, previous, music",
        tr: "Öncekine atla, müzik, önceki şarkı, başa dön",
      },
      "skip-forward": {
        en: "Skip forward, arrow, skip, next, music",
        tr: "Sonrakine atla, müzik, sonraki şarkı, geç",
      },
      speaker: {
        en: "Speaker, sound, audio, music, tweeter, subwoofer, bass, production, producer, dj",
        tr: "Hoparlör kutusu, ses, müzik, kolon, bas, parti",
      },
      "square-pause": {
        en: "Square pause, music, audio",
        tr: "Karede duraklat, beklet, müzik, ara ver",
      },
      "square-play": {
        en: "Square play, music, audio, video",
        tr: "Karede oynat, video, müzik, izle, başlat",
      },
      "square-stop": {
        en: "Square stop, media, music",
        tr: "Karede durdur, bitir, müzik, kayıt durdur",
      },
      "step-back": {
        en: "Step back, arrow, previous, music, left, reverse",
        tr: "Bir adım geri, önceki, müzik, video",
      },
      "step-forward": {
        en: "Step forward, arrow, next, music, right, continue",
        tr: "Bir adım ileri, sonraki, müzik, video, devam",
      },
      "tv-minimal": {
        en: "Tv minimal, flat screen, home cinema, catchup",
        tr: "Sade televizyon, düz ekran, dizi, film, monitör",
      },
      "tv-minimal-play": {
        en: "Tv minimal play, movie, ott, film",
        tr: "Televizyonda oynat, film izle, dizi, video, yayın",
      },
    },
  },
  {
    id: "photography",
    name: { en: "Photography", tr: "Fotoğrafçılık" },
    icons: {
      aperture: {
        en: "Aperture, camera, photo, pictures, shutter, exposure",
        tr: "Diyafram, kamera, fotoğraf, objektif, pozlama",
      },
      blend: {
        en: "Blend, mode, overlay, multiply, screen, opacity, transparency, alpha, filters, lenses, mixed, shades, tints, hues, saturation, brightness, overlap, colors, colours, marriage, rings, couple, connection",
        tr: "Karıştırma modu, saydamlık, opaklık, filtre, iki daire, kaynaştır",
      },
      "book-image": {
        en: "Book image, images, pictures, photos, album, collection, event, catalog, catalogue, brochure, browse, gallery",
        tr: "Resimli kitap, fotoğraf albümü, katalog, broşür, çizgi roman",
      },
      camcorder: {
        en: "Camcorder, camera, video, recording, capture, footage, film, movie, lens, equipment",
        tr: "Video kamera, çekim, film, kayıt, görüntülü görüşme",
      },
      "camcorder-off": {
        en: "Camcorder off",
        tr: "Video kamera kapalı, görüntü yok, kayıt kapalı, kamera kapalı",
      },
      camera: {
        en: "Camera, photography, lens, focus, capture, shot, visual, image, device, equipment, photo, webcam, video",
        tr: "Fotoğraf makinesi, kamera, fotoğraf, çekim, resim",
      },
      "camera-off": {
        en: "Camera off",
        tr: "Fotoğraf makinesi kapalı, kamera kapalı, çekim yasak, fotoğraf yok",
      },
      "carets-from-axis-dashed-horizontal": {
        en: "Carets from axis dashed horizontal, triangle, alignment",
        tr: "Kesik yataydan ayrılan üçgenler, eksen, hizalama, uzaklaş",
      },
      "carets-from-axis-dashed-vertical": {
        en: "Carets from axis dashed vertical, triangle, alignment",
        tr: "Kesik dikeyden ayrılan üçgenler, eksen, hizalama, uzaklaş",
      },
      "carets-from-axis-horizontal": {
        en: "Carets from axis horizontal, triangle, alignment",
        tr: "Yatay eksenden ayrılan üçgenler, hizalama, uzaklaş, aç",
      },
      "carets-from-axis-vertical": {
        en: "Carets from axis vertical, triangle, alignment",
        tr: "Dikey eksenden ayrılan üçgenler, hizalama, uzaklaş, aç",
      },
      "carets-to-axis-dashed-horizontal": {
        en: "Carets to axis dashed horizontal, alignment",
        tr: "Kesik yatayda birleşen üçgenler, eksen, hizalama, yaklaş",
      },
      "carets-to-axis-dashed-vertical": {
        en: "Carets to axis dashed vertical, alignment",
        tr: "Kesik dikeyde birleşen üçgenler, eksen, hizalama, yaklaş",
      },
      "carets-to-axis-horizontal": {
        en: "Carets to axis horizontal, triangle, alignment",
        tr: "Yatay eksende birleşen üçgenler, hizalama, yaklaş, daralt",
      },
      "carets-to-axis-vertical": {
        en: "Carets to axis vertical, triangle, alignment",
        tr: "Dikey eksende birleşen üçgenler, hizalama, yaklaş, daralt",
      },
      crop: { en: "Crop, photo, image", tr: "Kırp, fotoğraf, resim düzenle, kes" },
      crosshair: { en: "Crosshair, aim, target", tr: "Nişangah, hedef, nişan, odak, artı imleç" },
      "file-image": {
        en: "File image, image, graphics, photo, picture",
        tr: "Resim dosyası, görsel, fotoğraf, jpg, png",
      },
      film: {
        en: "Film, movie, video, reel, camera, cinema, entertainment",
        tr: "Film şeridi, sinema, video, dizi, makara",
      },
      flashlight: {
        en: "Flashlight, torch, light, beam, emergency, safety, tool, bright",
        tr: "El feneri, ışık, karanlık, kamp, acil durum",
      },
      "flashlight-off": {
        en: "Flashlight off",
        tr: "El feneri kapalı, ışık yok, fener kapalı, karanlık",
      },
      focus: {
        en: "Focus, camera, lens, photo, dashed",
        tr: "Odak, kamera, netleme, dikkat, hedef",
      },
      frame: {
        en: "Frame, logo, design, tool",
        tr: "Çerçeve, tasarım, tuval, kadraj, çizim alanı",
      },
      fullscreen: {
        en: "Fullscreen, zoom, preview, focus, camera, lens, image",
        tr: "Tam ekran, büyüt, yakınlaştır, ekranı kapla",
      },
      "gallery-horizontal": {
        en: "Gallery horizontal, carousel, pictures, images, scroll, swipe, album, portfolio",
        tr: "Yatay galeri, fotoğraflar, albüm, slayt, kaydır",
      },
      "gallery-horizontal-end": {
        en: "Gallery horizontal end, history, versions, backup, time machine",
        tr: "Yatay galeri, sonda, geçmiş, sürümler, yedek",
      },
      "gallery-thumbnails": {
        en: "Gallery thumbnails, carousel, pictures, images, album, portfolio, preview",
        tr: "Küçük resimli galeri, fotoğraflar, önizleme, albüm, portföy",
      },
      "gallery-vertical": {
        en: "Gallery vertical, carousel, pictures, images, scroll, swipe, album, portfolio",
        tr: "Dikey galeri, fotoğraflar, albüm, slayt, kaydır",
      },
      "gallery-vertical-end": {
        en: "Gallery vertical end, history, versions, backup, time machine",
        tr: "Dikey galeri, sonda, geçmiş, sürümler, yedek",
      },
      image: { en: "Image, picture, photo", tr: "Görsel, resim, fotoğraf, galeri, manzara" },
      "image-down": {
        en: "Image down, download, save, export",
        tr: "Görsel indir, resim kaydet, fotoğraf indirme",
      },
      "image-minus": { en: "Image minus", tr: "Görsel çıkar, resim sil, fotoğraf kaldır" },
      "image-off": { en: "Image off", tr: "Görsel kapalı, resim yok, fotoğraf gösterilmiyor" },
      "image-play": { en: "Image play, gif", tr: "Hareketli görsel, gif, animasyon, video, slayt" },
      "image-plus": { en: "Image plus", tr: "Görsel ekle, resim yükle, yeni fotoğraf" },
      "image-up": {
        en: "Image up, upload, import",
        tr: "Görsel yükle, resim gönder, fotoğraf yükleme",
      },
      "image-upscale": {
        en: "Image upscale, resize, sharpen, increase",
        tr: "Görsel büyüt, çözünürlük artır, boyutlandır, netleştir",
      },
      images: {
        en: "Images, picture, photo, multiple, copy, gallery, album, collection, slideshow, showcase",
        tr: "Görseller, fotoğraflar, galeri, albüm, resimler",
      },
      opacity: {
        en: "Opacity, opaque, transparency, visibility, fade, lens, glass, blur, filter, clear, mask, cover, gradient",
        tr: "Opaklık, saydamlık, şeffaflık, görünürlük, soluk",
      },
      palette: {
        en: "Palette, colors, colours, theme, scheme, paint, watercolor, watercolour, artist",
        tr: "Renk paleti, boya, sanat, resim, tema, tasarım",
      },
      proportions: {
        en: "Proportions, screens, sizes, rotate, rotation, adjust, aspect ratio, 16:9, widescreen, 4:3, resolution, responsive, mobile, desktop, dimensions, monitor, orientation, portrait, landscape",
        tr: "Oranlar, en boy oranı, ekran boyutu, çözünürlük",
      },
      ratio: {
        en: "Ratio, screens, sizes, rotate, rotation, adjust, aspect ratio, proportions, 16:9, widescreen, 4:3, resolution, responsive, mobile, desktop, dimensions, monitor, orientation, portrait, landscape",
        tr: "En boy oranı, ekran boyutu, çözünürlük, 16:9, döndür",
      },
      "rotate-ccw": {
        en: "Rotate ccw, arrow, left, counter-clockwise, restart, reload, rerun, refresh, backup, undo, replay, redo, retry, rewind, reverse",
        tr: "Sola döndür, geri al, yeniden başlat, sıfırla, tekrar",
      },
      "rotate-ccw-square": {
        en: "Rotate ccw square, rotate, image, 90, 45, degrees, °",
        tr: "Kareyi sola döndür, resmi çevir, ekran döndür, 90 derece",
      },
      "rotate-cw": {
        en: "Rotate cw, arrow, right, clockwise, refresh, reload, rerun, redo",
        tr: "Sağa döndür, yenile, tekrar, yeniden yükle",
      },
      "rotate-cw-square": {
        en: "Rotate cw square, rotate, image, 90, 45, degrees, °",
        tr: "Kareyi sağa döndür, resmi çevir, ekran döndür, 90 derece",
      },
      "scan-square": {
        en: "Scan square, scan, detect, recognition, object, viewfinder, capture, shape, scanner, overlay, crop, marker",
        tr: "Kare tara, nesne algılama, vizör, tarayıcı",
      },
      spotlight: {
        en: "Spotlight, winner, soapbox, stage, entertainment, drama, podium, actor, actress, singer, light, beam, play, theatre, show, focus, concert, performance, lens, leaderboard, follow spot, best, highlight",
        tr: "Sahne ışığı, spot, tiyatro, gösteri, öne çıkan",
      },
      "square-axis-dashed-horizontal": {
        en: "Square axis dashed horizontal, alignment, centerline",
        tr: "Kesik yatay eksenli kare, hizalama, orta çizgi, simetri",
      },
      "square-axis-dashed-vertical": {
        en: "Square axis dashed vertical, alignment, centerline",
        tr: "Kesik dikey eksenli kare, hizalama, orta çizgi, simetri",
      },
      "square-axis-horizontal": {
        en: "Square axis horizontal, alignment, centerline, split, divide",
        tr: "Yatay eksenli kare, hizalama, orta çizgi, böl",
      },
      "square-axis-vertical": {
        en: "Square axis vertical, alignment, centerline, split, divide",
        tr: "Dikey eksenli kare, hizalama, orta çizgi, böl",
      },
      "square-bookmark": {
        en: "Square bookmark, photo, book",
        tr: "Karede yer imi, albüm, kaydet, favori, ayraç",
      },
      "swatch-book": {
        en: "Swatch book, colors, colours, swatches, pantone, shades, tint, hue, saturation, brightness, theme, scheme, palette, samples, textile, carpet",
        tr: "Renk kartelası, boya, pantone, kumaş, tasarım, tema",
      },
      "switch-camera": {
        en: "Switch camera, photo, selfie, front, back",
        tr: "Kamerayı çevir, ön kamera, arka kamera, özçekim",
      },
      video: {
        en: "Video, camera, movie, film, recording, motion picture, camcorder, reel",
        tr: "Video, kamera, çekim, görüntülü görüşme, film",
      },
      "video-off": {
        en: "Video off",
        tr: "Video kapalı, kamera kapalı, görüntü yok, sesli görüşme",
      },
      videotape: {
        en: "Videotape, vhs, movie, film, recording, motion picture, showreel, cassette",
        tr: "Video kaset, vhs, film, nostalji, kayıt",
      },
      view: { en: "View, eye, look", tr: "Görünüm, göz, bak, önizleme, izle" },
      wallpaper: {
        en: "Wallpaper, background, texture, image, art, design, visual, decor, pattern, screen, cover, lock screen",
        tr: "Duvar kağıdı, arka plan, ekran görüntüsü, dekorasyon, desen",
      },
      "zap-off": { en: "Zap off", tr: "Üstü çizili şimşek, flaş kapalı, elektrik yok, enerji yok" },
    },
  },
  {
    id: "social",
    name: { en: "Social", tr: "Sosyal" },
    icons: {
      "badge-check": {
        en: "Badge check, premium, vip, exclusive, pro, guarantee, warranty",
        tr: "Onaylı rozet, doğrulanmış, garanti, onaylı hesap, premium, güvenilir",
      },
      "badge-minus": { en: "Badge minus", tr: "Eksili rozet, çıkar, azalt, kaldır" },
      "badge-plus": { en: "Badge plus", tr: "Artılı rozet, ekle, yeni, artır" },
      "badge-x": { en: "Badge x, lost", tr: "Çarpılı rozet, iptal, reddedildi, geçersiz, hata" },
      "book-heart": {
        en: "Book heart, diary, romance, journal, entry, entries, personal, private, secret, crush, emotion, feminine, girls, teens, teenager, therapy, therapeutic, therapist, planner, organizer, organiser, notes, notepad, stationery, sketchbook",
        tr: "Kalpli kitap, günlük, aşk romanı, anı, sevilen kitap",
      },
      "circle-fading-play": {
        en: "Circle fading play, short clips, shorts, reels, stories, video, highlights, social media, content, teaser, clip, short form, vertical video",
        tr: "Solan dairede oynat, hikaye, kısa video, reels, sosyal medya",
      },
      "external-link": {
        en: "External link, outbound, open, share, redirect",
        tr: "Dış bağlantı, link, yeni sekmede aç, paylaş, yönlendir",
      },
      "hand-heart": {
        en: "Hand heart, emotion",
        tr: "Kalp tutan el, bağış, yardım, gönüllü, sevgi, bakım",
      },
      hash: {
        en: "Hash, hashtag, number, pound",
        tr: "Diyez işareti, hashtag, etiket, numara, kare işareti",
      },
      "heart-minus": {
        en: "Heart minus, unlike, unfavorite, damage",
        tr: "Kalp çıkar, beğeniyi geri al, favoriden kaldır",
      },
      "heart-off": {
        en: "Heart off, unlike, dislike, hate, emotion",
        tr: "Üstü çizili kalp, beğenme, sevgisiz, favori değil",
      },
      "heart-plus": { en: "Heart plus, support", tr: "Kalp ekle, beğen, favoriye ekle, destek ol" },
      "heart-x": {
        en: "Heart x, unlike, unfavorite",
        tr: "Çarpılı kalp, beğeniyi sil, favoriden kaldır, ayrılık",
      },
      "playing-cards-fan": {
        en: "Playing cards fan, fan, spread, dealt, prompt, icebreaker, conversation",
        tr: "Yelpaze kartlar, iskambil, el, oyun, kağıt oyunu",
      },
      "qr-code": {
        en: "Qr code, barcode, scan, link, url, information, digital",
        tr: "Karekod, qr kod, tarama, menü, bağlantı",
      },
      "repeat-2": {
        en: "Repeat 2, retweet, repost, share, repeat",
        tr: "Yeniden paylaş, tekrar, repost, retweet, döngü",
      },
      rss: {
        en: "Rss, feed, subscribe, news, updates, notifications, content, blog, articles, broadcast, syndication, reader, channels, posts, publishing, digest, alert, following, inbox, newsletter, weblog, podcast",
        tr: "RSS akışı, haber, blog, abone ol, yayın",
      },
      share: { en: "Share, network, connections", tr: "Paylaş, gönder, dışa aktar, yay" },
      "share-2": { en: "Share 2", tr: "Bağlı noktalarla paylaş, sosyal medya, ağ, gönder" },
      "square-arrow-up-exit": {
        en: "Square arrow up exit, upload, share, external link, pop out, open in new window",
        tr: "Kareden yukarı çıkış, paylaş, yükle, dışarı, ok",
      },
      "square-arrow-up-right": {
        en: "Square arrow up right, sign, keyboard, button, share",
        tr: "Karede sağ yukarı ok, çapraz, paylaş, yön, düğme",
      },
      "square-arrow-up-right-exit": {
        en: "Square arrow up right exit, share, open, external, link, redirect",
        tr: "Kareden sağ yukarı çıkış, dış bağlantı, yeni sekmede aç, paylaş",
      },
      "star-half": { en: "Star half", tr: "Yarım yıldız, puan, değerlendirme, buçuk" },
      "star-off": {
        en: "Star off, dislike, unlike, remove, unrate",
        tr: "Üstü çizili yıldız, favori değil, puansız, önemsiz",
      },
      "sticky-note": {
        en: "Sticky note, post-it, comment, annotation, reaction, memo, reminder, todo, task, idea, brainstorm, document, page, paper, sheet, stationary, office",
        tr: "Yapışkan not, hatırlatma, not kağıdı, fikir, post-it",
      },
      "sticky-note-check": {
        en: "Sticky note check",
        tr: "Onaylı yapışkan not, not tamam, hatırlatma, yapıldı",
      },
      "sticky-note-minus": {
        en: "Sticky note minus",
        tr: "Yapışkan not çıkar, notu sil, kaldır, hatırlatma",
      },
      "sticky-note-off": {
        en: "Sticky note off, mute",
        tr: "Üstü çizili yapışkan not, not yok, notları gizle, hatırlatma kapalı",
      },
      "sticky-note-plus": {
        en: "Sticky note plus",
        tr: "Yapışkan not ekle, yeni not, hatırlatma ekle, fikir",
      },
      "sticky-note-x": {
        en: "Sticky note x",
        tr: "Çarpılı yapışkan not, notu sil, iptal, hatırlatma",
      },
      "sticky-notes": {
        en: "Sticky notes, post-it, annotation, memo, reminder, todo, tasks, ideas, brainstorm, documents, notes, multiple, collection, group, stack, clone, duplicate, copy",
        tr: "Yapışkan notlar, hatırlatmalar, fikirler, beyin fırtınası, post-it",
      },
      vote: {
        en: "Vote, poll, ballot, political, social, check, tick",
        tr: "Oy, seçim, sandık, anket, oylama",
      },
    },
  },
  {
    id: "design",
    name: { en: "Design", tr: "Tasarım" },
    icons: {
      "a-arrow-down": {
        en: "A arrow down, letter, font size, formatting, smaller",
        tr: "Harfi küçült, yazı boyutu, font, punto, küçük yazı",
      },
      "a-arrow-up": {
        en: "A arrow up, letter, font size, formatting, larger, bigger",
        tr: "Harfi büyüt, yazı boyutu, font, punto, büyük yazı",
      },
      "a-large-small": {
        en: "A large small, letter, font size, formatting",
        tr: "Büyük ve küçük harf, yazı boyutu, font, punto",
      },
      "axis-3d": {
        en: "Axis 3d, gizmo, coordinates, model",
        tr: "Üç boyutlu eksen, koordinat, model, tasarım, 3d",
      },
      "between-horizontal-end": {
        en: "Between horizontal end, insert, add, left, slot, squeeze, space, vertical, grid, table, rows, cells, excel, spreadsheet, accountancy, data, enter, entry, entries, blocks, rectangles, chevron",
        tr: "Satır arasına ekle, sağdan, araya yerleştir, tablo, düzen",
      },
      "between-horizontal-start": {
        en: "Between horizontal start, insert, add, right, slot, squeeze, space, vertical, grid, table, rows, cells, excel, spreadsheet, accountancy, data, enter, entry, entries, blocks, rectangles, chevron",
        tr: "Satır arasına ekle, soldan, araya yerleştir, tablo, düzen",
      },
      "between-vertical-end": {
        en: "Between vertical end, insert, add, top, slot, squeeze, space, grid, table, columns, cells, data, enter, entry, entries, blocks, rectangles, chevron",
        tr: "Sütun arasına ekle, alttan, araya yerleştir, tablo, düzen",
      },
      "between-vertical-start": {
        en: "Between vertical start, insert, add, bottom, slot, squeeze, space, grid, table, columns, cells, data, enter, entry, entries, blocks, rectangles, chevron",
        tr: "Sütun arasına ekle, üstten, araya yerleştir, tablo, düzen",
      },
      "bring-to-front": {
        en: "Bring to front, bring, send, move, over, forward, front, overlap, layer, order",
        tr: "Öne getir, katman, üste al, sıralama",
      },
      "circle-speed-lines": {
        en: "Circle speed lines, fast, quick, motion, movement, moving, velocity, animation, express, acceleration, rapid, swift, racing, momentum, motion blur",
        tr: "Hızlı giden daire, hız, hareket, ivme, top, acele",
      },
      "columns-2": {
        en: "Columns 2, lines, list, queue, preview, panel, parallel, series, split, vertical, horizontal, half, center, middle, even, sidebar, drawer, gutter, fold, reflow, typography, pagination, pages",
        tr: "İki sütun, düzen, bölme, yan yana",
      },
      "columns-2-plus-left": {
        en: "Columns 2 plus left, settings, customize, table, grid, adjust, configuration, layout",
        tr: "Sola sütun ekle, tablo, düzen, yeni sütun",
      },
      "columns-2-plus-right": {
        en: "Columns 2 plus right, settings, customize, table, grid, adjust, configuration, layout",
        tr: "Sağa sütun ekle, tablo, düzen, yeni sütun",
      },
      "columns-3": {
        en: "Columns 3, lines, list, queue, preview, parallel, series, split, vertical, horizontal, thirds, triple, center, middle, alignment, even, sidebars, drawers, gutters, fold, reflow, typography, pagination, pages",
        tr: "Üç sütun, düzen, bölme, pano, yan yana",
      },
      "columns-3-cog": {
        en: "Columns 3 cog, columns, customize, table, grid, adjust, panel, layout",
        tr: "Sütun ayarları, tablo, düzen, özelleştir",
      },
      "columns-4": {
        en: "Columns 4, lines, list, queue, preview, parallel, series, split, vertical, horizontal, thirds, triple, center, middle, alignment, even, sidebars, drawers, gutters, fold, reflow, typography, pagination, pages, prison, jail, bars, sentence, police, cops, cell, crime, criminal, justice, law, enforcement, grill",
        tr: "Dört sütun, düzen, bölme, yan yana",
      },
      component: {
        en: "Component, design, element, group, module, part, symbol",
        tr: "Bileşen, tasarım, parça, modül, öğe",
      },
      "gap-horizontal": {
        en: "Gap horizontal, gap, spacing, space, between, padding, margin, horizontal, auto layout, layout, distance, frame, distribute",
        tr: "Yatay boşluk, aralık, düzen, mesafe",
      },
      "gap-vertical": {
        en: "Gap vertical, gap, spacing, space, between, padding, margin, vertical, auto layout, layout, distance, frame, distribute",
        tr: "Dikey boşluk, aralık, düzen, mesafe",
      },
      "grid-2x2": {
        en: "Grid 2x2, table, rows, columns, blocks, plot, land, geometry, measure, size, width, height, distance, surface area, square meter, acre, window, skylight",
        tr: "İkiye iki ızgara, tablo, kare, bölme, pencere",
      },
      "grid-3x2": {
        en: "Grid 3x2, table, rows, columns, blocks, plot, land, geometry, measure, size, width, height, distance, surface area, square meter, acre, window",
        tr: "Üçe iki ızgara, tablo, kare, satır, sütun",
      },
      "grid-3x3": {
        en: "Grid 3x3, table, rows, columns",
        tr: "Üçe üç ızgara, tablo, kare, uygulamalar",
      },
      "grid-3x3-off": {
        en: "Grid 3x3 off, guides, snap, canvas, spreadsheet, cells, data table, diagram, overlay",
        tr: "Izgara kapalı, tablo yok, kılavuz çizgisi yok, düzen",
      },
      "grid-lines-horizontal": {
        en: "Grid lines horizontal, table, rows, borders, dividers, separators, spreadsheet, stripes, ruled",
        tr: "Yatay ızgara çizgileri, satır çizgisi, tablo, kenarlık",
      },
      "grid-lines-vertical": {
        en: "Grid lines vertical, table, columns, borders, dividers, separators, spreadsheet",
        tr: "Dikey ızgara çizgileri, sütun çizgisi, tablo, kenarlık",
      },
      group: {
        en: "Group, cubes, packages, parts, units, collection, cluster, gather, dashed",
        tr: "Gruplandır, bir araya getir, küme, topla, seçim",
      },
      "handle-bottom-right": {
        en: "Handle bottom right, mouse, grab, handle, move, drag, resize, corner",
        tr: "Sağ alt tutamaç, boyutlandır, köşe, sürükle",
      },
      "layer-arrow-down": {
        en: "Layer arrow down, move back, backward, lower, demote, step back, behind, reorder, arrange, layer, layers, stack, stacking, z-index, depth, graphics, design",
        tr: "Katmanı aşağı taşı, arkaya gönder, sıralama, düzen",
      },
      "layer-arrow-up": {
        en: "Layer arrow up, move forward, forward, raise, lift, promote, advance, step forward, reorder, arrange, stack, stacking, z-index, depth, graphics, design",
        tr: "Katmanı yukarı taşı, öne getir, sıralama, düzen",
      },
      layers: {
        en: "Layers, stack, pile, pages, sheets, paperwork, copies, copy",
        tr: "Katmanlar, yığın, üst üste, harita katmanı, seviye",
      },
      "layers-2": {
        en: "Layers 2, duplicate, double, shortcuts",
        tr: "İki katman, üst üste, çift, kopya",
      },
      "layers-arrow-down": {
        en: "Layers arrow down, send to back, send backward, back, background, bottom, bottommost, lower, demote, behind, reorder, arrange, stacking, z-index, depth, graphics, design",
        tr: "Katmanların altına gönder, en arkaya, sıralama, arka plan",
      },
      "layers-arrow-up": {
        en: "Layers arrow up, bring to front, bring forward, front, foreground, top, topmost, raise, lift, promote, reorder, arrange, stacking, z-index, depth, graphics, design",
        tr: "Katmanların üstüne getir, en öne, sıralama, ön plan",
      },
      "layers-minus": { en: "Layers minus, layers", tr: "Katman çıkar, katman sil, eksilt, düzen" },
      "layers-plus": {
        en: "Layers plus, layers, positive, upgrade",
        tr: "Katman ekle, yeni katman, üst üste, düzen",
      },
      "layout-arrow-down": {
        en: "Layout arrow down, layout, flex, flexbox, flex-direction, column, auto layout, arrange, order, flow, stack",
        tr: "Dikey yerleşim, alt alta, sütun, sıralama",
      },
      "layout-arrow-right": {
        en: "Layout arrow right, layout, flex, flexbox, flex-direction, row, auto layout, arrange, order, flow, stack",
        tr: "Yatay yerleşim, yan yana, satır, sıralama",
      },
      "layout-dashboard": {
        en: "Layout dashboard, masonry, brick",
        tr: "Gösterge paneli, pano, özet, genel bakış, düzen",
      },
      "layout-freeform": {
        en: "Layout freeform, layout, freeform, free, absolute, position, auto layout, unaligned, scattered, arrange, blocks, canvas, frame",
        tr: "Serbest yerleşim, dağınık, bloklar, düzen",
      },
      "layout-grid": {
        en: "Layout grid, app, home, start, apps, menu, block, applications, collection, dashboard, overview, tiles, grid, matrix, launcher, widgets, ui, circles, shortcuts",
        tr: "Izgara düzeni, uygulamalar, menü, kutucuklar, görünüm",
      },
      "layout-grid-circles": {
        en: "Layout grid circles, dot matrix, dots",
        tr: "Dairelerden ızgara, nokta düzeni, uygulamalar, menü",
      },
      "layout-grid-plus": {
        en: "Layout grid plus, structure, rows, columns, expand, interface, design, section, widget, tile",
        tr: "Izgara düzenine ekle, bölüm ekle, araç ekle, kutucuk",
      },
      "layout-list": {
        en: "Layout list, todo, tasks, items, pending, image, photo",
        tr: "Liste düzeni, görünüm, maddeler, görevler",
      },
      "layout-panel-left": {
        en: "Layout panel left, app, home, start, grid",
        tr: "Sol panelli düzen, sayfa düzeni, bölüm, pencere",
      },
      "line-style": {
        en: "Line style, style, dashed, border",
        tr: "Çizgi stili, kesik çizgi, kenarlık, biçim",
      },
      margin: {
        en: "Margin, design, style, padding, spacing, gap, outer spacing, box model, whitespace, space, offset, alignment, position, layout, css, ui",
        tr: "Dış boşluk, kenar boşluğu, sayfa düzeni, aralık",
      },
      "margin-bottom": { en: "Margin bottom", tr: "Alt dış boşluk, kenar boşluğu, sayfa düzeni" },
      "margin-horizontal": {
        en: "Margin horizontal",
        tr: "Yatay dış boşluk, kenar boşluğu, sayfa düzeni",
      },
      "margin-left": {
        en: "Margin left, indent",
        tr: "Sol dış boşluk, kenar boşluğu, girinti, sayfa düzeni",
      },
      "margin-right": { en: "Margin right", tr: "Sağ dış boşluk, kenar boşluğu, sayfa düzeni" },
      "margin-top": { en: "Margin top", tr: "Üst dış boşluk, kenar boşluğu, sayfa düzeni" },
      "margin-vertical": {
        en: "Margin vertical",
        tr: "Dikey dış boşluk, kenar boşluğu, sayfa düzeni",
      },
      maximize: {
        en: "Maximize, fullscreen, dashed",
        tr: "Ekranı kapla, tam ekran, büyüt, genişlet",
      },
      "maximize-2": {
        en: "Maximize 2, arrows",
        tr: "Oklarla büyüt, tam ekran, genişlet, ekranı kapla",
      },
      minimize: {
        en: "Minimize, exit fullscreen, close, shrink",
        tr: "Tam ekrandan çık, küçült, daralt, simge durumu",
      },
      "minimize-2": {
        en: "Minimize 2, arrows",
        tr: "Oklarla küçült, daralt, tam ekrandan çık, kapat",
      },
      "move-3d": {
        en: "Move 3d, axis, gizmo, coordinates, transform, translate",
        tr: "Üç boyutta taşı, eksen, koordinat, model, 3d",
      },
      "panels-top-left": {
        en: "Panels top left, menu bar, sidebar, primary, drawers, window, webpage, projects, overview",
        tr: "Üst ve sol paneller, düzen, web sayfası, pencere",
      },
      "rotate-3d": {
        en: "Rotate 3d, gizmo, transform, orientation, orbit, axis",
        tr: "Üç boyutlu döndür, model, eksen, 3d, çevir",
      },
      "rows-2": {
        en: "Rows 2, lines, list, queue, preview, panel, paragraphs, parallel, series, split, vertical, horizontal, half, center, middle, even, drawer",
        tr: "İki satır, düzen, bölme, alt alta",
      },
      "rows-2-plus-bottom": {
        en: "Rows 2 plus bottom",
        tr: "Alta satır ekle, tablo, düzen, yeni satır",
      },
      "rows-2-plus-top": { en: "Rows 2 plus top", tr: "Üste satır ekle, tablo, düzen, yeni satır" },
      "rows-3": {
        en: "Rows 3, lines, list, queue, preview, paragraphs, parallel, series, split, vertical, horizontal, half, center, middle, even, drawers",
        tr: "Üç satır, düzen, bölme, alt alta",
      },
      "rows-4": {
        en: "Rows 4, lines, list, queue, preview, paragraphs, parallel, series, split, vertical, horizontal, half, center, middle, even, drawers, grill",
        tr: "Dört satır, düzen, bölme, alt alta",
      },
      "scale-3d": {
        en: "Scale 3d, gizmo, transform, size, axis",
        tr: "Üç boyutlu ölçekle, boyutlandır, eksen, model, 3d",
      },
      scaling: { en: "Scaling, scale, resize, design", tr: "Ölçekle, boyutlandır, büyüt, küçült" },
      "send-to-back": {
        en: "Send to back, bring, send, move, under, back, backwards, overlap, layer, order",
        tr: "Arkaya gönder, katman, alta al, sıralama",
      },
      slice: {
        en: "Slice, cutter, scalpel, knife",
        tr: "Bıçak ağzı, kesici, dilimle, neşter, kes",
      },
      spline: { en: "Spline, pen, tool, draw", tr: "Eğri çizgi, çizim aracı, vektör, tasarım" },
      "square-dashed-plus": {
        en: "Square dashed plus, select, placeholder, frame, empty",
        tr: "Kesik karede artı, boş yere ekle, yeni, yer tutucu",
      },
      "square-dashed-top-solid": {
        en: "Square dashed top solid, border, width, layout, style, design, rectangle, aspect ratio, 1:1",
        tr: "Üstü düz kesik kare, üst kenarlık, stil, düzen",
      },
      "square-dashed-x": {
        en: "Square dashed x, deselect, unselect, select, border, width, layout, style, design, rectangle, aspect ratio, 1:1",
        tr: "Çarpılı kesik kare, seçimi kaldır, iptal, temizle",
      },
      "square-dashed-x-corner": {
        en: "Square dashed x corner",
        tr: "Köşesi çarpılı kesik kare, seçimi kaldır, iptal, temizle",
      },
      "square-dimensions": {
        en: "Square dimensions, ratio, size, width, height, resize, scale, frame, proportions, aspect, bounds, measurements, canvas",
        tr: "Kare ölçüleri, boyut, genişlik, yükseklik, metrekare",
      },
      "square-padding": {
        en: "Square padding, padding, design, style, margin, spacing, gap, inner spacing, box model, whitespace, space, offset, alignment, position, layout, css, ui",
        tr: "İç boşluk, dolgu, sayfa düzeni, aralık",
      },
      "square-padding-bottom": {
        en: "Square padding bottom",
        tr: "Alt iç boşluk, dolgu, sayfa düzeni",
      },
      "square-padding-horizontal": {
        en: "Square padding horizontal",
        tr: "Yatay iç boşluk, dolgu, sayfa düzeni",
      },
      "square-padding-left": {
        en: "Square padding left, indent",
        tr: "Sol iç boşluk, dolgu, girinti, sayfa düzeni",
      },
      "square-padding-right": {
        en: "Square padding right",
        tr: "Sağ iç boşluk, dolgu, sayfa düzeni",
      },
      "square-padding-top": { en: "Square padding top", tr: "Üst iç boşluk, dolgu, sayfa düzeni" },
      "square-padding-vertical": {
        en: "Square padding vertical",
        tr: "Dikey iç boşluk, dolgu, sayfa düzeni",
      },
      "square-round-corner": {
        en: "Square round corner, border, radius, style, design, corner, layout, round, rounded",
        tr: "Köşesi yuvarlak kare, köşe yuvarlama, kenarlık, tasarım",
      },
      "squares-exclude": {
        en: "Squares exclude, square, pathfinder, path, exclude, invert, xor, shape, vector",
        tr: "Karelerin kesişimini çıkar, şekil, vektör, çizim",
      },
      "squares-intersect": {
        en: "Squares intersect, square, pathfinder, path, intersect, shape, include, vector",
        tr: "Karelerin kesişimi, ortak alan, şekil, vektör",
      },
      "squares-subtract": {
        en: "Squares subtract, square, pathfinder, path, minus, subtract, subtraction, shape, front, vector",
        tr: "Kareyi kareden çıkar, şekil, vektör, eksilt",
      },
      "squares-unite": {
        en: "Squares unite, square, pathfinder, path, unite, union, shape, merge, vector",
        tr: "Kareleri birleştir, şekil, vektör, bütünleştir",
      },
      "stroke-width": {
        en: "Stroke width, line, thickness, weight, outline, brush size, pen size, drawing, editor, vector graphics",
        tr: "Çizgi kalınlığı, kalem kalınlığı, çizim, kontur",
      },
    },
  },
  {
    id: "emoji",
    name: { en: "Emoji", tr: "Emoji" },
    icons: {
      balloon: {
        en: "Balloon, party, festival, congratulations, celebration, decoration, colorful, floating, fun, birthday, event, entertainment",
        tr: "Balon, parti, doğum günü, kutlama, eğlence, süs",
      },
      "biceps-flexed": {
        en: "Biceps flexed, arm, muscle, strong, working out, athletic, toned, muscular, forelimb, curled",
        tr: "Kaslı kol, güç, spor, pazı, egzersiz, kuvvet, vücut geliştirme",
      },
      "face-angry": {
        en: "Face angry, anger, rage, fury, resentment, irritation, disgust",
        tr: "Kızgın yüz, sinirli, öfke, şikayet, memnuniyetsiz",
      },
      "face-expressionless": {
        en: "Face expressionless, nuisance, annoyed, annoyance, frustration",
        tr: "İfadesiz yüz, bıkkın, tepkisiz, sıkılmış, duygu",
      },
      "face-grinning": {
        en: "Face grinning, happy, happiness, good, laugh, broad smile, pleasure, good cheer, humour, funny",
        tr: "Sırıtan yüz, mutlu, gülmek, sevinç, neşe, komik",
      },
      "face-neutral": {
        en: "Face neutral, neutral, meh, blank stare, social masking, irritation, concern, deadpan",
        tr: "Nötr yüz, kararsız, idare eder, ortalama, duygu",
      },
      "face-slightly-frowning": {
        en: "Face slightly frowning, bad, sadness, concern, disappointment",
        tr: "Üzgün yüz, mutsuz, keder, hayal kırıklığı, kötü",
      },
      "face-slightly-smiling": {
        en: "Face slightly smiling, smile, happy, happiness, good, positive, friendly, patronizing, passive aggressive, ironic",
        tr: "Gülümseyen yüz, mutlu, memnun, iyi, dostça, gülücük",
      },
      "face-slightly-smiling-plus": {
        en: "Face slightly smiling plus, react",
        tr: "Gülümseyen yüz ekle, tepki ver, ifade ekle, duygu",
      },
      "hand-fist": {
        en: "Hand fist, clench, strength, power, unity, solidarity, rebellion, victory, triumph, support, fight, combat, brawl",
        tr: "Yumruk, güç, mücadele, dayanışma, zafer",
      },
      "hand-helping": {
        en: "Hand helping, agreement, help, proposal, charity, begging, terms",
        tr: "Yardım eli, destek, bağış, uzatılan el, hizmet",
      },
      "hand-metal": { en: "Hand metal, rock", tr: "Rock işareti, metal, konser, müzik, el" },
      "hands-folded": {
        en: "Hands folded, prayer, namaste, anjali mudra, blessing, worship, spiritual, religious, please, thanks, thank you, gratitude, greeting, respect, begging, faith, meditation, mindfulness",
        tr: "Kavuşmuş eller, dua, teşekkür, lütfen, rica, namaste",
      },
      heart: {
        en: "Heart, emotion, suit, playing, cards",
        tr: "Kalp, sevgi, aşk, beğen, favori, kupa",
      },
      "heart-crack": {
        en: "Heart crack, heartbreak, sadness, emotion",
        tr: "Kırık kalp, ayrılık, üzüntü, aşk acısı",
      },
      "heart-handshake": {
        en: "Heart handshake, agreement, charity, help, deal, terms, emotion, together, handshake, insurance",
        tr: "Kalpli el sıkışma, yardımlaşma, bağış, gönüllü, dostluk, sigorta",
      },
      "party-popper": {
        en: "Party popper, emoji, congratulations, celebration, party, tada, excitement, exciting, excites, confetti, welcome",
        tr: "Konfeti, kutlama, parti, tebrikler, eğlence, doğum günü",
      },
      ribbon: {
        en: "Ribbon, awareness, strip, band, tape, strap, cordon",
        tr: "Farkındalık kurdelesi, kurdele, bağış, kampanya, destek",
      },
      star: { en: "Star", tr: "Yıldız, favori, puan, beğeni, önemli" },
      "star-check": { en: "Star check", tr: "Onaylı yıldız, favoriye eklendi, puanlandı, tamam" },
      "star-minus": { en: "Star minus, deselect", tr: "Yıldız çıkar, favoriden kaldır, puan düş" },
      "star-plus": { en: "Star plus, join", tr: "Yıldız ekle, favoriye ekle, puan ver" },
      "star-x": {
        en: "Star x, mark, symbol, shape, vector, design, graphic",
        tr: "Çarpılı yıldız, favoriyi sil, puan iptali",
      },
      sticker: {
        en: "Sticker, reaction, emotion, smile, happy, feedback",
        tr: "Çıkartma, sticker, gülümseme, etiket, eğlence",
      },
      "thumbs-down": {
        en: "Thumbs down, dislike, bad, emotion",
        tr: "Beğenmedim, olumsuz, kötü, aşağı başparmak, hayır",
      },
      "thumbs-up": {
        en: "Thumbs up, like, good, emotion, recommend, recommendation",
        tr: "Beğendim, olumlu, iyi, tamam, başparmak, tavsiye",
      },
      "zodiac-aquarius": {
        en: "Zodiac aquarius, water bearer, waves, innovation, air, future, astrology, star sign, horoscope, constellation, celestial",
        tr: "Kova burcu, astroloji, burçlar, yıldız falı, ocak, şubat",
      },
      "zodiac-aries": {
        en: "Zodiac aries, ram, horns, fire, energy, initiative, astrology, star sign, horoscope, constellation, celestial",
        tr: "Koç burcu, astroloji, burçlar, yıldız falı, mart, nisan",
      },
      "zodiac-cancer": {
        en: "Zodiac cancer, crab, shell, protection, water, intuition, astrology, star sign, horoscope, constellation, celestial",
        tr: "Yengeç burcu, astroloji, burçlar, yıldız falı, haziran, temmuz",
      },
      "zodiac-capricorn": {
        en: "Zodiac capricorn, goat, mountain, ambition, earth, discipline, astrology, star sign, horoscope, constellation, celestial",
        tr: "Oğlak burcu, astroloji, burçlar, yıldız falı, aralık, ocak",
      },
      "zodiac-gemini": {
        en: "Zodiac gemini, twins, duality, communication, air, adaptability, astrology, star sign, horoscope, constellation, celestial",
        tr: "İkizler burcu, astroloji, burçlar, yıldız falı, mayıs, haziran",
      },
      "zodiac-leo": {
        en: "Zodiac leo, lion, crown, leadership, fire, confidence, astrology, star sign, horoscope, constellation, celestial",
        tr: "Aslan burcu, astroloji, burçlar, yıldız falı, temmuz, ağustos",
      },
      "zodiac-libra": {
        en: "Zodiac libra, scales, balance, justice, air, harmony, astrology, star sign, horoscope, constellation, celestial",
        tr: "Terazi burcu, astroloji, burçlar, yıldız falı, eylül, ekim",
      },
      "zodiac-ophiuchus": {
        en: "Zodiac ophiuchus, serpent, snake holder, healing, knowledge, astronomy, astrology, star sign, horoscope, constellation, celestial",
        tr: "Yılancı burcu, astroloji, burçlar, takımyıldız, on üçüncü burç",
      },
      "zodiac-pisces": {
        en: "Zodiac pisces, fish, duality, water, dreams, empathy, astrology, star sign, horoscope, constellation, celestial",
        tr: "Balık burcu, astroloji, burçlar, yıldız falı, şubat, mart",
      },
      "zodiac-sagittarius": {
        en: "Zodiac sagittarius, archer, arrow, exploration, fire, philosophy, astrology, star sign, horoscope, constellation, celestial",
        tr: "Yay burcu, astroloji, burçlar, yıldız falı, kasım, aralık",
      },
      "zodiac-scorpio": {
        en: "Zodiac scorpio, scorpion, stinger, intensity, water, transformation, astrology, star sign, horoscope, constellation, celestial",
        tr: "Akrep burcu, astroloji, burçlar, yıldız falı, ekim, kasım",
      },
      "zodiac-taurus": {
        en: "Zodiac taurus, bull, strength, stability, earth, endurance, astrology, star sign, horoscope, constellation, celestial",
        tr: "Boğa burcu, astroloji, burçlar, yıldız falı, nisan, mayıs",
      },
      "zodiac-virgo": {
        en: "Zodiac virgo, virgin, maiden, harvest, precision, earth, analysis, astrology, star sign, horoscope, constellation, celestial",
        tr: "Başak burcu, astroloji, burçlar, yıldız falı, ağustos, eylül",
      },
    },
  },
  {
    id: "navigation",
    name: { en: "Navigation & places", tr: "Navigasyon ve yerler" },
    icons: {
      earth: {
        en: "Earth, world, browser, language, translate, globe, www, http, https, website",
        tr: "Yerküre, dünya, gezegen, internet, çevre, web sitesi",
      },
      "flag-triangle-left": {
        en: "Flag triangle left, report, timeline, marker, pin",
        tr: "Sola üçgen bayrak, flama, işaret, hedef, parkur",
      },
      "flag-triangle-right": {
        en: "Flag triangle right, report, timeline, marker, pin",
        tr: "Sağa üçgen bayrak, flama, işaret, hedef, parkur",
      },
      footprints: {
        en: "Footprints, steps, walking, foot, feet, trail, shoe",
        tr: "Ayak izleri, adım, yürüyüş, iz, ayakkabı",
      },
      "git-commit-horizontal": {
        en: "Git commit horizontal, code, version control, waypoint, stop, station",
        tr: "Yatay commit, yazılım, sürüm, kayıt, git",
      },
      "git-commit-vertical": {
        en: "Git commit vertical, code, version control, waypoint, stop, station",
        tr: "Dikey commit, yazılım, sürüm, kayıt, git",
      },
      "line-dot-bottom-vertical": {
        en: "Line dot bottom vertical, code, version, control, station, waypoint, start, first",
        tr: "Altı noktalı dikey çizgi, başlangıç, zaman çizelgesi, durak",
      },
      "line-dot-left-horizontal": {
        en: "Line dot left horizontal, line, left, shape, symbol, navigation, arrow, pointer, code, version control, waypoint, stop, start, first, station",
        tr: "Solu noktalı yatay çizgi, başlangıç, durak, zaman çizelgesi",
      },
      "line-dot-right-horizontal": {
        en: "Line dot right horizontal, code, version control, waypoint, stop, station, last, end",
        tr: "Sağı noktalı yatay çizgi, bitiş, durak, zaman çizelgesi",
      },
      "line-dot-top-vertical": {
        en: "Line dot top vertical, arrow, pointer, direction, indicator, code, version, control, waypoint, stop, station, last, end",
        tr: "Üstü noktalı dikey çizgi, bitiş, durak, zaman çizelgesi",
      },
      locate: {
        en: "Locate, map, gps, location, cross",
        tr: "Konum bul, harita, gps, neredeyim, yer",
      },
      "locate-fixed": { en: "Locate fixed", tr: "Sabit konum, harita, gps, buradayım, yer" },
      "locate-off": { en: "Locate off", tr: "Konum kapalı, gps kapalı, konum izni yok, harita" },
      milestone: {
        en: "Milestone, signpost, direction, right, east, forward, version control, waypoint",
        tr: "Yön tabelası, kilometre taşı, aşama, dönüm noktası, yol",
      },
      navigation: {
        en: "Navigation, location, travel",
        tr: "Eğik yön oku, navigasyon, konum, yol tarifi, seyahat",
      },
      "navigation-off": {
        en: "Navigation off",
        tr: "Eğik yön oku kapalı, navigasyon kapalı, konum yok, yol tarifi",
      },
      "navigation-vertical": {
        en: "Navigation vertical",
        tr: "Dik yön oku, navigasyon, kuzey, yol tarifi, konum",
      },
      "navigation-vertical-off": {
        en: "Navigation vertical off",
        tr: "Dik yön oku kapalı, navigasyon kapalı, konum yok, yol tarifi",
      },
      pin: { en: "Pin, save, map, lock, fix", tr: "Raptiye, sabitle, iğnele, önemli, tuttur" },
      "pin-off": {
        en: "Pin off, unpin, unlock, unfix, unsave, remove",
        tr: "Üstü çizili raptiye, sabitlemeyi kaldır, çöz, serbest bırak",
      },
      signpost: {
        en: "Signpost, navigation, direction, arrow, wayfinding, guide, location, pointer, route, indicator, marker, bidirectional, left, right, east, west, milestone, checkpoint",
        tr: "Tabela, yön, yol, rehber, işaret levhası",
      },
      "signpost-big": {
        en: "Signpost big",
        tr: "Çift yönlü tabela, yön, yol ayrımı, rehber, karar",
      },
      "square-chevrons-down": {
        en: "Square chevrons down, bottom, descend, page, page down, scroll, jump, south, caret, button, keyboard, skip, end, last page, latest, feed, chat, pagination, fast, media, menu, panel, double-arrow, outlined, border, seek, rewind, controls, fast-forward",
        tr: "Karede çift aşağı ok, en alta, sayfa aşağı, kaydır",
      },
      "square-chevrons-left": {
        en: "Square chevrons left, previous, back, rewind, backward, first, beginning, start, west, music, caret, button, keyboard, menu, panel, pagination, skip, skip-back, seek-back, media-controls, player, playlist, track, chapter, jump, timeline, controls, seek, media",
        tr: "Karede çift sol ok, geri sar, başa dön, ilk sayfa",
      },
      "square-chevrons-right": {
        en: "Square chevrons right, next, forward, skip, fast forward, last, end, east, music, caret, button, keyboard, menu, panel, pagination, jump, seek, seek forward, player control, chapter, track, timeline, navigation control, double arrow, media controls, toolbar, keyboard shortcut, skip-to-end, end-of-list",
        tr: "Karede çift sağ ok, ileri sar, sona git, son sayfa",
      },
      "square-chevrons-up": {
        en: "Square chevrons up, top, ascend, page, page up, back to top, scroll, jump, north, caret, button, keyboard, skip, pagination, first page, fast, fast scroll, rewind, jump to start, floating action button, anchor, mac, control, ctrl, menu, panel, timeline, start, first, return, double arrow, seek, playlist, floating action",
        tr: "Karede çift yukarı ok, en üste, sayfa yukarı, kaydır",
      },
      tombstone: {
        en: "Tombstone, grave, gravestone, headstone, cemetery, graveyard, death, memorial, funeral, halloween, rip, obituary, deceased, epitaph, mourning, bereavement, condolence, deprecated, retired, archived, decommissioned",
        tr: "Mezar taşı, mezarlık, ölüm, cenaze, anma",
      },
    },
  },
  {
    id: "accessibility",
    name: { en: "Accessibility", tr: "Erişilebilirlik" },
    icons: {
      ad: {
        en: "Ad, advert, affiliate, brand, campaign, commercial, marketing, monetize, paid, partner, promo, sponsor, audio description, video description, described video, visual description",
        tr: "Reklam, ilan, tanıtım, pazarlama, kampanya, sponsor",
      },
      "badge-info": { en: "Badge info, help", tr: "Bilgi rozeti, yardım, bilgi, açıklama" },
      "badge-question-mark": {
        en: "Badge question mark",
        tr: "Soru işaretli rozet, yardım, soru, destek",
      },
      captions: {
        en: "Captions, closed captions, subtitles, subhead, transcription, transcribe, dialogue, accessibility",
        tr: "Altyazı, film, çeviri, erişilebilirlik, metin dökümü",
      },
      "captions-off": { en: "Captions off", tr: "Altyazı kapalı, yazısız, çeviri yok, film" },
      "circle-question-mark": {
        en: "Circle question mark",
        tr: "Dairede soru işareti, yardım, soru, destek, bilinmeyen",
      },
      "closed-caption": {
        en: "Closed caption, tv, movie, video, closed captions, subtitles, subhead, transcription, transcribe, dialogue, accessibility",
        tr: "CC altyazı, film, televizyon, erişilebilirlik, işitme engelli",
      },
      contrast: {
        en: "Contrast, display, accessibility",
        tr: "Karşıtlık, kontrast, ekran ayarı, parlaklık, görünüm",
      },
      ear: {
        en: "Ear, hearing, noise, audio, accessibility",
        tr: "Kulak, duyma, dinleme, ses, işitme",
      },
      "ear-off": {
        en: "Ear off, hard of hearing, hearing loss, deafness, silence",
        tr: "Üstü çizili kulak, işitme engelli, duyma kaybı, sessizlik",
      },
      eclipse: {
        en: "Eclipse, lunar, solar, crescent moon, sun, earth, day, night, planet, space, mode, dark, light, toggle, switch, color, css, styles, display, accessibility, contrast, brightness, blend, shade",
        tr: "Tutulma, güneş tutulması, ay tutulması, uzay, karanlık mod",
      },
      elevator: {
        en: "Elevator, building, doors, floor, lift, lobby, shaft, transportation",
        tr: "Asansör, kat, bina, lobi, apartman",
      },
      eye: {
        en: "Eye, view, watch, see, show, expose, reveal, display, visible, visibility, vision, preview, read, eyes",
        tr: "Göz, gör, izle, görünür, bakış, önizleme",
      },
      "eye-closed": {
        en: "Eye closed, hide, conceal, mask, hidden",
        tr: "Kapalı göz, gizle, uyku, saklı, görünmez",
      },
      "eye-dashed": {
        en: "Eye dashed, hide, conceal, mask, hidden, invisible",
        tr: "Kesik çizgili göz, yarı görünür, gizli, saklı",
      },
      "eye-off": {
        en: "Eye off, conceal, mask",
        tr: "Üstü çizili göz, gizle, gösterme, şifreyi gizle, görünmez",
      },
      glasses: { en: "Glasses, spectacles", tr: "Gözlük, optik, okuma, göz, numaralı gözlük" },
      info: {
        en: "Info, about, advice, clue, details, help, hint, indicator, information, knowledge, notice, status, support, tooltip",
        tr: "Bilgi, hakkında, yardım, açıklama, ayrıntı",
      },
      "life-buoy": {
        en: "Life buoy, preserver, life belt, lifesaver, help, rescue, ship, ring, raft, inflatable, wheel, donut, customer service, customer support, helpdesk",
        tr: "Can simidi, yardım, destek, kurtarma, deniz, güvenlik",
      },
      moon: { en: "Moon, dark, night", tr: "Ay, gece, karanlık mod, uyku, hilal" },
      "moon-star": { en: "Moon star, star", tr: "Ay ve yıldız, gece, uyku, ramazan, hilal" },
      mouth: {
        en: "Mouth, speech, voice, talk, speaking, taste, tasting, flavor, palate, tongue, gustatory, oral, dental, expression, communication, accessibility",
        tr: "Ağız, konuşma, dudak, tat, diş, ses",
      },
      "mouth-off": {
        en: "Mouth off, mute, silence, speechless, taste loss, flavor loss, ageusia, tasteless",
        tr: "Üstü çizili ağız, sessiz, konuşma yok, sus, tat kaybı",
      },
      "scan-search": {
        en: "Scan search, preview, expand, fullscreen, gallery, image",
        tr: "Taramada ara, büyüteç, görselde ara, önizleme",
      },
      speech: {
        en: "Speech, disability, disabled, dda, human, accessibility, people, sound",
        tr: "Konuşan kişi, konuşma, ses, seslendirme, anlatım",
      },
      "sun-dim": {
        en: "Sun dim, brightness, dim, low, brightness low",
        tr: "Sönük güneş, düşük parlaklık, ekran ışığı, loş",
      },
      "sun-medium": {
        en: "Sun medium, brightness, medium",
        tr: "Orta parlak güneş, orta parlaklık, ekran ışığı, hava durumu",
      },
      "sun-moon": {
        en: "Sun moon, dark, moon, sun, theme, auto theme, system theme, appearance",
        tr: "Güneş ve ay, gece gündüz, otomatik tema, karanlık mod",
      },
      "zoom-in": {
        en: "Zoom in, magnifying glass",
        tr: "Yakınlaştır, büyüteç, büyüt, zoom, detay",
      },
      "zoom-out": {
        en: "Zoom out, magnifying glass",
        tr: "Uzaklaştır, büyüteç, küçült, zoom, genel görünüm",
      },
    },
  },
  {
    id: "text",
    name: { en: "Text formatting", tr: "Metin biçimlendirme" },
    icons: {
      asterism: {
        en: "Asterism, asterisk, fediverse, activitypub, symbol, typography, social, decentralized, federation, stars, three, ornament, punctuation, divider",
        tr: "Üçlü yıldız işareti, asterizm, tipografi, sembol, bölüm ayracı",
      },
      baseline: {
        en: "Baseline, format, color",
        tr: "Yazı rengi, metin rengi, biçim, altı çizgili a, format",
      },
      "case-sensitive": {
        en: "Case sensitive, letters, characters",
        tr: "Büyük küçük harf duyarlı, yazı, metin, arama ayarı",
      },
      clipboard: { en: "Clipboard, copy, paste", tr: "Pano, kopyala, yapıştır, not altlığı, form" },
      "clipboard-check": {
        en: "Clipboard check, copied, pasted, result, checklist",
        tr: "Onaylı pano, kontrol listesi, tamamlandı, görev bitti, denetim",
      },
      "clipboard-copy": { en: "Clipboard copy", tr: "Panoya kopyala, çoğalt, metin al, kopya" },
      "clipboard-list": {
        en: "Clipboard list, tasks, checklist",
        tr: "Listeli pano, yapılacaklar, görevler, kontrol listesi, anket",
      },
      "clipboard-minus": {
        en: "Clipboard minus, document, medical, report, doctor",
        tr: "Panodan çıkar, tıbbi rapor, belge, doktor, eksilt",
      },
      "clipboard-paste": { en: "Clipboard paste", tr: "Panodan yapıştır, ekle, metin, aktar" },
      "clipboard-pen": {
        en: "Clipboard pen, signature",
        tr: "Kalemli pano, imza, form doldur, sözleşme, not al",
      },
      "clipboard-pen-line": {
        en: "Clipboard pen line",
        tr: "Çizgili ve kalemli pano, form doldur, imza, başvuru, not al",
      },
      "clipboard-type": { en: "Clipboard type, format", tr: "Yazılı pano, metin, biçim, düz yazı" },
      "clipboard-x": {
        en: "Clipboard x",
        tr: "Çarpılı pano, iptal, başarısız, reddedildi, görev iptali",
      },
      copy: { en: "Copy, clone, duplicate, multiple", tr: "Kopyala, çoğalt, kopya, aynısı" },
      "copy-minus": {
        en: "Copy minus, collapse",
        tr: "Eksili kopya, tümünü daralt, kopya çıkar, kapat",
      },
      "copy-plus": { en: "Copy plus, expand", tr: "Artılı kopya, çoğalt, yeni kopya, tümünü aç" },
      "copy-slash": {
        en: "Copy slash, no, stop, error, divide, division, split, or",
        tr: "Eğik çizgili kopya, kopyalama yok, bölme, yasak",
      },
      copyleft: {
        en: "Copyleft, licence",
        tr: "Copyleft işareti, özgür lisans, açık kaynak, telif",
      },
      "creative-commons": {
        en: "Creative commons, licence, license",
        tr: "Creative Commons, lisans, telif, açık içerik, paylaşım",
      },
      languages: { en: "Languages, translate", tr: "Diller, çeviri, tercüme, yabancı dil, alfabe" },
      "letter-spacing": {
        en: "Letter spacing, tracking, kerning, design, lettering, letters, characters, formatting",
        tr: "Harf aralığı, yazı, tipografi, boşluk, metin",
      },
      ligature: {
        en: "Ligature, alternates, alternatives",
        tr: "Bitişik harf, tipografi, yazı tipi, fi, metin",
      },
      "line-height": {
        en: "Line height, leading, letters, characters, spacing, paragraph, formatting, editor, readability, typesetting",
        tr: "Satır aralığı, paragraf, metin, boşluk, tipografi",
      },
      link: {
        en: "Link, chain, url, www, http, https, website, hyperlink, web address",
        tr: "Bağlantı, link, zincir, web adresi, url, internet",
      },
      "link-broken": {
        en: "Link broken, unlink, unchain",
        tr: "Kopuk bağlantı, kırık link, zincir, bağlantıyı kopar",
      },
      "link-horizontal": { en: "Link horizontal", tr: "Yatay bağlantı, link, zincir, web adresi" },
      "link-horizontal-broken": {
        en: "Link horizontal broken",
        tr: "Kopuk yatay bağlantı, kırık link, zincir, bağlantıyı kopar",
      },
      "link-horizontal-off": {
        en: "Link horizontal off",
        tr: "Yatay bağlantı kapalı, bağlantıyı kaldır, link yok, zincir",
      },
      "link-interlocked": {
        en: "Link interlocked",
        tr: "İç içe zincir, bağlantı, halka, link, birlik",
      },
      "link-off": {
        en: "Link off, unlink, unchain",
        tr: "Bağlantı kapalı, bağlantıyı kaldır, link yok, zincir",
      },
      list: { en: "List, options", tr: "Liste, maddeler, menü, yapılacaklar, sıralama" },
      "list-check": {
        en: "List check, list, bom, checklist",
        tr: "Onaylı liste, yapılacaklar, kontrol listesi, tamam",
      },
      "list-checks": {
        en: "List checks, items, pending, checklist",
        tr: "Çok onaylı liste, yapılacaklar, kontrol listesi, görevler bitti",
      },
      "list-chevrons-down-up": {
        en: "List chevrons down up, items, details, disclosure, show, hide, toggle, accordion, more, less",
        tr: "Listeyi daralt, kapat, gizle, ayrıntılar",
      },
      "list-chevrons-up-down": {
        en: "List chevrons up down, items, details, disclosure, show, hide, toggle, accordion, more, less",
        tr: "Listeyi genişlet, aç, göster, ayrıntılar",
      },
      "list-collapse": {
        en: "List collapse, items, details, disclosure, show, hide, toggle, accordion, more, less",
        tr: "Daraltılmış liste, ayrıntılar, aç kapat, gizle",
      },
      "list-ordered": {
        en: "List ordered, order, queue",
        tr: "Numaralı liste, sıralı, adımlar, bir iki üç",
      },
      "list-todo": {
        en: "List todo, todo, done, check, tick, complete, tasks, items, pending, checklist",
        tr: "Yapılacaklar listesi, görevler, kontrol listesi, işler, plan",
      },
      "notebook-text": {
        en: "Notebook text, pages, paper, write, opened, docs, wiki, knowledge base",
        tr: "Yazılı defter, notlar, ders notu, günlük, bilgi bankası",
      },
      pilcrow: {
        en: "Pilcrow, paragraph, mark, paraph, blind, typography, type, text, prose, symbol",
        tr: "Paragraf işareti, metin, yazı, tipografi, satır başı",
      },
      "pilcrow-left": {
        en: "Pilcrow left",
        tr: "Sola paragraf yönü, metin yönü, sağdan sola, yazı",
      },
      "pilcrow-right": {
        en: "Pilcrow right",
        tr: "Sağa paragraf yönü, metin yönü, soldan sağa, yazı",
      },
      quote: { en: "Quote, quotation", tr: "Tırnak işareti, alıntı, söz, müşteri yorumu, atasözü" },
      "remove-formatting": {
        en: "Remove formatting, format, x, times",
        tr: "Biçimlendirmeyi temizle, düz metin, yazı stili, formatı kaldır",
      },
      replace: {
        en: "Replace, search, substitute, swap, change",
        tr: "Değiştir, yerine koy, bul ve değiştir, takas",
      },
      "replace-all": {
        en: "Replace all",
        tr: "Tümünü değiştir, yerine koy, bul ve değiştir, hepsi",
      },
      search: { en: "Search, enlarge", tr: "Ara, büyüteç, bul, arama, araştırma" },
      "search-check": {
        en: "Search check, found",
        tr: "Onaylı arama, bulundu, büyüteç, inceleme tamam",
      },
      "search-exclamation-point": {
        en: "Search exclamation point, stop, anomaly",
        tr: "Ünlemli arama, büyüteç, sorun bulundu, uyarı",
      },
      "search-slash": {
        en: "Search slash, stop, clear, cancel, abort, /",
        tr: "Eğik çizgili arama, aramayı durdur, büyüteç, temizle",
      },
      "search-x": {
        en: "Search x, stop, 404, not found, page not found",
        tr: "Çarpılı arama, bulunamadı, sonuç yok, büyüteç",
      },
      section: {
        en: "Section, mark, typography, punctuation, legal, type, text, prose, symbol",
        tr: "Bölüm işareti, kanun maddesi, hukuk, paragraf, tipografi",
      },
      signature: {
        en: "Signature, text, format, input, contract, autograph, handwriting, sign, cursive, ink, scribble, authorize, personal, agreement, legal, document, identity, authentic, approval, verification, unique",
        tr: "İmza, sözleşme, imzala, onay, el yazısı",
      },
      space: {
        en: "Space, text, selection, letters, characters, font, typography",
        tr: "Boşluk karakteri, boşluk tuşu, metin, aralık",
      },
      "square-pen": {
        en: "Square pen, biro, ink, marker, felt tip, stationery, artist",
        tr: "Karede kalem, düzenle, yaz, yeni not, oluştur",
      },
      "square-pilcrow": {
        en: "Square pilcrow, paragraph, mark, paraph, blind, typography, type, text, prose, symbol",
        tr: "Karede paragraf işareti, metin, yazı, tipografi",
      },
      strikethrough: {
        en: "Strikethrough, cross out, format",
        tr: "Üstü çizili yazı, metin biçimi, iptal, eski fiyat",
      },
      subscript: { en: "Subscript", tr: "Alt simge, metin biçimi, kimya formülü, küçük yazı" },
      superscript: { en: "Superscript, exponent", tr: "Üst simge, metin biçimi, üs, kare, dipnot" },
      "table-of-contents": {
        en: "Table of contents, toc, outline, navigation, document structure, index, overview, sections, chapters, content, documentation, manual, knowledge base, faq",
        tr: "İçindekiler, bölümler, başlıklar, dizin, fihrist",
      },
      "text-align-center": {
        en: "Text align center, alignment",
        tr: "Metni ortala, hizalama, yazı, paragraf",
      },
      "text-align-end": {
        en: "Text align end, alignment",
        tr: "Metni sağa hizala, hizalama, yazı, paragraf",
      },
      "text-align-justify": {
        en: "Text align justify, alignment, justified, menu, list",
        tr: "İki yana yasla, metin hizalama, yazı, paragraf",
      },
      "text-align-justify-center": {
        en: "Text align justify center, alignment, justified, editor, document",
        tr: "Yasla, son satır ortada, metin hizalama, paragraf",
      },
      "text-align-justify-end": {
        en: "Text align justify end, alignment, justified, end, editor, document",
        tr: "Yasla, son satır sağda, metin hizalama, paragraf",
      },
      "text-align-justify-start": {
        en: "Text align justify start, alignment, justified, start, editor, document",
        tr: "Yasla, son satır solda, metin hizalama, paragraf",
      },
      "text-align-start": {
        en: "Text align start, alignment, list",
        tr: "Metni sola hizala, hizalama, yazı, paragraf",
      },
      "text-initial": {
        en: "Text initial, drop cap, format, letter, font size",
        tr: "Büyük baş harf, paragraf başı, yazı, tipografi",
      },
      "text-quote": {
        en: "Text quote, blockquote, quotation, indent, reply, response",
        tr: "Alıntı metin, söz, tırnak, yanıt, kaynak",
      },
      "text-search": {
        en: "Text search, data, copy, txt, pdf, document",
        tr: "Metinde ara, yazı bul, belge arama, büyüteç",
      },
      "text-wrap": {
        en: "Text wrap, words, break",
        tr: "Metni kaydır, satır sonu, alt satır, yazı",
      },
      underline: {
        en: "Underline, format",
        tr: "Altı çizili yazı, metin biçimi, vurgula, altını çiz",
      },
      "whole-word": {
        en: "Whole word, selection, letters, characters",
        tr: "Tam sözcük, kelime, metin arama, eşleşme",
      },
    },
  },
  {
    id: "math",
    name: { en: "Mathematics", tr: "Matematik" },
    icons: {
      angle: {
        en: "Angle, degree, corner, geometry, measure, math, rotate, vertex, slope, protractor, measurement, dimension, arc, drafting, cad",
        tr: "Açı, derece, geometri, matematik, ölçü, köşe",
      },
      asterisk: {
        en: "Asterisk, symbol, mark, pointer, pencil, sign, alert, notification, indicator, symbolic, reference, times, multiply, multiplication, operator, code, glob pattern, wildcard, *, required, mandatory",
        tr: "Yıldız işareti, asterisk, dipnot, zorunlu alan, sembol, not",
      },
      "circle-divide": {
        en: "Circle divide, calculate, math, ÷, /",
        tr: "Dairede bölü işareti, bölme, matematik, hesap",
      },
      "circle-equal": {
        en: "Circle equal, calculate, shape, =",
        tr: "Dairede eşittir, eşit, matematik, hesap, sonuç",
      },
      "circle-minus": {
        en: "Circle minus, decrease, calculate, line, operator, code, coding, minimum, downgrade",
        tr: "Dairede eksi, çıkar, azalt, kaldır, eksilt",
      },
      "circle-plus": {
        en: "Circle plus, positive, calculate, crosshair, aim, target, scope, sight, reticule, maximum, upgrade, operator, join, concatenate, code, coding",
        tr: "Dairede artı, ekle, yeni, artır, oluştur",
      },
      "circle-slash": {
        en: "Circle slash, diameter, zero, Ø, nothing, null, void, no, stop, error, incorrect, mistake, wrong, failure, divide, division, or",
        tr: "Kısa çizgili daire, yok, boş, iptal, engelli",
      },
      "decimals-arrow-left": {
        en: "Decimals arrow left, decimal, decrease, less, fewer, precision, rounding, digits, fraction, float",
        tr: "Ondalık azalt, basamak, yuvarlama, küsurat, sayı",
      },
      "decimals-arrow-right": {
        en: "Decimals arrow right, decimal, increase, more, precision, rounding, digits, fraction, float",
        tr: "Ondalık artır, basamak, hassasiyet, küsurat, sayı",
      },
      divide: {
        en: "Divide, calculate, math, division, operator, code, ÷, /",
        tr: "Bölü işareti, bölme, matematik, hesap, paylaştır",
      },
      equal: {
        en: "Equal, calculate, math, operator, assignment, code, =",
        tr: "Eşittir işareti, eşit, matematik, sonuç, hesap",
      },
      "equal-approximately": {
        en: "Equal approximately, about",
        tr: "Yaklaşık eşit işareti, aşağı yukarı, tahmini, matematik",
      },
      "equal-not": {
        en: "Equal not, off, ≠",
        tr: "Eşit değil işareti, farklı, matematik, eşitsizlik",
      },
      infinity: {
        en: "Infinity, unlimited, forever, loop, math, ci/cd, cicd, devops, pipeline",
        tr: "Sonsuzluk, sınırsız, sonsuz, süresiz, döngü",
      },
      "land-plot": {
        en: "Land plot, area, surface, square metres, allotment, parcel, property, plane, acres, measure, distance, isometric, flag, golf course, hole",
        tr: "Arsa, tapu, parsel, arazi, metrekare, emlak",
      },
      minus: {
        en: "Minus, decrease, decrement, negative, calculate, line, divider, separator, horizontal rule, hr, html, markup, markdown, ---, toolbar, operator, code, coding, minimum, downgrade",
        tr: "Eksi, çıkar, azalt, matematik, çizgi, eksilt",
      },
      numbers: {
        en: "Numbers, 123, digits, counting, quantity, math, sequence, integer",
        tr: "Rakamlar, sayılar, 123, matematik, numara",
      },
      parentheses: {
        en: "Parentheses, code, token, parenthesis, parens, brackets, parameters, arguments, args, input, call, math, formula, function, (, )",
        tr: "Yuvarlak parantez, ayraç, kod, metin, matematik",
      },
      pi: {
        en: "Pi, constant, code, coding, programming, symbol, trigonometry, geometry, formula",
        tr: "Pi sayısı, matematik, daire, geometri, sabit",
      },
      radical: {
        en: "Radical, calculate, formula, math, operator, root, square, symbol",
        tr: "Kök işareti, karekök, matematik, hesap, formül",
      },
      slash: { en: "Slash, divide, division, or, /", tr: "Eğik çizgi, bölü, ayraç, veya, işaret" },
      "square-chevron-up": {
        en: "Square chevron up, caret, keyboard, button, mac, control, ctrl, superscript, exponential, power, ahead, menu, panel, ^",
        tr: "Karede yukarı ok ucu, üst, menü, düğme",
      },
      "square-divide": {
        en: "Square divide, calculate, math, ÷, /",
        tr: "Karede bölü işareti, bölme, matematik, hesap",
      },
      "square-equal": {
        en: "Square equal, calculate, =",
        tr: "Karede eşittir, eşit, matematik, hesap",
      },
      "square-function": {
        en: "Square function, programming, code, automation, math",
        tr: "Karede fonksiyon, matematik, formül, işlev, hesap",
      },
      "square-minus": {
        en: "Square minus, decrease, calculator, button, keyboard, line, divider, separator, horizontal rule, hr, html, markup, markdown, ---, toolbar, operator, code, coding, minimum, downgrade",
        tr: "Karede eksi, çıkar, azalt, daralt, kaldır",
      },
      "square-pi": {
        en: "Square pi, constant, code, coding, programming, symbol, trigonometry, geometry, formula",
        tr: "Karede pi, matematik, geometri, formül",
      },
      "square-plus": {
        en: "Square plus, positive, calculate, calculator, button, keyboard, toolbar, maximum, upgrade, operator, join, concatenate, code, coding",
        tr: "Karede artı, ekle, yeni, oluştur, artır",
      },
      "square-plus-corner": {
        en: "Square plus corner",
        tr: "Köşesi artılı kare, ekle, yeni, oluştur",
      },
      "square-radical": {
        en: "Square radical, calculate, formula, math, operator, root, square, symbol",
        tr: "Karede kök işareti, karekök, matematik, hesap",
      },
      "square-sigma": {
        en: "Square sigma, sum, calculate, formula, math, enumeration, enumerate",
        tr: "Karede sigma, toplam, matematik, formül",
      },
      "square-slash": {
        en: "Square slash, git, diff, ignored, divide, division, shortcut, or, /",
        tr: "Eğik çizgili kare, bölü, yok sayıldı, kısayol",
      },
      "tally-1": {
        en: "Tally 1, count, score, enumerate, days, one, 1, first, bar, prison, cell, sentence",
        tr: "Bir çetele çizgisi, sayma, skor, puan, bir",
      },
      "tally-2": {
        en: "Tally 2, count, score, enumerate, days, two, 2, second, double, bars, prison, cell, sentence",
        tr: "İki çetele çizgisi, sayma, skor, puan, iki",
      },
      "tally-3": {
        en: "Tally 3, count, score, enumerate, days, three, 3, third, triple, bars, prison, cell, sentence",
        tr: "Üç çetele çizgisi, sayma, skor, puan, üç",
      },
      "tally-4": {
        en: "Tally 4, count, score, enumerate, days, 4, fourth, quadruple, bars, prison, cell, sentence",
        tr: "Dört çetele çizgisi, sayma, skor, puan, dört",
      },
      "tally-5": {
        en: "Tally 5, count, score, enumerate, days, five, 5, fifth, bars, prison, cell, sentence, slash, /",
        tr: "Beşli çetele, sayma, skor, puan, beş, gün sayma",
      },
      variable: {
        en: "Variable, code, coding, programming, symbol, calculate, algebra, x, parentheses, parenthesis, brackets, parameter, (, )",
        tr: "Değişken, matematik, kod, formül, bilinmeyen",
      },
      weight: {
        en: "Weight, mass, heavy, lead, metal, measure, geometry, scales, balance",
        tr: "Ağırlık, kilo, gram, kütle, tartı, ağır",
      },
      "weight-tilde": {
        en: "Weight tilde, measure, scale, estimate, load, balance, size, measurement, quantity, mass",
        tr: "Yaklaşık ağırlık, tahmini kilo, kütle, tartı",
      },
    },
  },
  {
    id: "shapes",
    name: { en: "Shapes", tr: "Şekiller" },
    icons: {
      astroid: {
        en: "Astroid, star, math, shape, curve, sharp, four-pointed, hypocycloid, ai, artificial intelligence",
        tr: "Dört köşeli yıldız, astroit eğrisi, parıltı, yapay zeka, geometri, şekil",
      },
      badge: {
        en: "Badge, seal, emblem, rosette, insignia, sticker, stamp, label, award, achievement, certification, official, status, starburst, scalloped, shape",
        tr: "Rozet, mühür, etiket, amblem, nişan, sertifika",
      },
      box: {
        en: "Box, cube, package, container, storage, geometry, 3d, isometric",
        tr: "Kutu, koli, küp, paket, kargo, depo, 3d",
      },
      "box-dashed": {
        en: "Box dashed, augmented reality, ar, bounding box, bounds, spatial boundary, selection volume, placeholder, volume, wireframe, mesh, unrendered, 3d scanning, spatial mapping, collision, hitbox, bounding volume, collision detection, selection boundary",
        tr: "Kesik çizgili kutu, artırılmış gerçeklik, seçim alanı, boş kutu, taslak",
      },
      circle: {
        en: "Circle, off, zero, record, shape",
        tr: "Daire, yuvarlak, çember, şekil, sıfır",
      },
      "circle-dashed": {
        en: "Circle dashed, pending, dot, progress, issue, draft, code, coding, version control",
        tr: "Kesik çizgili daire, bekliyor, taslak, başlamadı, yapılacak",
      },
      "circle-dot": {
        en: "Circle dot, pending, progress, issue, code, coding, version control, choices, multiple choice, choose, album, music, songs, format, cd, dvd, vinyl, sleeve, cover, platinum, compilation, ep, recording, playback, spin, rotate, rpm, dj",
        tr: "Noktalı daire, seçili, seçenek, hedef, açık konu",
      },
      "circle-dot-dashed": {
        en: "Circle dot dashed, pending, progress, issue, draft, code, coding, version control",
        tr: "Noktalı kesik daire, bekliyor, taslak, sürüyor",
      },
      "circle-off": {
        en: "Circle off, diameter, zero, Ø, nothing, null, void, no, stop, error, incorrect, mistake, wrong, failure",
        tr: "Üstü çizili daire, hiçbiri, boş küme, sıfır, yok",
      },
      "circle-pile": {
        en: "Circle pile, circle-pile, circle, pile, stack, layer, structure, form, group, collection, stock, inventory, materials, warehouse",
        tr: "Daire yığını, top yığını, istif, küme, stok, grup",
      },
      "circle-slash-2": {
        en: "Circle slash 2, diameter, zero, ø, nothing, null, void, ban, math, divide, division, half, split, /, average, avg, mean, median, normal",
        tr: "Boydan çizgili daire, çap, boş küme, sıfır, yasak",
      },
      "circle-small": {
        en: "Circle small, shape, bullet, gender, genderless",
        tr: "Küçük daire, nokta, madde işareti, şekil",
      },
      "circle-small-off": {
        en: "Circle small off, dot, point, node, breakpoint, toggle, mute, diameter",
        tr: "Üstü çizili küçük daire, nokta yok, madde işareti, devre dışı",
      },
      "circles-small": {
        en: "Circles small, shape, coins, cash, money, bullet, dot, point, node, breakpoint, collection, composition, tokens, merge, group, overlap, intersection, venn, diagram, multiple",
        tr: "Küçük daireler, noktalar, bozuk para, koleksiyon",
      },
      club: {
        en: "Club, shape, suit, playing, cards",
        tr: "İskambilde sinek, iskambil, kart, oyun kağıdı, ispati",
      },
      cone: {
        en: "Cone, conical, triangle, triangular, geometry, filter, funnel, hopper, spotlight, searchlight",
        tr: "Koni, geometri, şekil, huni, 3d",
      },
      cuboid: {
        en: "Cuboid, brick, block, box, 3d, solid, volume, container, storage, shipping, carton, geometry, rectangular, hexahedron, butter, tofu, soap, cheese, package, parcel, crate",
        tr: "Dikdörtgen prizma, geometri, blok, tuğla, 3d, şekil",
      },
      cylinder: {
        en: "Cylinder, shape, elliptical, geometry, container, storage, tin, pot",
        tr: "Silindir, geometri, şekil, boru, 3d",
      },
      diamond: {
        en: "Diamond, square, rectangle, oblique, rhombus, shape, suit, playing, cards",
        tr: "Baklava dilimi, eşkenar dörtgen, karo, iskambil, şekil",
      },
      dot: {
        en: "Dot, interpunct, interpoint, middot, step, punctuation, period, full stop, end, finish, final, characters, font, typography, type, center, .",
        tr: "Nokta, durak, bitiş, işaret, cümle sonu",
      },
      ellipse: {
        en: "Ellipse, shape, geometry, rounded, smooth, outline, form, boundary, curve, shapes, oval",
        tr: "Elips, oval, geometri, şekil",
      },
      hexagon: { en: "Hexagon, shape, node.js, logo", tr: "Altıgen, şekil, geometri, petek" },
      "line-squiggle": {
        en: "Line squiggle, snakes, annotate, doodle, pen, tool, gesture, draw, wave, art, road",
        tr: "Kıvrımlı çizgi, karalama, çizim, el çizimi, yılan",
      },
      octagon: { en: "Octagon, stop, shape", tr: "Sekizgen, dur levhası, şekil, geometri" },
      "octagon-pause": {
        en: "Octagon pause, music, audio",
        tr: "Duraklatılmış sekizgen, beklet, dur, ara ver",
      },
      pentagon: { en: "Pentagon, shape", tr: "Beşgen, şekil, geometri, köşe" },
      pyramid: {
        en: "Pyramid, prism, triangle, triangular, hierarchy, structure, geometry, ancient, egyptian, landmark, tourism",
        tr: "Piramit, mısır, geometri, hiyerarşi, tarih, gezi",
      },
      "rectangle-horizontal": {
        en: "Rectangle horizontal, rectangle, aspect ratio, 16:9, horizontal, shape, widget, card, panel, banner, block, frame, artboard, slide, landscape",
        tr: "Yatay dikdörtgen, şekil, kart, afiş, 16:9",
      },
      "rectangle-vertical": {
        en: "Rectangle vertical, rectangle, aspect ratio, 9:16, vertical, shape",
        tr: "Dikey dikdörtgen, şekil, kart, telefon ekranı, 9:16",
      },
      shapes: {
        en: "Shapes, triangle, equilateral, square, circle, classification, different, collection, toy, blocks, learning",
        tr: "Şekiller, üçgen, kare, daire, geometri, oyuncak",
      },
      spade: {
        en: "Spade, shape, suit, playing, cards",
        tr: "İskambilde maça, iskambil, kart, oyun kağıdı, pik",
      },
      square: {
        en: "Square, stop, playback, music, audio, video, rectangle, aspect ratio, 1:1, shape",
        tr: "Kare, şekil, kutu, durdur, geometri",
      },
      "square-off": {
        en: "Square off, not, none, stopped, checkbox, unchecked, toggle, negation, form, ui",
        tr: "Üstü çizili kare, işaretsiz, seçili değil, yok",
      },
      squircle: {
        en: "Squircle, shape",
        tr: "Yumuşak köşeli kare, şekil, uygulama simgesi, yuvarlak kare",
      },
      "squircle-dashed": {
        en: "Squircle dashed, pending, progress, issue, draft, code, coding, version control",
        tr: "Kesik yumuşak köşeli kare, bekliyor, taslak, şekil",
      },
      "stroke-line-cap-butt": {
        en: "Stroke line cap butt, endpoint, flat, flush",
        tr: "Düz çizgi ucu, çizim, küt uç, vektör",
      },
      "stroke-line-cap-round": {
        en: "Stroke line cap round, endpoint, arc, circular, smooth",
        tr: "Yuvarlak çizgi ucu, çizim, oval uç, vektör",
      },
      "stroke-line-cap-square": {
        en: "Stroke line cap square, endpoint, projecting, extended, flat",
        tr: "Kare çizgi ucu, çizim, köşeli uç, vektör",
      },
      "stroke-line-join-bevel": {
        en: "Stroke line join bevel, edge, intersection, angle, chamfer, trim, flat, diagonal",
        tr: "Pahlı çizgi köşesi, çizim, kesik köşe, vektör",
      },
      "stroke-line-join-miter": {
        en: "Stroke line join miter, edge, intersection, angle, sharp, rect",
        tr: "Sivri çizgi köşesi, çizim, keskin köşe, vektör",
      },
      "stroke-line-join-round": {
        en: "Stroke line join round, edge, intersection, angle, arc, circular, smooth",
        tr: "Yuvarlak çizgi köşesi, çizim, yumuşak köşe, vektör",
      },
      tangent: {
        en: "Tangent, tangential, shape, circle, geometry, trigonometry, bezier curve",
        tr: "Teğet, daire, geometri, matematik, eğri",
      },
      torus: {
        en: "Torus, donut, doughnut, ring, hollow, 3d, fast food, junk food, snack, treat, sweet, sugar, dessert",
        tr: "Halka cisim, simit, geometri, 3d, şekil",
      },
      triangle: {
        en: "Triangle, equilateral, delta, shape, pyramid, hierarchy",
        tr: "Üçgen, şekil, geometri, delta",
      },
      "triangle-dashed": {
        en: "Triangle dashed",
        tr: "Kesik çizgili üçgen, şekil, geometri, taslak",
      },
      "triangle-right": {
        en: "Triangle right, volume, controls, controller, tv remote, geometry, delta, ramp, slope, incline, increase",
        tr: "Dik üçgen, geometri, rampa, eğim, matematik",
      },
      "vector-polygon": {
        en: "Vector polygon, map, vector, geometry, coordinates, shape, location, boundary, area, region, gis, geospatial, vertices, points, outline, drawing, design, math",
        tr: "Vektör çokgen, alan, sınır, harita, geometri",
      },
      "vector-square": {
        en: "Vector square, shape, geometry, art, width, height, size, calculate, measure, select, graphics, box",
        tr: "Vektör kare, çizim, tasarım, alan, ölçü",
      },
    },
  },
  {
    id: "letters-digits",
    name: { en: "Letters & digits", tr: "Harfler ve rakamlar" },
    icons: {
      "circle-letter-a": {
        en: "Circle letter a, uppercase, grade, rating, accessibility, blood type, audio, ampere, electricity, appearance",
        tr: "Dairede A harfi, büyük harf, not, kan grubu",
      },
      "circle-letter-b": {
        en: "Circle letter b, strong, emphasis, format, uppercase, bold, blood type, byte, computing, b-side, bus, transit",
        tr: "Dairede B harfi, büyük harf, not, kan grubu",
      },
      "circle-letter-c": {
        en: "Circle letter c, uppercase, licence, license, celsius, temperature, carbon, chemistry, grade, rating",
        tr: "Dairede C harfi, büyük harf, telif, santigrat",
      },
      "circle-letter-d": {
        en: "Circle letter d, uppercase, drive, gear, diameter, measurement, vitamin, grade, rating",
        tr: "Dairede D harfi, büyük harf, d vitamini, not, ehliyet",
      },
      "circle-letter-e": {
        en: "Circle letter e, uppercase, explicit, content rating, east, empty, energy, grade, rating",
        tr: "Dairede E harfi, büyük harf, doğu, enerji",
      },
      "circle-letter-f": {
        en: "Circle letter f, uppercase, fahrenheit, temperature, female, fail, grade, rating, force, aperture, f-stop, camera",
        tr: "Dairede F harfi, büyük harf, fahrenhayt, not",
      },
      "circle-letter-g": {
        en: "Circle letter g, uppercase, gravity, g-force, gram, measurement",
        tr: "Dairede G harfi, büyük harf, gram, yerçekimi",
      },
      "circle-letter-h": {
        en: "Circle letter h, h1, html, markup, markdown, uppercase, heading, hospital, hydrogen, chemistry, hour, time, height, measurement",
        tr: "Dairede H harfi, büyük harf, hastane, hidrojen, başlık",
      },
      "circle-letter-i": {
        en: "Circle letter i, uppercase, information, help, input, current, electricity",
        tr: "Dairede I harfi, büyük harf, bilgi, akım",
      },
      "circle-letter-j": {
        en: "Circle letter j, uppercase, joule, energy, java, javascript, code",
        tr: "Dairede J harfi, büyük harf, jul, enerji",
      },
      "circle-letter-k": {
        en: "Circle letter k, uppercase, thousand, kilo, kelvin, temperature, potassium, chemistry",
        tr: "Dairede K harfi, büyük harf, bin, kilo, kuzey, potasyum",
      },
      "circle-letter-l": {
        en: "Circle letter l, uppercase, learner, driver, litre, left, length, measurement",
        tr: "Dairede L harfi, büyük harf, litre, beden",
      },
      "circle-letter-m": {
        en: "Circle letter m, uppercase, million, mega, metre, measurement, male, medium, size",
        tr: "Dairede M harfi, büyük harf, metro, metre, milyon, beden",
      },
      "circle-letter-n": {
        en: "Circle letter n, uppercase, north, neutral, gear, new, nitrogen, chemistry, newton, force, sample size, statistics",
        tr: "Dairede N harfi, büyük harf, boş vites, azot, newton",
      },
      "circle-letter-o": {
        en: "Circle letter o, uppercase, oxygen, chemistry, blood type, off, zero, marker",
        tr: "Dairede O harfi, büyük harf, oksijen, kan grubu, sıfır",
      },
      "circle-letter-q": {
        en: "Circle letter q, uppercase, question, help, queue, charge, electricity, quality, rating",
        tr: "Dairede Q harfi, büyük harf, soru, kalite",
      },
      "circle-letter-r": {
        en: "Circle letter r, uppercase, registered trademark, trademark, right, reverse, gear, resistance, electricity, radius, geometry, rating, review",
        tr: "Dairede R harfi, büyük harf, tescilli marka, geri vites",
      },
      "circle-letter-s": {
        en: "Circle letter s, uppercase, south, small, size, second, time, sulfur, chemistry, save, siemens, electricity",
        tr: "Dairede S harfi, büyük harf, saniye, beden, küçük boy",
      },
      "circle-letter-t": {
        en: "Circle letter t, uppercase, tesla, magnetism, temperature, tonne, measurement, time",
        tr: "Dairede T harfi, büyük harf, ton, sıcaklık",
      },
      "circle-letter-u": {
        en: "Circle letter u, uppercase, rack unit, server, equipment, uranium, chemistry",
        tr: "Dairede U harfi, büyük harf, uranyum, sembol",
      },
      "circle-letter-v": {
        en: "Circle letter v, uppercase, voltage, volt, electricity, volume, victory, success, vegan, vegetarian, video",
        tr: "Dairede V harfi, büyük harf, volt, vegan, zafer",
      },
      "circle-letter-w": {
        en: "Circle letter w, uppercase, watt, power, west, width, measurement, tungsten, chemistry, win",
        tr: "Dairede W harfi, büyük harf, vat, güç",
      },
      "circle-letter-x": {
        en: "Circle letter x, uppercase, close, dismiss, multiply, math, unknown, variable, x-axis, axis, intersection, cross, chromosome",
        tr: "Dairede X harfi, büyük harf, bilinmeyen, eksen",
      },
      "circle-letter-y": {
        en: "Circle letter y, uppercase, y-axis, axis, yes, confirm, year, time, chromosome",
        tr: "Dairede Y harfi, büyük harf, yıl, eksen",
      },
      "circle-letter-z": {
        en: "Circle letter z, uppercase, z-axis, axis, sleep, rest, impedance, electricity, atomic number, chemistry",
        tr: "Dairede Z harfi, büyük harf, eksen, uyku",
      },
      "heading-1": { en: "Heading 1, h1", tr: "Birinci düzey başlık, h1, metin, ana başlık" },
      "heading-2": { en: "Heading 2, h2", tr: "İkinci düzey başlık, h2, metin, alt başlık" },
      "heading-3": { en: "Heading 3, h3", tr: "Üçüncü düzey başlık, h3, metin, alt başlık" },
      "heading-4": { en: "Heading 4, h4", tr: "Dördüncü düzey başlık, h4, metin, alt başlık" },
      "heading-5": { en: "Heading 5, h5", tr: "Beşinci düzey başlık, h5, metin, alt başlık" },
      "heading-6": { en: "Heading 6, h6", tr: "Altıncı düzey başlık, h6, metin, alt başlık" },
      italic: { en: "Italic, oblique, format", tr: "İtalik, eğik yazı, metin biçimi, yazı tipi" },
      "letter-a": {
        en: "Letter a, uppercase, grade, rating, accessibility, blood type, audio, ampere, electricity, appearance",
        tr: "A harfi, büyük harf, not, kan grubu, alfabe",
      },
      "letter-b": {
        en: "Letter b, strong, emphasis, format, uppercase, bold, blood type, byte, computing, b-side, bus, transit",
        tr: "B harfi, büyük harf, not, kan grubu, alfabe",
      },
      "letter-c": {
        en: "Letter c, uppercase, celsius, temperature, carbon, chemistry, grade, rating",
        tr: "C harfi, büyük harf, not, alfabe, santigrat",
      },
      "letter-d": {
        en: "Letter d, uppercase, drive, gear, diameter, measurement, vitamin, grade, rating",
        tr: "D harfi, büyük harf, not, alfabe, d vitamini",
      },
      "letter-e": {
        en: "Letter e, uppercase, explicit, content rating, east, empty, energy, grade, rating",
        tr: "E harfi, büyük harf, alfabe, enerji",
      },
      "letter-f": {
        en: "Letter f, uppercase, fahrenheit, temperature, female, fail, grade, rating, force, aperture, f-stop, camera",
        tr: "F harfi, büyük harf, alfabe, fahrenhayt",
      },
      "letter-g": {
        en: "Letter g, uppercase, gravity, g-force, gram, measurement",
        tr: "G harfi, büyük harf, alfabe, gram",
      },
      "letter-h": {
        en: "Letter h, html, markup, markdown, uppercase, heading, hospital, hydrogen, chemistry, hour, time, height, measurement",
        tr: "H harfi, büyük harf, alfabe, hastane, hidrojen",
      },
      "letter-i": {
        en: "Letter i, uppercase, information, help, input, current, electricity",
        tr: "I harfi, büyük harf, alfabe, akım",
      },
      "letter-j": {
        en: "Letter j, uppercase, joule, energy, java, javascript, code",
        tr: "J harfi, büyük harf, alfabe, jul",
      },
      "letter-k": {
        en: "Letter k, uppercase, thousand, kilo, kelvin, temperature, potassium, chemistry",
        tr: "K harfi, büyük harf, alfabe, bin, kilo, kuzey",
      },
      "letter-l": {
        en: "Letter l, uppercase, learner, driver, litre, left, length, measurement",
        tr: "L harfi, büyük harf, alfabe, litre, beden",
      },
      "letter-m": {
        en: "Letter m, uppercase, million, mega, metre, measurement, male, medium, size",
        tr: "M harfi, büyük harf, alfabe, metro, milyon, beden",
      },
      "letter-n": {
        en: "Letter n, uppercase, north, neutral, gear, new, nitrogen, chemistry, newton, force, sample size, statistics",
        tr: "N harfi, büyük harf, alfabe, azot, newton",
      },
      "letter-o": {
        en: "Letter o, uppercase, oxygen, chemistry, blood type, off, zero, marker",
        tr: "O harfi, büyük harf, alfabe, oksijen, kan grubu",
      },
      "letter-p": {
        en: "Letter p, uppercase, parking, phosphorus, chemistry, p-value, statistics, piano, soft, music, page, probability, math",
        tr: "P harfi, büyük harf, alfabe, park, otopark",
      },
      "letter-q": {
        en: "Letter q, uppercase, question, help, queue, charge, electricity, quality, rating",
        tr: "Q harfi, büyük harf, alfabe, soru",
      },
      "letter-r": {
        en: "Letter r, uppercase, registered trademark, trademark, right, reverse, gear, resistance, electricity, radius, geometry, rating, review",
        tr: "R harfi, büyük harf, alfabe, geri vites, marka",
      },
      "letter-s": {
        en: "Letter s, uppercase, south, small, size, second, time, sulfur, chemistry, save, siemens, electricity",
        tr: "S harfi, büyük harf, alfabe, saniye, beden",
      },
      "letter-t": {
        en: "Letter t, uppercase, tesla, magnetism, temperature, tonne, measurement, time",
        tr: "T harfi, büyük harf, alfabe, ton, sıcaklık",
      },
      "letter-u": {
        en: "Letter u, uppercase, rack unit, server, equipment, uranium, chemistry",
        tr: "U harfi, büyük harf, alfabe, uranyum",
      },
      "letter-v": {
        en: "Letter v, uppercase, voltage, volt, electricity, volume, victory, success, vegan, vegetarian, video",
        tr: "V harfi, büyük harf, alfabe, volt, zafer",
      },
      "letter-w": {
        en: "Letter w, uppercase, watt, power, west, width, measurement, tungsten, chemistry, win",
        tr: "W harfi, büyük harf, alfabe, vat",
      },
      "letter-x": {
        en: "Letter x, uppercase, close, dismiss, multiply, math, unknown, variable, x-axis, axis, intersection, cross, chromosome",
        tr: "X harfi, büyük harf, alfabe, bilinmeyen, çarpı",
      },
      "letter-y": {
        en: "Letter y, uppercase, y-axis, axis, yes, confirm, year, time, chromosome",
        tr: "Y harfi, büyük harf, alfabe, yıl, eksen",
      },
      "letter-z": {
        en: "Letter z, uppercase, z-axis, axis, sleep, rest, impedance, electricity, atomic number, chemistry",
        tr: "Z harfi, büyük harf, alfabe, eksen, uyku",
      },
      letters: {
        en: "Letters, abc, alphabetical, characters, language, literacy, spelling",
        tr: "Harfler, abc, alfabe, okuma yazma, dil, heceleme",
      },
      "square-letter-a": {
        en: "Square letter a, uppercase, grade, rating, accessibility, blood type, audio, ampere, electricity, appearance",
        tr: "Karede A harfi, büyük harf, not, kan grubu",
      },
      "square-letter-b": {
        en: "Square letter b, strong, emphasis, format, uppercase, bold, blood type, byte, computing, b-side, bus, transit",
        tr: "Karede B harfi, büyük harf, not, kan grubu",
      },
      "square-letter-c": {
        en: "Square letter c, uppercase, celsius, temperature, carbon, chemistry, grade, rating",
        tr: "Karede C harfi, büyük harf, not, santigrat",
      },
      "square-letter-d": {
        en: "Square letter d, uppercase, drive, gear, diameter, measurement, vitamin, grade, rating",
        tr: "Karede D harfi, büyük harf, not, d vitamini",
      },
      "square-letter-e": {
        en: "Square letter e, uppercase, explicit, content rating, east, empty, energy, grade, rating",
        tr: "Karede E harfi, büyük harf, enerji, sembol",
      },
      "square-letter-f": {
        en: "Square letter f, uppercase, fahrenheit, temperature, female, fail, grade, rating, force, aperture, f-stop, camera",
        tr: "Karede F harfi, büyük harf, not, fahrenhayt",
      },
      "square-letter-g": {
        en: "Square letter g, uppercase, gravity, g-force, gram, measurement",
        tr: "Karede G harfi, büyük harf, gram, sembol",
      },
      "square-letter-h": {
        en: "Square letter h, h1, html, markup, markdown, uppercase, heading, hospital, hydrogen, chemistry, hour, time, height, measurement",
        tr: "Karede H harfi, büyük harf, hastane, başlık",
      },
      "square-letter-i": {
        en: "Square letter i, uppercase, information, help, input, current, electricity",
        tr: "Karede I harfi, büyük harf, akım, sembol",
      },
      "square-letter-j": {
        en: "Square letter j, uppercase, joule, energy, java, javascript, code",
        tr: "Karede J harfi, büyük harf, jul, sembol",
      },
      "square-letter-k": {
        en: "Square letter k, uppercase, thousand, kilo, kelvin, temperature, potassium, chemistry",
        tr: "Karede K harfi, büyük harf, bin, kilo, kuzey",
      },
      "square-letter-l": {
        en: "Square letter l, uppercase, learner, driver, litre, left, length, measurement",
        tr: "Karede L harfi, büyük harf, litre, beden",
      },
      "square-letter-n": {
        en: "Square letter n, uppercase, north, neutral, gear, new, nitrogen, chemistry, newton, force, sample size, statistics",
        tr: "Karede N harfi, büyük harf, azot, newton",
      },
      "square-letter-o": {
        en: "Square letter o, uppercase, oxygen, chemistry, blood type, off, zero, marker",
        tr: "Karede O harfi, büyük harf, oksijen, kan grubu",
      },
      "square-letter-q": {
        en: "Square letter q, uppercase, question, help, queue, charge, electricity, quality, rating",
        tr: "Karede Q harfi, büyük harf, soru, kalite",
      },
      "square-letter-r": {
        en: "Square letter r, uppercase, registered trademark, trademark, right, reverse, gear, resistance, electricity, radius, geometry, rating, review",
        tr: "Karede R harfi, büyük harf, tescilli marka, geri vites",
      },
      "square-letter-s": {
        en: "Square letter s, uppercase, south, small, size, second, time, sulfur, chemistry, save, siemens, electricity",
        tr: "Karede S harfi, büyük harf, saniye, beden",
      },
      "square-letter-t": {
        en: "Square letter t, uppercase, tesla, magnetism, temperature, tonne, measurement, time",
        tr: "Karede T harfi, büyük harf, ton, sıcaklık",
      },
      "square-letter-u": {
        en: "Square letter u, uppercase, rack unit, server, equipment, uranium, chemistry",
        tr: "Karede U harfi, büyük harf, uranyum, sembol",
      },
      "square-letter-v": {
        en: "Square letter v, uppercase, voltage, volt, electricity, volume, victory, success, vegan, vegetarian, video",
        tr: "Karede V harfi, büyük harf, volt, zafer",
      },
      "square-letter-w": {
        en: "Square letter w, uppercase, watt, power, west, width, measurement, tungsten, chemistry, win",
        tr: "Karede W harfi, büyük harf, vat, güç",
      },
      "square-letter-x": {
        en: "Square letter x, uppercase, close, dismiss, multiply, math, unknown, variable, x-axis, axis, intersection, cross, chromosome",
        tr: "Karede X harfi, büyük harf, bilinmeyen, eksen",
      },
      "square-letter-y": {
        en: "Square letter y, uppercase, y-axis, axis, yes, confirm, year, time, chromosome",
        tr: "Karede Y harfi, büyük harf, yıl, eksen",
      },
      "square-letter-z": {
        en: "Square letter z, uppercase, z-axis, axis, sleep, rest, impedance, electricity, atomic number, chemistry",
        tr: "Karede Z harfi, büyük harf, eksen, uyku",
      },
      type: { en: "Type", tr: "Yazı tipi, metin, font, harf, tipografi" },
      "type-outline": {
        en: "Type outline, silhouette, profile, contour, stroke, line",
        tr: "Dış çizgili yazı tipi, metin, font, kontur, harf",
      },
    },
  },
  {
    id: "cursors",
    name: { en: "Cursors", tr: "İmleçler" },
    icons: {
      hand: {
        en: "Hand, wave, move, mouse, grab, welcome, hello, hi, greeting, goodbye, bye",
        tr: "El, merhaba, dur, selam, avuç",
      },
      "hand-grab": { en: "Hand grab, hand", tr: "Tutan el, sürükle, yakala, taşı" },
      lasso: { en: "Lasso, select, cursor", tr: "Kement, serbest seçim, ip, seçim aracı" },
      "lasso-select": {
        en: "Lasso select",
        tr: "Kement ile seç, serbest seçim, imleç, seçim aracı",
      },
      loader: {
        en: "Loader, loading, wait, busy, progress, spinner, spinning, throbber",
        tr: "Yükleniyor, bekle, işlem sürüyor, meşgul",
      },
      "loader-circle": {
        en: "Loader circle, circle",
        tr: "Yükleniyor dairesi, bekle, dönen halka, işlem sürüyor",
      },
      "loader-pinwheel": {
        en: "Loader pinwheel, beach ball, frozen, freeze",
        tr: "Yükleniyor fırıldağı, bekle, dönüyor, dondu, işlem sürüyor",
      },
      "mouse-pointer": {
        en: "Mouse pointer, click, select",
        tr: "Fare imleci, tıkla, seç, ok, mouse",
      },
      "mouse-pointer-2": { en: "Mouse pointer 2", tr: "Dolgun fare imleci, tıkla, seç, ok, mouse" },
      "mouse-pointer-2-off": {
        en: "Mouse pointer 2 off, pointer, mouse, cursor, arrow, navigation, selection, no-click, interaction",
        tr: "Fare imleci kapalı, tıklanamaz, seçim yok, mouse",
      },
      "mouse-pointer-ban": {
        en: "Mouse pointer ban, wait, busy, loading, blocked, frozen, freeze",
        tr: "Yasaklı fare imleci, tıklanamaz, meşgul, engelli, dondu",
      },
      "mouse-pointer-click": {
        en: "Mouse pointer click",
        tr: "Tıklayan fare imleci, tıkla, seç, bağlantı, mouse",
      },
      move: { en: "Move, arrows", tr: "Taşı, sürükle, dört yön, hareket, oklar" },
      "move-diagonal": {
        en: "Move diagonal, double, arrow",
        tr: "Sağ yukarı çapraz taşı, boyutlandır, çift yönlü ok, köşegen",
      },
      "move-diagonal-2": {
        en: "Move diagonal 2",
        tr: "Sol yukarı çapraz taşı, boyutlandır, çift yönlü ok, köşegen",
      },
      "move-down-left": { en: "Move down left", tr: "Sol aşağı taşı, uzun ok, çapraz, yön" },
      "move-down-right": { en: "Move down right", tr: "Sağ aşağı taşı, uzun ok, çapraz, yön" },
      "move-horizontal": {
        en: "Move horizontal, double, arrow",
        tr: "Yatay taşı, genişlik, çift yönlü ok, sağa sola",
      },
      "move-up-left": { en: "Move up left", tr: "Sol yukarı taşı, uzun ok, çapraz, yön" },
      "move-up-right": { en: "Move up right", tr: "Sağ yukarı taşı, uzun ok, çapraz, yön" },
      "move-vertical": {
        en: "Move vertical, double, arrow",
        tr: "Dikey taşı, yükseklik, çift yönlü ok, yukarı aşağı",
      },
      "pen-tool": {
        en: "Pen tool, vector, drawing, path",
        tr: "Dolma kalem ucu, çizim aracı, vektör, tasarım, grafik",
      },
      pencil: {
        en: "Pencil, rubber, stationery, artist",
        tr: "Kurşun kalem, yaz, düzenle, okul, çizim, kırtasiye",
      },
      "pencil-off": {
        en: "Pencil off, non-editable, locked, read-only, unmodifiable, frozen",
        tr: "Üstü çizili kurşun kalem, düzenlenemez, salt okunur, yazılamaz",
      },
      plus: {
        en: "Plus, positive, calculate, toolbar, crosshair, aim, target, scope, sight, reticule, maximum, upgrade",
        tr: "Artı, ekle, yeni, topla, matematik",
      },
      pointer: {
        en: "Pointer, mouse, hand, finger, point, pointing, index finger, tap, touch, click, select",
        tr: "İşaret eden el, tıkla, parmak, dokun, seç",
      },
      "pointer-off": {
        en: "Pointer off",
        tr: "Üstü çizili işaret eli, tıklanamaz, dokunma kapalı, seçim yok",
      },
      "spline-pointer": {
        en: "Spline pointer, node, click, pointer, target",
        tr: "İmleçli eğri, çizim aracı, düğüm, vektör",
      },
      "square-dashed": {
        en: "Square dashed, selection, square, rectangular, marquee, tool, box, region, area, region of interest",
        tr: "Kesik çizgili kare, seçim alanı, boş yer, çerçeve",
      },
      "square-dashed-mouse-pointer": {
        en: "Square dashed mouse pointer, inspector, element, mouse, click, pointer, box, browser, selector, target, dom, node",
        tr: "Kesik karede fare imleci, alan seç, tıkla, öğe seç",
      },
      "square-dashed-search": {
        en: "Square dashed search",
        tr: "Kesik karede arama, seçimde ara, büyüteç, bul",
      },
      "square-dashed-text": {
        en: "Square dashed text, find, search, selection",
        tr: "Kesik karede metin, metin seçimi, yazı alanı, bul",
      },
      "square-mouse-pointer": {
        en: "Square mouse pointer, inspector, element, mouse, click, pointer, box, browser, selector, target, dom, node",
        tr: "Karede fare imleci, tıkla, öğe seç, mouse",
      },
      "text-cursor": {
        en: "Text cursor, select, caret, type, typing, write, writing, edit, insert, input, textarea",
        tr: "Metin imleci, yazı, düzenle, yazmaya başla",
      },
      wand: {
        en: "Wand, wizard, magician, selection",
        tr: "Sihirli değnek, sihirbaz, büyü, otomatik seçim",
      },
    },
  },
  {
    id: "layout",
    name: { en: "Layout", tr: "Sayfa düzeni" },
    icons: {
      "align-center-horizontal": {
        en: "Align center horizontal, items, flex, justify",
        tr: "Yatay eksende ortala, hizalama, orta, düzen",
      },
      "align-center-vertical": {
        en: "Align center vertical, items, flex, justify",
        tr: "Dikey eksende ortala, hizalama, orta, düzen",
      },
      "align-end-horizontal": {
        en: "Align end horizontal, items, flex, justify",
        tr: "Alta hizala, hizalama, alt kenar, düzen",
      },
      "align-end-vertical": {
        en: "Align end vertical, items, flex, justify",
        tr: "Sağa hizala, hizalama, sağ kenar, düzen",
      },
      "align-horizontal-distribute-center": {
        en: "Align horizontal distribute center, items, flex, justify, space, evenly, around",
        tr: "Yatay dağıt, ortadan, hizalama, eşit aralık, düzen",
      },
      "align-horizontal-distribute-end": {
        en: "Align horizontal distribute end, items, flex, justify",
        tr: "Yatay dağıt, sağdan, hizalama, eşit aralık, düzen",
      },
      "align-horizontal-distribute-start": {
        en: "Align horizontal distribute start, items, flex, justify",
        tr: "Yatay dağıt, soldan, hizalama, eşit aralık, düzen",
      },
      "align-horizontal-justify-center": {
        en: "Align horizontal justify center, items, flex, justify",
        tr: "Yatayda ortaya topla, hizalama, ortalama, düzen",
      },
      "align-horizontal-justify-end": {
        en: "Align horizontal justify end, items, flex, justify",
        tr: "Yatayda sağa topla, hizalama, sağa yaslama, düzen",
      },
      "align-horizontal-justify-start": {
        en: "Align horizontal justify start, items, flex, justify",
        tr: "Yatayda sola topla, hizalama, sola yaslama, düzen",
      },
      "align-horizontal-space-around": {
        en: "Align horizontal space around, center, items, flex, justify, distribute, between",
        tr: "Yatayda iki yanı boşluklu, hizalama, aralık, düzen",
      },
      "align-horizontal-space-between": {
        en: "Align horizontal space between, around, items, bottom, flex, justify",
        tr: "Yatayda arası boşluklu, hizalama, aralık, düzen",
      },
      "align-start-horizontal": {
        en: "Align start horizontal, items, flex, justify",
        tr: "Üste hizala, hizalama, üst kenar, düzen",
      },
      "align-start-vertical": {
        en: "Align start vertical, items, flex, justify",
        tr: "Sola hizala, hizalama, sol kenar, düzen",
      },
      "align-vertical-distribute-center": {
        en: "Align vertical distribute center, items, flex, justify, space, evenly, around",
        tr: "Dikey dağıt, ortadan, hizalama, eşit aralık, düzen",
      },
      "align-vertical-distribute-end": {
        en: "Align vertical distribute end, items, flex, justify",
        tr: "Dikey dağıt, alttan, hizalama, eşit aralık, düzen",
      },
      "align-vertical-distribute-start": {
        en: "Align vertical distribute start, items, flex, justify",
        tr: "Dikey dağıt, üstten, hizalama, eşit aralık, düzen",
      },
      "align-vertical-justify-center": {
        en: "Align vertical justify center, items, flex, justify, distribute, between",
        tr: "Dikeyde ortaya topla, hizalama, ortalama, düzen",
      },
      "align-vertical-justify-end": {
        en: "Align vertical justify end, items, flex, justify, distribute, between",
        tr: "Dikeyde alta topla, hizalama, alta yaslama, düzen",
      },
      "align-vertical-justify-start": {
        en: "Align vertical justify start, items, flex, justify, distribute, between",
        tr: "Dikeyde üste topla, hizalama, üste yaslama, düzen",
      },
      "align-vertical-space-around": {
        en: "Align vertical space around, center, items, flex, justify, distribute, between",
        tr: "Dikeyde iki yanı boşluklu, hizalama, aralık, düzen",
      },
      "align-vertical-space-between": {
        en: "Align vertical space between, center, items, flex, justify, distribute, between",
        tr: "Dikeyde arası boşluklu, hizalama, aralık, düzen",
      },
      "app-window": {
        en: "App window, application, app, window, gui, interface, modal, popup, menu bar, pane, executable, instance, integration, software",
        tr: "Uygulama penceresi, program, yazılım, ekran, arayüz",
      },
      "app-window-mac": {
        en: "App window mac, preferences, macos, osx, desktop, title bar, traffic lights, close button, minimize, maximize, native app",
        tr: "Mac uygulama penceresi, program, masaüstü, macos, ekran",
      },
      "app-window-mac-minus": {
        en: "App window mac minus, close, uninstall, collapse",
        tr: "Mac penceresi çıkar, kapat, program kaldır, küçült",
      },
      "app-window-mac-plus": {
        en: "App window mac plus, open, install, tab, expand",
        tr: "Mac penceresi ekle, yeni pencere, program aç, yükle, sekme",
      },
      "app-window-mac-x": {
        en: "App window mac x, uninstall, crash, quit",
        tr: "Çarpılı Mac penceresi, kapat, program sil, çökme, çıkış",
      },
      blocks: {
        en: "Blocks, addon, plugin, integration, extension, package, build, stack, toys, kids, children, learning, squares, corner",
        tr: "Bloklar, eklenti, entegrasyon, oyuncak, çocuk, modül, lego",
      },
      "circle-ellipsis": {
        en: "Circle ellipsis, ellipsis, et cetera, etc, loader, loading, progress, pending, throbber, menu, options, operator, code, spread, rest, more, further, extra, overflow, dots, …, ...",
        tr: "Dairede üç nokta, diğer, menü, seçenekler, bekliyor",
      },
      "circle-list": {
        en: "Circle list, bullets, unordered, items, menu, navigation, view, button",
        tr: "Dairede liste, menü, maddeler, görünüm",
      },
      dock: {
        en: "Dock, desktop, applications, launch, home, menu bar, line, macos, osx",
        tr: "Uygulama çubuğu, masaüstü, dock, kısayollar, mac",
      },
      ellipsis: {
        en: "Ellipsis, et cetera, etc, loader, loading, progress, pending, throbber, menu, options, operator, code, coding, spread, rest, more, further, extra, overflow, dots, …, ..., meatball menu, three dots, 3 dots",
        tr: "Üç nokta, diğer, menü, devamı, seçenekler",
      },
      "ellipsis-vertical": {
        en: "Ellipsis vertical, menu, options, spread, more, further, extra, overflow, dots, …, ..., kebab, kebab menu, three dots, 3 dots",
        tr: "Dikey üç nokta, diğer, menü, seçenekler",
      },
      expand: {
        en: "Expand, scale, fullscreen, maximize, minimize, contract",
        tr: "Genişlet, büyüt, tam ekran, yay",
      },
      funnel: { en: "Funnel, filter, hopper", tr: "Huni, filtre, süz, satış hunisi, ele" },
      "funnel-plus": { en: "Funnel plus", tr: "Filtre ekle, huni, süz, yeni filtre" },
      "funnel-x": { en: "Funnel x", tr: "Filtreyi temizle, huni, filtreyi kaldır, iptal" },
      "grid-2x2-check": { en: "Grid 2x2 check, data", tr: "Onaylı ızgara, tablo, veri, tamam" },
      "grid-2x2-plus": { en: "Grid 2x2 plus, data", tr: "Izgaraya ekle, tablo, yeni hücre, veri" },
      "grid-2x2-x": { en: "Grid 2x2 x, data", tr: "Çarpılı ızgara, tablo, sil, veri" },
      grip: { en: "Grip, grab, dots, handle, move, drag", tr: "Tutamaç, sürükle, taşı, noktalar" },
      "grip-horizontal": { en: "Grip horizontal", tr: "Yatay tutamaç, sürükle, taşı, noktalar" },
      "grip-vertical": { en: "Grip vertical", tr: "Dikey tutamaç, sürükle, taşı, noktalar" },
      "layout-panel-top": {
        en: "Layout panel top, window, webpage, section, grid, template, structure",
        tr: "Üst panelli düzen, sayfa düzeni, bölüm, web sayfası",
      },
      "layout-template": {
        en: "Layout template, window, webpage, block, section",
        tr: "Sayfa şablonu, düzen, web sayfası, bölüm",
      },
      "list-filter": { en: "List filter", tr: "Liste filtresi, süz, sırala, ele" },
      "list-filter-plus": {
        en: "List filter plus, filter",
        tr: "Liste filtresi ekle, süz, yeni filtre, ele",
      },
      "list-sort-ascending": {
        en: "List sort ascending, list, organization, categories, presentation",
        tr: "Artan sıralı liste, sırala, küçükten büyüğe, düzen",
      },
      "list-sort-descending": {
        en: "List sort descending, list, organization, categories, presentation",
        tr: "Azalan sıralı liste, sırala, büyükten küçüğe, düzen",
      },
      menu: {
        en: "Menu, bars, navigation, hamburger, options",
        tr: "Menü, seçenekler, üç çizgi, gezinme",
      },
      "panel-bottom": {
        en: "Panel bottom, drawer, dock",
        tr: "Alt panel, çekmece, düzen, pencere",
      },
      "panel-bottom-close": {
        en: "Panel bottom close, hide, chevron, down",
        tr: "Alt paneli kapat, gizle, düzen, çekmece",
      },
      "panel-bottom-dashed": {
        en: "Panel bottom dashed, show, reveal, padding, margin, guide, layout, bleed",
        tr: "Kesik çizgili alt panel, düzen, kılavuz, taşma payı",
      },
      "panel-bottom-open": {
        en: "Panel bottom open, show, reveal, chevron, up",
        tr: "Alt paneli aç, göster, düzen, çekmece",
      },
      "panel-left": {
        en: "Panel left, primary, drawer",
        tr: "Sol panel, kenar çubuğu, düzen, menü",
      },
      "panel-left-close": {
        en: "Panel left close, hide, chevron, <",
        tr: "Sol paneli kapat, kenar çubuğunu gizle, düzen, menü",
      },
      "panel-left-dashed": {
        en: "Panel left dashed, sidebar, show, reveal, padding, margin, guide, layout, bleed",
        tr: "Kesik çizgili sol panel, kenar çubuğu, düzen, kılavuz",
      },
      "panel-left-open": {
        en: "Panel left open, show, reveal, chevron, right, >",
        tr: "Sol paneli aç, kenar çubuğunu göster, düzen, menü",
      },
      "panel-left-right-dashed": {
        en: "Panel left right dashed, sidebar, show, reveal, padding, margin, guide, layout, vertical, bleed",
        tr: "Kesik yan paneller, kenar çubuğu, düzen, kılavuz, sol sağ",
      },
      "panel-right": {
        en: "Panel right, sidebar, secondary, drawer",
        tr: "Sağ panel, kenar çubuğu, düzen, ayrıntı",
      },
      "panel-right-close": {
        en: "Panel right close, hide, chevron, >",
        tr: "Sağ paneli kapat, kenar çubuğunu gizle, düzen",
      },
      "panel-right-dashed": {
        en: "Panel right dashed, show, reveal, padding, margin, guide, layout, bleed",
        tr: "Kesik çizgili sağ panel, kenar çubuğu, düzen, kılavuz",
      },
      "panel-right-open": {
        en: "Panel right open, show, reveal, chevron, left, <",
        tr: "Sağ paneli aç, kenar çubuğunu göster, düzen",
      },
      "panel-top": {
        en: "Panel top, drawer, browser, webpage",
        tr: "Üst panel, menü çubuğu, düzen, tarayıcı",
      },
      "panel-top-bottom-dashed": {
        en: "Panel top bottom dashed, sidebar, primary, show, reveal, padding, margin, guide, layout, horizontal, bleed",
        tr: "Kesik üst alt paneller, düzen, kılavuz, taşma payı",
      },
      "panel-top-close": {
        en: "Panel top close, menu bar, hide, chevron, up",
        tr: "Üst paneli kapat, menü çubuğunu gizle, düzen",
      },
      "panel-top-dashed": {
        en: "Panel top dashed, menu bar, show, reveal, padding, margin, guide, layout, bleed",
        tr: "Kesik çizgili üst panel, menü çubuğu, düzen, kılavuz",
      },
      "panel-top-open": {
        en: "Panel top open, menu bar, show, reveal, chevron, down",
        tr: "Üst paneli aç, menü çubuğunu göster, düzen",
      },
      "panels-left-bottom": {
        en: "Panels left bottom, drawers, sidebar, primary",
        tr: "Sol ve alt paneller, düzen, kenar çubuğu, pencere",
      },
      "panels-right-bottom": {
        en: "Panels right bottom, drawers, sidebar, secondary",
        tr: "Sağ ve alt paneller, düzen, kenar çubuğu, pencere",
      },
      "separator-horizontal": {
        en: "Separator horizontal, move, split",
        tr: "Yatay ayraç, bölme, çizgi, ayır",
      },
      "separator-vertical": {
        en: "Separator vertical, move, split",
        tr: "Dikey ayraç, bölme, çizgi, ayır",
      },
      shrink: {
        en: "Shrink, scale, fullscreen",
        tr: "Daralt, küçült, içe doğru, tam ekrandan çık",
      },
      "square-list": {
        en: "Square list, bullets, unordered, items, menu, navigation, view, toolbar, button",
        tr: "Karede liste, menü, maddeler, görünüm",
      },
      "square-menu": {
        en: "Square menu, bars, navigation, hamburger, options, menu bar, panel",
        tr: "Karede menü, seçenekler, üç çizgi, gezinme",
      },
      "square-square": {
        en: "Square square, float, rectangle",
        tr: "Karede kare, iç içe, yüzen pencere, şekil",
      },
      "square-text": {
        en: "Square text, content, note, document, body, copy, article, square, container, block, card, placeholder, log, page, paper, sheet, list, script, code, editor",
        tr: "Karede metin, not, yazı, makale, içerik",
      },
      "square-text-align-bottom-center": {
        en: "Square text align bottom center, alignment, text box, table cell",
        tr: "Metin altta ortada, hizalama, metin kutusu, hücre",
      },
      "square-text-align-bottom-left": {
        en: "Square text align bottom left, alignment, text box, table cell",
        tr: "Metin sol altta, hizalama, metin kutusu, hücre",
      },
      "square-text-align-bottom-right": {
        en: "Square text align bottom right, alignment, text box, table cell",
        tr: "Metin sağ altta, hizalama, metin kutusu, hücre",
      },
      "square-text-align-middle-center": {
        en: "Square text align middle center, alignment, text box, table cell",
        tr: "Metin tam ortada, hizalama, metin kutusu, hücre",
      },
      "square-text-align-middle-left": {
        en: "Square text align middle left, alignment, text box, table cell",
        tr: "Metin solda ortada, hizalama, metin kutusu, hücre",
      },
      "square-text-align-middle-right": {
        en: "Square text align middle right, alignment, text box, table cell",
        tr: "Metin sağda ortada, hizalama, metin kutusu, hücre",
      },
      "square-text-align-top-center": {
        en: "Square text align top center, alignment, text box, table cell",
        tr: "Metin üstte ortada, hizalama, metin kutusu, hücre",
      },
      "square-text-align-top-left": {
        en: "Square text align top left, alignment, text box, table cell",
        tr: "Metin sol üstte, hizalama, metin kutusu, hücre",
      },
      "square-text-align-top-right": {
        en: "Square text align top right, alignment, text box, table cell",
        tr: "Metin sağ üstte, hizalama, metin kutusu, hücre",
      },
      "stretch-horizontal": {
        en: "Stretch horizontal, items, flex, justify, distribute",
        tr: "Yatay esnet, genişlet, doldur, düzen",
      },
      "stretch-vertical": {
        en: "Stretch vertical, items, flex, justify, distribute",
        tr: "Dikey esnet, uzat, doldur, düzen",
      },
      "text-cursor-input": {
        en: "Text cursor input, select",
        tr: "Metin giriş alanı, yazı kutusu, form, yeniden adlandır",
      },
      "toggle-left": {
        en: "Toggle left, on, off, switch, boolean",
        tr: "Kapalı anahtar düğmesi, kapat, devre dışı, ayar",
      },
      "toggle-right": {
        en: "Toggle right, on, off, switch, boolean",
        tr: "Açık anahtar düğmesi, aç, etkin, ayar",
      },
    },
  },
  {
    id: "arrows",
    name: { en: "Arrows", tr: "Oklar" },
    icons: {
      "arrow-big-down": {
        en: "Arrow big down, backwards, reverse",
        tr: "Büyük aşağı ok, alt, iniş, yön",
      },
      "arrow-big-down-dash": {
        en: "Arrow big down dash, slow, download",
        tr: "Çizgili büyük aşağı ok, indir, yavaş, alt, yön",
      },
      "arrow-big-left": {
        en: "Arrow big left, previous, indicate turn",
        tr: "Büyük sol ok, önceki, geri, yön",
      },
      "arrow-big-left-dash": {
        en: "Arrow big left dash, turn, corner",
        tr: "Çizgili büyük sol ok, dönüş, geri, yön",
      },
      "arrow-big-right": {
        en: "Arrow big right, next, indicate turn",
        tr: "Büyük sağ ok, sonraki, ileri, yön",
      },
      "arrow-big-right-dash": {
        en: "Arrow big right dash, turn, corner",
        tr: "Çizgili büyük sağ ok, dönüş, ileri, yön",
      },
      "arrow-big-up": {
        en: "Arrow big up, shift, keyboard, button, mac, capitalize, capitalise, forward",
        tr: "Büyük yukarı ok, üst, büyük harf, klavye, yön",
      },
      "arrow-big-up-dash": {
        en: "Arrow big up dash, caps lock, capitals, faster, speed, boost",
        tr: "Çizgili büyük yukarı ok, hızlı, büyük harf kilidi, yükselt, yön",
      },
      "arrow-down": { en: "Arrow down, backwards, reverse", tr: "Aşağı ok, alt, iniş, düşüş, yön" },
      "arrow-down-0-1": {
        en: "Arrow down 0 1",
        tr: "0-1 sıralama, aşağı ok, sayı, küçükten büyüğe, artan",
      },
      "arrow-down-1-0": {
        en: "Arrow down 1 0",
        tr: "1-0 sıralama, aşağı ok, sayı, büyükten küçüğe, azalan",
      },
      "arrow-down-a-z": {
        en: "Arrow down a z, alphabetical",
        tr: "A-Z sıralama, aşağı ok, alfabetik, harf, sırala",
      },
      "arrow-down-from-line": {
        en: "Arrow down from line, download",
        tr: "Çizgiden inen ok, indir, aşağı, dışarı",
      },
      "arrow-down-left": { en: "Arrow down left", tr: "Sol aşağı ok, çapraz, köşe, yön" },
      "arrow-down-narrow-wide": {
        en: "Arrow down narrow wide",
        tr: "Dardan genişe, aşağı ok, sıralama, artan, filtre",
      },
      "arrow-down-right": { en: "Arrow down right", tr: "Sağ aşağı ok, çapraz, köşe, düşüş, yön" },
      "arrow-down-to-dot": {
        en: "Arrow down to dot, waypoint, location, step, into",
        tr: "Noktaya inen ok, konum, hedef, adım, varış",
      },
      "arrow-down-to-line": {
        en: "Arrow down to line, behind, download, git, version control",
        tr: "Çizgiye inen ok, indir, kaydet, aşağı, sona git",
      },
      "arrow-down-up": {
        en: "Arrow down up, bidirectional, two-way, 2-way, swap, switch, network, traffic, flow, mobile data, internet, move",
        tr: "Aşağı ve yukarı oklar, değiştir, çift yönlü, veri trafiği, takas",
      },
      "arrow-down-wide-narrow": {
        en: "Arrow down wide narrow",
        tr: "Genişten dara, aşağı ok, sıralama, azalan, filtre",
      },
      "arrow-down-z-a": {
        en: "Arrow down z a, alphabetical, reverse",
        tr: "Z-A sıralama, aşağı ok, ters alfabetik, harf, sırala",
      },
      "arrow-left": { en: "Arrow left, previous, <-", tr: "Sol ok, geri, önceki, yön" },
      "arrow-left-from-line": {
        en: "Arrow left from line, <-|",
        tr: "Çizgiden sola ok, geri, dışarı, yön",
      },
      "arrow-left-right": {
        en: "Arrow left right, bidirectional, two-way, 2-way, swap, switch, transaction, reorder, move, <-, ->",
        tr: "Sol ve sağ oklar, değiştir, takas, aktarım, çift yönlü, işlem",
      },
      "arrow-left-to-line": {
        en: "Arrow left to line, |<-",
        tr: "Çizgiye giden sol ok, başa git, en sol, yön",
      },
      "arrow-right": { en: "Arrow right, next, ->", tr: "Sağ ok, ileri, sonraki, devam, yön" },
      "arrow-right-from-line": {
        en: "Arrow right from line, export, |->",
        tr: "Çizgiden sağa ok, dışa aktar, çıkış, yön",
      },
      "arrow-right-left": {
        en: "Arrow right left, bidirectional, two-way, 2-way, swap, switch, transaction, reorder, move, <-, ->",
        tr: "Sağ ve sol oklar, değiştir, takas, aktarım, çift yönlü, işlem",
      },
      "arrow-right-to-line": {
        en: "Arrow right to line, tab, keyboard, mac, indent, ->|",
        tr: "Çizgiye giden sağ ok, sona git, sekme tuşu, girinti, yön",
      },
      "arrow-up": { en: "Arrow up, forward", tr: "Yukarı ok, üst, çıkış, artış, yön" },
      "arrow-up-0-1": { en: "Arrow up 0 1", tr: "0-1 sıralama, yukarı ok, sayı, artan, sırala" },
      "arrow-up-1-0": { en: "Arrow up 1 0", tr: "1-0 sıralama, yukarı ok, sayı, azalan, sırala" },
      "arrow-up-a-z": {
        en: "Arrow up a z, alphabetical",
        tr: "A-Z sıralama, yukarı ok, alfabetik, harf, sırala",
      },
      "arrow-up-down": {
        en: "Arrow up down, bidirectional, two-way, 2-way, swap, switch, network, mobile data, internet, move",
        tr: "Yukarı ve aşağı oklar, değiştir, çift yönlü, taşı, sırala, takas",
      },
      "arrow-up-from-dot": {
        en: "Arrow up from dot, step, out",
        tr: "Noktadan çıkan ok, başlangıç, adım, kalkış",
      },
      "arrow-up-from-line": {
        en: "Arrow up from line, upload, git, version control, push",
        tr: "Çizgiden çıkan ok, yükle, gönder, yukarı",
      },
      "arrow-up-left": { en: "Arrow up left", tr: "Sol yukarı ok, çapraz, köşe, yön" },
      "arrow-up-narrow-wide": {
        en: "Arrow up narrow wide",
        tr: "Dardan genişe, yukarı ok, sıralama, artan, filtre",
      },
      "arrow-up-right": {
        en: "Arrow up right",
        tr: "Sağ yukarı ok, çapraz, bağlantı aç, artış, yön",
      },
      "arrow-up-to-line": {
        en: "Arrow up to line, upload",
        tr: "Çizgiye çıkan ok, yükle, başa git, en üst",
      },
      "arrow-up-wide-narrow": {
        en: "Arrow up wide narrow",
        tr: "Genişten dara, yukarı ok, sıralama, azalan, filtre",
      },
      "arrow-up-z-a": {
        en: "Arrow up z a, alphabetical, reverse",
        tr: "Z-A sıralama, yukarı ok, ters alfabetik, harf, sırala",
      },
      "arrows-from-axis-dashed-horizontal": {
        en: "Arrows from axis dashed horizontal",
        tr: "Kesik yataydan ayrılan oklar, eksen, genişlet, uzaklaş",
      },
      "arrows-from-axis-dashed-vertical": {
        en: "Arrows from axis dashed vertical",
        tr: "Kesik dikeyden ayrılan oklar, eksen, genişlet, uzaklaş",
      },
      "arrows-from-axis-horizontal": {
        en: "Arrows from axis horizontal",
        tr: "Yatay eksenden ayrılan oklar, genişlet, uzaklaş, aç",
      },
      "arrows-from-axis-vertical": {
        en: "Arrows from axis vertical",
        tr: "Dikey eksenden ayrılan oklar, genişlet, uzaklaş, aç",
      },
      "arrows-to-axis-dashed-horizontal": {
        en: "Arrows to axis dashed horizontal",
        tr: "Kesik yatayda birleşen oklar, eksen, daralt, yaklaş",
      },
      "arrows-to-axis-dashed-vertical": {
        en: "Arrows to axis dashed vertical",
        tr: "Kesik dikeyde birleşen oklar, eksen, daralt, yaklaş",
      },
      "arrows-to-axis-horizontal": {
        en: "Arrows to axis horizontal",
        tr: "Yatay eksende birleşen oklar, daralt, yaklaş, sıkıştır",
      },
      "arrows-to-axis-vertical": {
        en: "Arrows to axis vertical",
        tr: "Dikey eksende birleşen oklar, daralt, yaklaş, sıkıştır",
      },
      "arrows-up-from-line": {
        en: "Arrows up from line, orientation, this way up, package, box, fragile, postage, shipping",
        tr: "Çizgiden çıkan iki ok, bu taraf yukarı, koli, kargo, kırılır, paketleme",
      },
      "chevron-down": {
        en: "Chevron down, backwards, reverse, slow, dropdown",
        tr: "Aşağı ok ucu, açılır menü, alt, genişlet",
      },
      "chevron-first": {
        en: "Chevron first, previous, music",
        tr: "İlke git, başa dön, önceki, ilk sayfa, müzik",
      },
      "chevron-last": {
        en: "Chevron last, skip, next, music",
        tr: "Sona git, atla, sonraki, son sayfa, müzik",
      },
      "chevron-left": {
        en: "Chevron left, previous, less than, fewer, menu, <",
        tr: "Sol ok ucu, geri, önceki, küçüktür",
      },
      "chevron-right": {
        en: "Chevron right, next, more than, greater, menu, code, coding, command line, terminal, prompt, shell, >",
        tr: "Sağ ok ucu, ileri, sonraki, büyüktür, menü",
      },
      "chevron-up": {
        en: "Chevron up, caret, keyboard, mac, control, ctrl, superscript, exponential, power, ahead, fast, ^, dropdown",
        tr: "Yukarı ok ucu, üst, kapat, daralt",
      },
      "chevrons-down": {
        en: "Chevrons down, backwards, reverse, slower",
        tr: "Çift aşağı ok ucu, en alta, hızlı in, aşağı kaydır",
      },
      "chevrons-down-up": {
        en: "Chevrons down up",
        tr: "Dikeyde birleşen ok uçları, daralt, kapat, küçült",
      },
      "chevrons-down-up-offset": {
        en: "Chevrons down up offset, bidirectional, two-way, 2-way, swap, switch, offset, stream, streaming, remote, io, input, output, transfer, balance, ups and downs, fluctuations",
        tr: "Kaydırılmış dikey ok uçları, değiştir, takas, çift yönlü, akış",
      },
      "chevrons-from-axis-dashed-horizontal": {
        en: "Chevrons from axis dashed horizontal",
        tr: "Kesik yataydan ayrılan uçlar, eksen, genişlet, uzaklaş",
      },
      "chevrons-from-axis-dashed-vertical": {
        en: "Chevrons from axis dashed vertical",
        tr: "Kesik dikeyden ayrılan uçlar, eksen, genişlet, uzaklaş",
      },
      "chevrons-from-axis-horizontal": {
        en: "Chevrons from axis horizontal",
        tr: "Yatay eksenden ayrılan uçlar, genişlet, uzaklaş, aç",
      },
      "chevrons-from-axis-vertical": {
        en: "Chevrons from axis vertical",
        tr: "Dikey eksenden ayrılan uçlar, genişlet, uzaklaş, aç",
      },
      "chevrons-left": {
        en: "Chevrons left, turn, corner",
        tr: "Çift sol ok ucu, geri sar, en başa, dönüş",
      },
      "chevrons-left-right": {
        en: "Chevrons left right",
        tr: "Yatayda ayrılan ok uçları, genişlet, yatay kaydır, aç",
      },
      "chevrons-right": {
        en: "Chevrons right, turn, corner",
        tr: "Çift sağ ok ucu, ileri sar, en sona, dönüş",
      },
      "chevrons-right-left": {
        en: "Chevrons right left",
        tr: "Yatayda birleşen ok uçları, daralt, sıkıştır, kapat",
      },
      "chevrons-right-left-offset": {
        en: "Chevrons right left offset, bidirectional, two-way, 2-way, swap, switch, offset, remote, connection, session, ssh, terminal, code editor, programming",
        tr: "Kaydırılmış yatay ok uçları, değiştir, takas, uzak bağlantı, çift yönlü",
      },
      "chevrons-to-axis-dashed-horizontal": {
        en: "Chevrons to axis dashed horizontal",
        tr: "Kesik yatayda birleşen uçlar, eksen, daralt, yaklaş",
      },
      "chevrons-to-axis-dashed-vertical": {
        en: "Chevrons to axis dashed vertical",
        tr: "Kesik dikeyde birleşen uçlar, eksen, daralt, yaklaş",
      },
      "chevrons-to-axis-horizontal": {
        en: "Chevrons to axis horizontal",
        tr: "Yatay eksende birleşen uçlar, daralt, yaklaş, sıkıştır",
      },
      "chevrons-to-axis-vertical": {
        en: "Chevrons to axis vertical",
        tr: "Dikey eksende birleşen uçlar, daralt, yaklaş, sıkıştır",
      },
      "chevrons-up": {
        en: "Chevrons up, forward, ahead, faster, speed, boost",
        tr: "Çift yukarı ok ucu, en üste, hızlı çık, yükselt, hız",
      },
      "chevrons-up-down": {
        en: "Chevrons up down",
        tr: "Dikeyde ayrılan ok uçları, genişlet, sırala, seç",
      },
      "circle-arrow-down": {
        en: "Circle arrow down, backwards, reverse, sign, button",
        tr: "Dairede aşağı ok, indir, alt, düğme",
      },
      "circle-arrow-down-left-exit": {
        en: "Circle arrow down left exit",
        tr: "Daireden sol aşağı çıkış, ok, çapraz, dışarı, gelen",
      },
      "circle-arrow-down-right-exit": {
        en: "Circle arrow down right exit",
        tr: "Daireden sağ aşağı çıkış, ok, çapraz, dışarı",
      },
      "circle-arrow-left": {
        en: "Circle arrow left, previous, sign, turn, button, <-",
        tr: "Dairede sol ok, geri, önceki, düğme",
      },
      "circle-arrow-right": {
        en: "Circle arrow right, next, sign, turn, button, ->",
        tr: "Dairede sağ ok, ileri, sonraki, devam, düğme",
      },
      "circle-arrow-up": {
        en: "Circle arrow up, forward, sign, button",
        tr: "Dairede yukarı ok, gönder, üst, düğme",
      },
      "circle-arrow-up-left-exit": {
        en: "Circle arrow up left exit, keyboard, button, escape",
        tr: "Daireden sol yukarı çıkış, ok, çapraz, kaçış tuşu",
      },
      "circle-arrow-up-right-exit": {
        en: "Circle arrow up right exit",
        tr: "Daireden sağ yukarı çıkış, ok, çapraz, bağlantı aç, dışarı",
      },
      "circle-chevron-down": {
        en: "Circle chevron down, back, menu",
        tr: "Dairede aşağı ok ucu, açılır menü, alt, düğme",
      },
      "circle-chevron-left": {
        en: "Circle chevron left, previous, less than, fewer, menu, <",
        tr: "Dairede sol ok ucu, geri, önceki, düğme",
      },
      "circle-chevron-right": {
        en: "Circle chevron right, back, more than, greater, menu, >",
        tr: "Dairede sağ ok ucu, ileri, sonraki, düğme",
      },
      "circle-chevron-up": {
        en: "Circle chevron up, caret, ahead, menu, ^",
        tr: "Dairede yukarı ok ucu, üst, menü, düğme",
      },
      "circle-chevrons-down": {
        en: "Circle chevrons down, bottom, page, scroll, jump, caret, button, skip, feed, chat, pagination, fast, media",
        tr: "Dairede çift aşağı ok, en alta, kaydır, atla",
      },
      "circle-chevrons-up": {
        en: "Circle chevrons up, top, page, back to top, scroll, jump, caret, button, skip, pagination, fast, fast scroll, rewind, jump to start, floating action button, anchor, timeline",
        tr: "Dairede çift yukarı ok, en üste, başa dön, kaydır",
      },
      "circle-fading-arrow-up": {
        en: "Circle fading arrow up, up, upgrade, improve, circle, button",
        tr: "Solan dairede yukarı ok, güncelleme, yükselt, yeni sürüm",
      },
      "corner-down-left": {
        en: "Corner down left, arrow, return",
        tr: "Aşağıdan sola dönen ok, enter tuşu, giriş, alt satır, dönüş",
      },
      "corner-down-right": {
        en: "Corner down right, arrow, indent, tab",
        tr: "Aşağıdan sağa dönen ok, alt öğe, girinti, dönüş",
      },
      "corner-left-down": {
        en: "Corner left down, arrow",
        tr: "Soldan aşağı dönen ok, dönüş, köşe, yön",
      },
      "corner-left-up": {
        en: "Corner left up, arrow",
        tr: "Soldan yukarı dönen ok, dönüş, köşe, yön",
      },
      "corner-right-down": {
        en: "Corner right down, arrow",
        tr: "Sağdan aşağı dönen ok, dönüş, köşe, yön",
      },
      "corner-right-up": {
        en: "Corner right up, arrow",
        tr: "Sağdan yukarı dönen ok, dönüş, köşe, yön",
      },
      "corner-up-left": {
        en: "Corner up left, arrow",
        tr: "Yukarıdan sola dönen ok, yanıtla, geri al, dönüş",
      },
      "corner-up-right": {
        en: "Corner up right, arrow",
        tr: "Yukarıdan sağa dönen ok, ilet, yinele, dönüş",
      },
      delete: {
        en: "Delete, backspace, remove",
        tr: "Geri sil tuşu, klavye, silme, backspace, kaldır",
      },
      "iteration-ccw": {
        en: "Iteration ccw, arrow, right",
        tr: "Saatin tersine döngü, tekrar, yineleme, dönüş",
      },
      "iteration-cw": {
        en: "Iteration cw, arrow, left",
        tr: "Saat yönünde döngü, tekrar, yineleme, dönüş",
      },
      merge: {
        en: "Merge, combine, join, unite",
        tr: "Yolları birleştir, kavuşma, tek yol, bir araya getir",
      },
      "move-down": { en: "Move down", tr: "Aşağı taşı, uzun ok, alt, yön" },
      "move-left": { en: "Move left, back", tr: "Sola taşı, uzun ok, geri, yön" },
      "move-right": { en: "Move right, trend flat", tr: "Sağa taşı, uzun ok, ileri, yön" },
      "move-up": { en: "Move up", tr: "Yukarı taşı, uzun ok, üst, yön" },
      redo: {
        en: "Redo, undo, rerun, history",
        tr: "Yinele, ileri al, tekrar yap, geri almayı iptal",
      },
      "redo-2": { en: "Redo 2", tr: "Kıvrık yinele oku, ileri al, tekrar yap, ilet" },
      "redo-dot": {
        en: "Redo dot, redo, step, over, forward",
        tr: "Noktalı yinele oku, adım atla, ileri, tekrar",
      },
      "refresh-ccw": {
        en: "Refresh ccw, arrows, rotate, circular",
        tr: "Saatin tersine yenile, yenile, eşitle, döngü, güncelle",
      },
      "refresh-ccw-dot": {
        en: "Refresh ccw dot, issue, code, coding, version control",
        tr: "Noktalı yenile, yenile, döngü, yeniden açılan konu",
      },
      "refresh-cw": {
        en: "Refresh cw, rotate, arrows, circular",
        tr: "Yenile, güncelle, eşitle, tekrar yükle, döngü",
      },
      "refresh-cw-off": {
        en: "Refresh cw off, no, stop, error, disconnect, ignore",
        tr: "Yenileme kapalı, eşitleme yok, güncelleme durdu, bağlantı kesik",
      },
      split: {
        en: "Split, break, disband, divide, separate, branch, disunite",
        tr: "Yolları ayır, böl, çatallan, ayrıl, dallan",
      },
      "square-arrow-down": {
        en: "Square arrow down, backwards, reverse, sign, keyboard, button",
        tr: "Karede aşağı ok, indir, alt, düğme",
      },
      "square-arrow-down-exit": {
        en: "Square arrow down exit, pour, empty, cell",
        tr: "Kareden aşağı çıkış, ok, boşalt, dışarı",
      },
      "square-arrow-down-left": {
        en: "Square arrow down left, sign, keyboard, button, turn",
        tr: "Karede sol aşağı ok, çapraz, yön, düğme",
      },
      "square-arrow-down-left-enter": {
        en: "Square arrow down left enter, exit, close, return, dock",
        tr: "Kareye sağ üstten giriş, çapraz ok, geri dön, içeri",
      },
      "square-arrow-down-left-exit": {
        en: "Square arrow down left exit",
        tr: "Kareden sol aşağı çıkış, çapraz ok, dışarı, yön",
      },
      "square-arrow-down-right": {
        en: "Square arrow down right, sign, keyboard, button, turn",
        tr: "Karede sağ aşağı ok, çapraz, yön, düğme",
      },
      "square-arrow-down-right-enter": {
        en: "Square arrow down right enter",
        tr: "Kareye sol üstten giriş, çapraz ok, içeri, yön",
      },
      "square-arrow-down-right-exit": {
        en: "Square arrow down right exit",
        tr: "Kareden sağ aşağı çıkış, çapraz ok, dışarı, yön",
      },
      "square-arrow-left": {
        en: "Square arrow left, previous, sign, keyboard, button, <-",
        tr: "Karede sol ok, geri, önceki, düğme",
      },
      "square-arrow-left-enter": {
        en: "Square arrow left enter, reverse, back, <-, cell, split",
        tr: "Kareye sağdan giriş, sol ok, geri, içeri",
      },
      "square-arrow-left-exit": {
        en: "Square arrow left exit, back, reverse, <-",
        tr: "Kareden sola çıkış, ok, geri, dışarı",
      },
      "square-arrow-right": {
        en: "Square arrow right, next, west, sign, keyboard, button, ->",
        tr: "Karede sağ ok, ileri, sonraki, düğme",
      },
      "square-arrow-up": {
        en: "Square arrow up, forward, sign, keyboard, button",
        tr: "Karede yukarı ok, üst, gönder, düğme",
      },
      "square-arrow-up-enter": {
        en: "Square arrow up enter, project, cast, screen, projection, presentation, cell",
        tr: "Kareye alttan giriş, yukarı ok, ekrana yansıt, içeri",
      },
      "square-arrow-up-left": {
        en: "Square arrow up left, sign, keyboard, button",
        tr: "Karede sol yukarı ok, çapraz, yön, düğme",
      },
      "square-arrow-up-left-enter": {
        en: "Square arrow up left enter, merging",
        tr: "Kareye sağ alttan giriş, çapraz ok, birleştir, içeri",
      },
      "square-arrow-up-left-exit": {
        en: "Square arrow up left exit",
        tr: "Kareden sol yukarı çıkış, çapraz ok, dışarı, yön",
      },
      "square-arrow-up-right-enter": {
        en: "Square arrow up right enter, contract",
        tr: "Kareye sol alttan giriş, çapraz ok, daralt, içeri",
      },
      "square-chevron-down": {
        en: "Square chevron down, back, menu, panel",
        tr: "Karede aşağı ok ucu, açılır menü, alt, düğme",
      },
      "square-chevron-left": {
        en: "Square chevron left, previous, less than, fewer, menu, panel, button, keyboard, <",
        tr: "Karede sol ok ucu, geri, önceki, düğme",
      },
      "square-chevron-right": {
        en: "Square chevron right, next, more than, greater, menu, panel, code, coding, command line, terminal, prompt, shell, console, >",
        tr: "Karede sağ ok ucu, ileri, sonraki, düğme",
      },
      undo: { en: "Undo, redo, rerun, history", tr: "Geri al, önceki hal, vazgeç, düzelt" },
      "undo-2": {
        en: "Undo 2, back, return, reverse, revert, direction, u-turn",
        tr: "Kıvrık geri al oku, geri dön, iade, vazgeç, u dönüşü",
      },
      "undo-dot": {
        en: "Undo dot, step, back",
        tr: "Noktalı geri al oku, adım geri, önceki, vazgeç",
      },
    },
  },
];
