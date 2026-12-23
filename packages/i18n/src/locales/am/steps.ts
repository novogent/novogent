import type { Translated } from "../../translation";

export const steps: Translated = {
  command: {
    running: "ትዕዛዝ በማስፈጸም ላይ",
    done: "ትዕዛዝ ተፈጽሟል",
    failed: "ትዕዛዙ አልተጠናቀቀም",
  },
  read: {
    running: "በማንበብ ላይ",
    done: "ተነብቧል",
    failed: "ማንበብ አልተቻለም",
  },
  write: {
    running: "በመጻፍ ላይ",
    done: "ተጽፏል",
    failed: "መጻፍ አልተቻለም",
  },
  edit: {
    running: "በማረም ላይ",
    done: "ታርሟል",
    failed: "ማረም አልተቻለም",
  },
  searchFiles: {
    running: "ፋይሎች ውስጥ በመፈለግ ላይ",
    done: "ፋይሎች ውስጥ ተፈልጓል",
    failed: "የፋይል ፍለጋው አልተጠናቀቀም",
  },
  webSearch: {
    running: "ድር ላይ በመፈለግ ላይ",
    done: "ድር ላይ ተፈልጓል",
    failed: "የድር ፍለጋው አልተጠናቀቀም",
  },
  webRead: {
    running: "ገጽ በማንበብ ላይ",
    done: "ገጽ ተነብቧል",
    failed: "ገጹን ማንበብ አልተቻለም",
  },
  browser: {
    running: "አሳሹን በመጠቀም ላይ",
    done: "አሳሹ ጥቅም ላይ ውሏል",
    failed: "የአሳሹ ሥራ አልተጠናቀቀም",
  },
  look: {
    running: "ምስል በማየት ላይ",
    done: "ምስል ታይቷል",
    failed: "ምስሉን ማየት አልተቻለም",
  },
  image: {
    running: "ምስል በመሥራት ላይ",
    done: "ምስል ተሠርቷል",
    failed: "ምስሉን መሥራት አልተቻለም",
  },
  helpers: {
    running: "ረዳቶችን በማሰማራት ላይ",
    done: "ረዳቶች ተሰማርተዋል",
    failed: "ረዳቶችን ማሰማራት አልተቻለም",
  },
  plan: {
    running: "በማቀድ ላይ",
    done: "ዕቅዱ ተዘምኗል",
    failed: "ዕቅዱን ማዘመን አልተቻለም",
  },
  ask: {
    running: "እርስዎን በመጠየቅ ላይ",
    done: "ጥያቄ ቀርቦልዎታል",
    failed: "እርስዎን መጠየቅ አልተቻለም",
  },
  memory: {
    running: "በትውስታ ውስጥ በማስቀመጥ ላይ",
    done: "በትውስታ ውስጥ ተቀምጧል",
    failed: "በትውስታ ውስጥ ማስቀመጥ አልተቻለም",
  },
  knowHow: {
    running: "አሠራሩን በማየት ላይ",
    done: "አሠራሩ ታይቷል",
    failed: "አሠራሩን ማግኘት አልተቻለም",
  },
  code: {
    running: "ኮድ በማስኬድ ላይ",
    done: "ኮድ ሠርቷል",
    failed: "ኮዱ አልተጠናቀቀም",
  },
  chats: {
    running: "የቀደሙ ውይይቶች ውስጥ በመፈለግ ላይ",
    done: "የቀደሙ ውይይቶች ውስጥ ተፈልጓል",
    failed: "የውይይት ፍለጋው አልተጠናቀቀም",
  },
  routine: {
    running: "ሩቲን በማዋቀር ላይ",
    done: "ሩቲን ተዋቅሯል",
    failed: "ሩቲኑን ማዋቀር አልተቻለም",
  },
  board: {
    running: "ሰሌዳውን በማዘመን ላይ",
    done: "ሰሌዳው ተዘምኗል",
    failed: "ሰሌዳውን ማዘመን አልተቻለም",
  },
  audio: {
    running: "ድምፅ በመቅረጽ ላይ",
    done: "ድምፅ ተቀርጿል",
    failed: "ድምፅ መቅረጽ አልተቻለም",
  },
  message: {
    running: "መልዕክት በመላክ ላይ",
    done: "መልዕክት ተልኳል",
    failed: "መልዕክቱ አልተላከም",
  },
  findTool: {
    running: "መገልገያ በመፈለግ ላይ",
    done: "መገልገያ ተገኝቷል",
    failed: "መገልገያ አልተገኘም",
  },
  computer: {
    running: "ኮምፒውተሩን በመጠቀም ላይ",
    done: "ኮምፒውተሩ ጥቅም ላይ ውሏል",
    failed: "ኮምፒውተሩ ምላሽ አልሰጠም",
  },
  connect: {
    running: "ግንኙነት በመፈተሽ ላይ",
    done: "ግንኙነት ተፈትሿል",
    failed: "ግንኙነቱን መፈተሽ አልተቻለም",
  },
  takeover: {
    running: "እንዲረከቡ በመጠየቅ ላይ",
    done: "እንዲረከቡ ተጠይቀዋል",
    failed: "እንዲረከቡ መጠየቅ አልተቻለም",
  },
  review: {
    running: "እንዲገመግሙ በመጠየቅ ላይ",
    done: "እንዲገመግሙ ተጠይቀዋል",
    failed: "እንዲገመግሙ መጠየቅ አልተቻለም",
  },
  secret: {
    running: "ቁልፍ ወይም የይለፍ ቃል በመጠየቅ ላይ",
    done: "ቁልፍ ወይም የይለፍ ቃል ተጠይቋል",
    failed: "ቁልፉን ወይም የይለፍ ቃሉን መጠየቅ አልተቻለም",
  },
  scan: {
    running: "ኮድ እንዲቃኝ በመጠየቅ ላይ",
    done: "ኮድ እንዲቃኝ ተጠይቋል",
    failed: "ኮዱ እንዲቃኝ መጠየቅ አልተቻለም",
  },
  settings: {
    running: "ቅንብሮችን በመጠቆም ላይ",
    done: "ቅንብሮች ተጠቁመዋል",
    failed: "ቅንብሮቹን መጠቆም አልተቻለም",
  },
  checkReply: {
    running: "ምላሹ እንዴት እንደሚታይ በመፈተሽ ላይ",
    done: "ምላሹ እንዴት እንደሚታይ ተፈትሿል",
    failed: "ምላሹ እንዴት እንደሚታይ መፈተሽ አልተቻለም",
  },
  other: {
    running: "በሥራ ላይ",
    done: "ተሠርቶበታል",
    failed: "አልተጠናቀቀም",
  },
};
