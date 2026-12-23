/** Reads design tokens as the colours they resolve to at one place of the page. */
export function readColours<Colours>(
  element: HTMLElement,
  pick: (read: (token: string) => string) => Colours,
): Colours {
  const probe = document.createElement("span");
  // With reduced motion every element gets a 1 ms transition, and a colour read while one runs is
  // still the colour before it.
  probe.style.transitionProperty = "none";
  element.append(probe);
  const colours = pick((token) => {
    probe.style.color = `var(${token})`;
    return getComputedStyle(probe).color;
  });
  probe.remove();
  return colours;
}
