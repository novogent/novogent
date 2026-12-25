import { useAccountsOverview, useConnectWays, useServiceConnected } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Spinner } from "@novogent/ui/components/spinner";

import { homeOf } from "@/components/roster/home-choice";
import { SelectedHome, useModelHome } from "@/components/settings/model-home";
import { SignInPanel } from "@/components/settings/sign-in-panel";
import { useShell } from "@/components/shell/shell-context";
import { LoadError } from "@/components/states";

/** Signing in again under the reply that failed over it, on the computer the Bot works on. */
export function SignInHere({ botId, onDone }: { botId: string; onDone: () => void }) {
  const bot = useShell().roster.rows.find((row) => row.id === botId)?.bot;
  if (!bot) return null;
  return (
    <SelectedHome home={homeOf(bot)}>
      <Ways onDone={onDone} />
    </SelectedHome>
  );
}

function Ways({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation();
  const scope = useModelHome();
  const ways = useConnectWays(scope.home);
  const overview = useAccountsOverview(scope.home);
  const connected = useServiceConnected(scope, onDone);
  if (ways.isError)
    return <LoadError message={t("chat.failure.waysFailed")} onRetry={() => void ways.refetch()} />;
  if (ways.isPending || overview.isPending) return <Spinner />;
  const { signIns, terminal } = ways.data;
  const ended = new Set(
    overview.data?.services.filter((each) => each.expiredSignIn).map((each) => each.id),
  );
  const isEnded = ({ id }: { id: string }) => ended.has(id);
  // Hermes may not have noticed yet which sign-in ended; then the person picks it.
  const known = signIns.some(isEnded) || terminal.some(isEnded);
  return (
    <SignInPanel
      ways={known ? signIns.filter(isEnded) : signIns}
      terminal={known ? terminal.filter(isEnded) : terminal}
      onConnected={(name) => connected(name)}
    />
  );
}
