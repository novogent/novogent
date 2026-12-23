import type { Translated } from "../../translation";

export const actions: Translated = {
  open: "Што направи {{name}}",
  openNote_one: "Последниот {{count}} ден",
  openNote_other: "Последните {{count}} дена",
  title: "Што направи {{name}}",
  intro_one:
    "Секоја алатка што ја користеше {{name}} и кога, најновите најгоре. Novogent чува само кратко резиме, {{count}} ден.",
  intro_other:
    "Секоја алатка што ја користеше {{name}} и кога, најновите најгоре. Novogent чува само кратко резиме, {{count}} дена.",
  empty_one: "{{name}} не користеше алатки во последниот {{count}} ден.",
  empty_other: "{{name}} не користеше алатки во последните {{count}} дена.",
  loadFailed: "Активностите на {{name}} не може да се вчитаат во моментов.",
  error: "Неуспешно",
  blocked: "Запрено пред да се изврши",
  private: "Во туѓ разговор",
  earlier: "Прикажи претходни",
};
