// What hermes-engine leaves out of the language and shared code uses. `index.ts` loads it before any
// screen. lib/intl.ts adds the parts of Intl that need a language's own data.

const add = (owner: object, name: string, value: (this: never, ...given: never[]) => unknown) => {
  if (!(name in owner))
    Object.defineProperty(owner, name, { value, writable: true, configurable: true });
};

add(Array.prototype, "toSorted", function <T>(this: T[], by?: (a: T, b: T) => number) {
  return this.slice().sort(by);
});

/** The sign beside a number: a currency's, a percent's or plain text. */
function around(text: string, style: string | undefined): Intl.NumberFormatPart[] {
  // Languages written from the right carry marks of direction around the sign.
  return (text.match(/[\s\p{Cf}]+|[^\s\p{Cf}]+/gu) ?? []).map((value) => ({
    type: /^[\s\p{Cf}]/u.test(value)
      ? "literal"
      : /^[-\u2212]$/u.test(value)
        ? "minusSign"
        : style === "currency"
          ? "currency"
          : style === "percent"
            ? "percentSign"
            : "literal",
    value,
  }));
}

add(
  Intl.NumberFormat.prototype,
  "formatToParts",
  function (this: Intl.NumberFormat, value: number): Intl.NumberFormatPart[] {
    const text = this.format(value);
    const { locale, style, numberingSystem } = this.resolvedOptions();
    const digits = /\p{Nd}(?:.*\p{Nd})?/u.exec(text);
    if (!digits) return [{ type: "literal", value: text }];
    // A group's mark and a decimal's look alike, so the language is asked for the second.
    const [decimal = "."] = new Intl.NumberFormat(locale, {
      numberingSystem,
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    })
      .format(1.5)
      .match(/\P{Nd}+/u) ?? ["."];
    let fraction = false;
    const number = (digits[0].match(/\p{Nd}+|\P{Nd}+/gu) ?? []).map(
      (part): Intl.NumberFormatPart => {
        if (/^\p{Nd}/u.test(part)) return { type: fraction ? "fraction" : "integer", value: part };
        if (part !== decimal) return { type: "group", value: part };
        fraction = true;
        return { type: "decimal", value: part };
      },
    );
    return [
      ...around(text.slice(0, digits.index), style),
      ...number,
      ...around(text.slice(digits.index + digits[0].length), style),
    ];
  },
);

/** React Native's Blob keeps its bytes outside JavaScript, and only a FileReader brings them in. */
const bytesOf = (blob: Blob): Promise<ArrayBuffer> =>
  new Promise((done, failed) => {
    const reader = new FileReader();
    reader.onload = () => done(reader.result as ArrayBuffer);
    reader.onerror = () => failed(reader.error ?? new Error("the file was not read"));
    reader.readAsArrayBuffer(blob);
  });
add(Blob.prototype, "arrayBuffer", function (this: Blob) {
  return bytesOf(this);
});
add(Blob.prototype, "text", async function (this: Blob) {
  return new TextDecoder().decode(await bytesOf(this));
});
