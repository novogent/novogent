// Facts whose loss could hurt somebody. The words are matched by their start, in the two languages
// Novogent writes and the memory service stores; a wrong match only asks a person once more.

const HEALTH = new RegExp(
  [
    "allerg|alerj|anaphyla|anafilak|intoleran|celiac|coeliac|çölyak|gluten",
    "health|sağlı(k|ğ)|disease|illness|hastalı|chronic|kronik|disab|engelli",
    "medic(ation|ine|al)|ilaç|ilac(ı|i|ın)|prescri|reçete|insulin|insülin|dosage|dozu",
    "diabet|diyabet|şeker hasta|asthma|astım|epilep|cancer|kanser|blood (type|pressure)",
    "tansiyon|kan grubu|surgery|ameliyat|pregnan|hamile|gebe(?!z)|depress|depresyon",
  ].join("|"),
  "u",
);

/** Whether a fact speaks of somebody's health or an allergy, by its words. */
export const isHealthFact = (text: string): boolean =>
  // Turkish lowers a dotted and a dotless I apart, so both readings are tried.
  HEALTH.test(text.toLowerCase()) || HEALTH.test(text.toLocaleLowerCase("tr"));
