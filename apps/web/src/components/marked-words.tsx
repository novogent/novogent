/** Words with the searched ones among them set off. */
export function MarkedWords({ parts }: { parts: readonly { text: string; match: boolean }[] }) {
  return parts.map((part, index) =>
    part.match ? (
      <mark key={index} className="bg-transparent font-semibold text-ink">
        {part.text}
      </mark>
    ) : (
      <span key={index}>{part.text}</span>
    ),
  );
}
