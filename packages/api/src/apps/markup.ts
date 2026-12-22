// Reading a page anyone could have written, on the server's one thread: each scan moves forward only,
// so a page of unclosed tags costs its length and not the square of it, as one pattern for the whole
// tag would.

/** The tags of `page` as they stand in it, except those of the names in `skipped`. */
export function* tagsOf(page: string, skipped: ReadonlySet<string>): Generator<string> {
  const name = /[a-z][a-z0-9-]*/iy;
  let at = 0;
  for (;;) {
    const start = page.indexOf("<", at);
    if (start < 0) return;
    at = start + 1;
    name.lastIndex = at;
    const found = name.exec(page)?.[0];
    if (found === undefined || skipped.has(found.toLowerCase())) continue;
    const end = page.indexOf(">", start);
    if (end < 0) return;
    at = end + 1;
    yield page.slice(start, at);
  }
}

/** Every closed `name` element of `page` whose text is no markup: its tag and that text. */
export function* textElements(
  page: string,
  name: "script" | "style" | "title",
): Generator<{ tag: string; text: string }> {
  const open = new RegExp(`<${name}\\b`, "gi");
  const close = new RegExp(`</${name}>`, "gi");
  for (let found = open.exec(page); found; found = open.exec(page)) {
    const end = page.indexOf(">", found.index);
    if (end < 0) return;
    close.lastIndex = end + 1;
    const closed = close.exec(page);
    if (!closed) return;
    yield { tag: page.slice(found.index, end + 1), text: page.slice(end + 1, closed.index) };
    open.lastIndex = close.lastIndex;
  }
}
