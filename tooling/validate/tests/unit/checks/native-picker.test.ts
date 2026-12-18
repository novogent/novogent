import { describe, expect, it } from "vitest";

import { nativePicker } from "../../../src/checks/native-picker";
import { filterAccepts, messages, runCheck } from "../../helpers/run-check";

describe("native-picker", () => {
  it("reads web markup only", () => {
    expect(
      filterAccepts(nativePicker, "apps/web/src/components/notifications/level-select.tsx"),
    ).toBe(true);
    expect(filterAccepts(nativePicker, "packages/ui/src/components/select.tsx")).toBe(true);
    expect(filterAccepts(nativePicker, "apps/native/components/sign-in.tsx")).toBe(false);
    expect(filterAccepts(nativePicker, "apps/web/src/components/time-field.ts")).toBe(false);
  });

  it("refuses the browser's select, as the notification level had it", () => {
    // apps/web/src/components/notifications/level-select.tsx at 589feda.
    const violations = runCheck(nativePicker, {
      relativePath: "apps/web/src/components/notifications/level-select.tsx",
      content: `
        export function LevelSelect({ id, value, label, onChange }: Props) {
          return (
            <select id={id} value={value} aria-label={label} onChange={(event) => onChange(event.target.value)}>
              {LEVELS.map((level) => (
                <option key={level} value={level}>
                  {t(\`notifications.settings.levels.\${level}\`)}
                </option>
              ))}
            </select>
          );
        }
      `,
    });
    expect(messages(violations)).toEqual([
      "<select> opens a list the browser draws, outside the theme.",
      "<option> opens a list the browser draws, outside the theme.",
    ]);
  });

  it("refuses the browser's date and time pickers, as the routine sheet had them", () => {
    // apps/web/src/components/routines/when-fields.tsx and controls.tsx at 589feda.
    const violations = runCheck(nativePicker, {
      relativePath: "apps/web/src/components/routines/when-fields.tsx",
      content: `
        export const When = () => (
          <>
            <input id={date} type="date" required value={draft.onceDate} />
            <input aria-labelledby={labelId} type={"time"} required value={value} />
            <datalist id="hours" />
          </>
        );
      `,
    });
    expect(messages(violations)).toEqual([
      '<input type="date"> opens a picker the browser draws, outside the theme.',
      '<input type="time"> opens a picker the browser draws, outside the theme.',
      "<datalist> opens a list the browser draws, outside the theme.",
    ]);
  });

  it("allows Novogent's components, other inputs and member tags", () => {
    const violations = runCheck(nativePicker, {
      relativePath: "apps/web/src/components/messaging/whatsapp.tsx",
      content: `
        export const Form = ({ option, kind }: Props) => (
          <>
            <Select id="key-service" value={key} options={ways} onValueChange={setKey} />
            <TimeField minutes={start} onChange={setStart} />
            <input type="file" accept="image/*" />
            <input type="color" value={hex} />
            <input type={kind} />
            <option.icon className="size-5" aria-hidden />
          </>
        );
      `,
    });
    expect(violations).toEqual([]);
  });
});
