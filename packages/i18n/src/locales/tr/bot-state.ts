import type { Catalog } from "../en";

export const botState: Catalog["botState"] = {
  idle: "Boşta",
  thinking: "Düşünüyor",
  working: "Çalışıyor",
  waiting: "Seni bekliyor",
  done: "Bitti",
  typing: "Yazdığını okuyor",
  listening: "Dinliyor",
  speaking: "Konuşuyor",
  error: "Bir sorun var",
  offline: "Çevrimdışı",
};
