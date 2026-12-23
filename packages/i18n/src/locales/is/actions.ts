import type { Translated } from "../../translation";

export const actions: Translated = {
  open: "Það sem {{name}} gerði",
  openNote_one: "Tímabil: {{count}} dagur",
  openNote_other: "Tímabil: {{count}} dagar",
  title: "Það sem {{name}} gerði",
  intro_one:
    "Öll verkfæri sem {{name}} notaði og hvenær, það nýjasta efst. Novogent geymir aðeins stutta samantekt í {{count}} dag.",
  intro_other:
    "Öll verkfæri sem {{name}} notaði og hvenær, það nýjasta efst. Novogent geymir aðeins stutta samantekt í {{count}} daga.",
  empty_one: "{{name}} hefur ekki notað nein verkfæri. Tímabil: {{count}} dagur.",
  empty_other: "{{name}} hefur ekki notað nein verkfæri. Tímabil: {{count}} dagar.",
  loadFailed: "Ekki er hægt að sækja það sem {{name}} gerði núna.",
  error: "Mistókst",
  blocked: "Stöðvað áður en það var keyrt",
  private: "Í samtali við einhvern annan",
  earlier: "Sýna eldra",
};
