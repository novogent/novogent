import type { CommandPlace } from "@novogent/api/schemas/computer";
import { useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { ChoiceList } from "@/components/choice-list";
import { OwnComputerNotice, useOnlyOwnComputer } from "@/components/company/work-place";
import { LoadError } from "@/components/states";
import { orpc } from "@/utils/orpc";

const KNOWN = ["local", "docker", "modal", "daytona", "ssh"] as const;
type Known = (typeof KNOWN)[number];
const known = (name: string): name is Known => (KNOWN as readonly string[]).includes(name);

/**
 * Where the Bot runs its commands: this server, a container or a cloud sandbox Hermes offers, each
 * with whether it is ready or what it still needs. The owner moves the Bot to a ready place; the
 * other Bots keep theirs, and everyone else reads the choice.
 */
export function CommandPlaces({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const options = orpc.computer.commandPlaces.queryOptions({ input: { botId } });
  const places = useQuery({ ...options, meta: { ownErrorState: true } });
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const owner = access.data?.superadmin === true;
  const words = usePlaceWords(name);
  const ownOnly = useOnlyOwnComputer() === true;
  const change = useMutation(
    orpc.computer.setCommandPlace.mutationOptions({
      onSuccess: (next, { place }) => {
        queryClient.setQueryData(options.queryKey, next);
        void queryClient.invalidateQueries({
          queryKey: orpc.computer.status.key({ input: { botId } }),
        });
        const moved = next.places.find((row) => row.name === place);
        toast.success(
          t("computer.commands.moved", { name, place: moved ? words(moved).label : place }),
        );
      },
      onError: (error) => {
        if (error instanceof ORPCError && error.code === "PLACE_REFUSED") {
          const data: unknown = error.data;
          const reason =
            data && typeof data === "object" && "reason" in data && typeof data.reason === "string"
              ? data.reason
              : "";
          toast.error(
            reason
              ? t("computer.commands.refused", { reason })
              : t("computer.commands.failed", { name }),
          );
          return;
        }
        if (error instanceof ORPCError && error.code === "PLACE_NOT_READY") {
          toast.error(t("computer.commands.notReady"));
          void places.refetch();
          return;
        }
        toast.error(
          error instanceof ORPCError && error.code === "COMPUTER_STARTING"
            ? t("computer.commands.starting", { name })
            : t("computer.commands.failed", { name }),
        );
      },
    }),
  );

  if (places.isPending) return null;
  if (!places.data) {
    return (
      <LoadError
        botId={botId}
        message={t("computer.commands.loadError", { name })}
        onRetry={() => void places.refetch()}
      />
    );
  }
  const active = places.data.places.find((place) => place.active)?.name ?? "local";
  // The radio follows the pick while it is saved, and falls back to the saved place on a refusal.
  const value = change.isPending ? change.variables.place : active;
  return (
    <section id="command-places" aria-busy={change.isPending} className="space-y-3">
      <OwnComputerNotice />
      <ChoiceList
        legend={t("computer.commands.title", { name })}
        value={value}
        options={places.data.places.map((place) => {
          const { label, hint, note } = words(place, ownOnly);
          const elsewhere = ownOnly && place.name !== "local" && place.name !== "docker";
          return {
            value: place.name,
            label,
            hint,
            note,
            disabled:
              !owner ||
              change.isPending ||
              elsewhere ||
              (!place.active && place.status !== "ready"),
          };
        })}
        onChange={(place) => change.mutate({ botId, place })}
      />
      <p className="px-4 pt-2 text-footnote text-ink-2">
        {owner ? t("computer.commands.footer") : t("computer.commands.ownerOnly")}
      </p>
    </section>
  );
}

/** A place in Novogent's words, or Hermes's own for one a plugin adds; `note` is what it needs. */
function usePlaceWords(name: string) {
  const { t } = useTranslation();
  const needOf = (place: CommandPlace, key: Known | null): string | null => {
    if (place.status === "ready") {
      return place.name === "ssh" && place.detail
        ? t("computer.commands.sshTarget", { target: place.detail })
        : null;
    }
    if (key === null || key === "local") {
      return place.detail ?? t("computer.commands.needs.unavailable");
    }
    if (place.status === "unavailable") {
      return key === "docker"
        ? t("computer.commands.needs.dockerUnreachable")
        : t("computer.commands.needs.unavailable");
    }
    return t(`computer.commands.needs.${key}`);
  };
  return (place: CommandPlace, ownOnly = false) => {
    const key = known(place.name) ? place.name : null;
    const elsewhere = ownOnly && key !== "local" && key !== "docker";
    const need = elsewhere ? t("computer.commands.ownComputerOnly") : needOf(place, key);
    const stuck = place.active && (elsewhere || place.status !== "ready");
    const hint = key ? t(`computer.commands.places.${key}.hint`, { name }) : place.description;
    return {
      label: key ? t(`computer.commands.places.${key}.label`) : place.label,
      hint: key === "docker" ? `${hint} ${t("company.policy.ownComputer.container")}` : hint,
      note:
        need === null ? undefined : (
          <span className={stuck ? "text-danger" : "text-ink-2"}>
            {stuck && !elsewhere ? `${need} ${t("computer.commands.stuck", { name })}` : need}
          </span>
        ),
    };
  };
}
