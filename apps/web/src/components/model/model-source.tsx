import { useModelSourceLine } from "@novogent/core/queries";

/** Under a Bot's model: whether it is the Bot's own, its team's or the workspace's. */
export function ModelSource({ botId }: { botId: string }) {
  const line = useModelSourceLine(botId);
  return line ? (
    <p
      data-model-source
      className="mt-1.5 max-w-80 animate-fade text-footnote text-pretty text-ink-2"
    >
      {line}
    </p>
  ) : null;
}
