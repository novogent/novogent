/** Gives a Bot a task; its form belongs to the board's unit. */
export function GiveTaskSheet({
  open,
}: {
  open: boolean;
  onClose: () => void;
  botId: string | null;
}) {
  return open ? null : null;
}
