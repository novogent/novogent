import type { Translated } from "../../translation";

export const actions: Translated = {
  open: "የ{{name}} ሥራዎች",
  openNote_one: "ያለፈው {{count}} ቀን",
  openNote_other: "ያለፉት {{count}} ቀናት",
  title: "የ{{name}} ሥራዎች",
  intro_one:
    "{{name}} የተጠቀመባቸው መገልገያዎች እና ጊዜያቸው፣ የቅርቡ መጀመሪያ። Novogent አጭር ማጠቃለያ ብቻ ለ{{count}} ቀን ያስቀምጣል።",
  intro_other:
    "{{name}} የተጠቀመባቸው መገልገያዎች እና ጊዜያቸው፣ የቅርቡ መጀመሪያ። Novogent አጭር ማጠቃለያ ብቻ ለ{{count}} ቀናት ያስቀምጣል።",
  empty_one: "{{name}} ባለፈው {{count}} ቀን ምንም መገልገያ አልተጠቀመም።",
  empty_other: "{{name}} ባለፉት {{count}} ቀናት ምንም መገልገያ አልተጠቀመም።",
  loadFailed: "አሁን የ{{name}}ን ሥራዎች መጫን አልተቻለም።",
  error: "አልተሳካም",
  blocked: "ከመሥራቱ በፊት ቆሟል",
  private: "በሌላ ሰው ውይይት ውስጥ",
  earlier: "የቀደሙትን አሳይ",
};
