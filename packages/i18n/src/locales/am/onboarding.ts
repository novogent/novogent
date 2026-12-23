import type { Translated } from "../../translation";

export const onboarding: Translated = {
  skip: "ዝለል",
  welcome: {
    title: "ከNovogent ጋር ይተዋወቁ",
    body: "በራስዎ ኮምፒውተር ላይ የሚሠሩልዎ ቦቶች።",
    start: "ጀምር",
  },
  look: {
    title: "እንደሚመችዎ ያስተካክሉት",
    body: "ቋንቋ እና መልክ ይምረጡ። በማንኛውም ጊዜ በቅንብሮች ውስጥ መቀየር ይችላሉ።",
    detected: "ከዚህ መሣሪያ ቋንቋ የተወሰደ።",
    fallback: "Novogent የዚህን መሣሪያ ቋንቋ ገና ስለማይደግፍ በእንግሊዝኛ ይጀምራል።",
    continue: "ቀጥል",
  },
  ready: {
    title: "በመዘጋጀት ላይ",
    body: "Novogent ከHermes ጋር እየተገናኘ ነው።",
    slow: "አሁንም በሂደት ላይ ነው። የመጀመሪያው ጅምር አንድ ወይም ሁለት ደቂቃ ሊወስድ ይችላል።",
    failedTitle: "ከHermes ጋር መገናኘት አልተቻለም",
    failedBody: "የNovogent ሰርቨር ከHermes ጋር መገናኘት አልቻለም። Hermes እየሠራ መሆኑን ያረጋግጡና እንደገና ይሞክሩ።",
    retry: "እንደገና ሞክር",
    later: "ለአሁን ዝለል",
  },
  connect: {
    title: "ሞዴል ያገናኙ",
    body: "ቦቶችዎ የሚያስቡበት ሞዴል ያስፈልጋቸዋል። በማንኛውም ጊዜ በቅንብሮች ውስጥ መቀየር ይችላሉ።",
    checking: "Hermes ሊጠቀምበት መቻሉን በመፈተሽ ላይ…",
    unusable:
      "{{name}} ተገናኝቷል፤ ግን Hermes ገና ሊጠቀምበት አልቻለም። ሌላ መንገድ ይሞክሩ፣ ወይም ይዝለሉትና በኋላ በቅንብሮች ውስጥ ያስተካክሉት።",
    unusableUnnamed:
      "አገልግሎቱ ተገናኝቷል፤ ግን Hermes ገና ሊጠቀምበት አልቻለም። ሌላ መንገድ ይሞክሩ፣ ወይም ይዝለሉትና በኋላ በቅንብሮች ውስጥ ያስተካክሉት።",
    unreachable: "ሞዴሉን ለመፈተሽ ከHermes ጋር መገናኘት አልተቻለም። እየሠራ መሆኑን ያረጋግጡና እንደገና ይሞክሩ።",
    localUnsupported: "ይህ Hermes በዚህ ሰርቨር ላይ ሞዴሎችን ማስኬድ አይችልም። ሌላ መንገድ ይምረጡ።",
    localEmpty: "Hermes ለዚህ ሰርቨር የሚመጥን ሞዴል የለውም። ሌላ መንገድ ይምረጡ።",
    localStarting: "ማውረድ በመጀመር ላይ…",
  },
  name: {
    title: "የቦትዎ ስም ማን ይሁን?",
    body: "መጀመሪያ የሚወያዩት ከዚህ ቦት ጋር ነው። ስሙን በማንኛውም ጊዜ መቀየር ይችላሉ።",
  },
  purpose: {
    title: "Novogentን ለምን መጠቀም ይፈልጋሉ?",
    body: "ምርጫዎ ምናሌውን እና ከቦትዎ ጋር የሚያደርጉትን የመጀመሪያ ውይይት ይወስናል። ሁሉንም ባህሪያት መጠቀም ይችላሉ።",
    personal: {
      title: "የግል ረዳት",
      body: "ቀኔን ማቀድ እና የዕለት ጉዳዮቼን መከታተል።",
    },
    study: {
      title: "ትምህርት እና ምርምር",
      body: "ንባቤን ማደራጀት እና የተማርኩትን መከታተል።",
    },
    freelance: {
      title: "የፍሪላንስ ሥራ እና ፕሮጀክቶች",
      body: "የደንበኞችን ሥራ እና የመጨረሻ ቀኖችን መከታተል።",
    },
    company: {
      title: "ኩባንያ እና ቡድን",
      body: "ሥራን ለቡድኔ እና ለቦቶቼ ማከፋፈል።",
    },
    custom: {
      title: "ሌላ ነገር",
      body: "ያሰብኩትን ለቦቴ መንገር።",
    },
  },
  done: {
    title: "{{name}} ዝግጁ ነው",
    body: "መጀመሪያ በምን እንዲረዳዎ እንደሚፈልጉ ለቦትዎ ይንገሩት።",
    meet: "ከ{{name}} ጋር ተዋወቅ",
    needsModel: "ቦትዎ ምላሽ እንዲሰጥ በቅንብሮች ውስጥ ሞዴል ያገናኙ።",
    start: "መወያየት ጀምር",
    lookFailed: "ለዋናው ቦት ስሙን እና መልኩን መስጠት አልተቻለም። በገጹ ላይ መቀየር ይችላሉ።",
    setupFailed: "{{name}} ውይይቱን መጀመር አልቻለም። እንደገና ይሞክሩ ወይም ይዝለሉትና ውይይቱን ይክፈቱ።",
  },
  arrived: {
    title_one: "ቦትዎ መጥቷል",
    title_other: "ቦቶችዎ መጥተዋል",
    withChats: "ከ{{who}} ጋር ሁሉም ውይይቶች አብረው መጥተዋል።",
    ready_one: "{{who}} ለመወያየት ዝግጁ ነው።",
    ready_other: "{{who}} ለመወያየት ዝግጁ ናቸው።",
    more_one: "ሌላ {{count}} ቦት",
    more_other: "ሌሎች {{count}} ቦቶች",
    faces: "+{{count}}",
    counts: "{{bots}} · {{chats}}",
    bots_one: "{{count}} ቦት",
    bots_other: "{{count}} ቦቶች",
    chats_one: "{{count}} ውይይት",
    chats_other: "{{count}} ውይይቶች",
    chatsCapped: "100+ ውይይቶች",
    openChat: "መወያየት ጀምር",
    openRoster: "ቦቶቹን ተመልከት",
  },
  waiting: {
    title: "የሥራ ቦታዎ ገና በመዋቀር ላይ ነው",
    body: "Novogentን ያዋቀሩት ሰው ገና አልጨረሱም። ሲጨርሱ ይህ ገጽ በራሱ ይቀጥላል።",
    model: "የቀረው፦ ቦቶቹ የሚያስቡበት ሞዴል።",
    bot: "ዋናው ቦት ገና በመዘጋጀት ላይ ነው።",
    lookAround: "እስከዚያው ቃኘት አድርግ",
  },
};
