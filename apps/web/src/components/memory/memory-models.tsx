import type { ModelChoice } from "@novogent/api/schemas/accounts";
import type { MemoryModel } from "@novogent/api/schemas/memory";
import { prettyModel } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui/components/button";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, KeyRound, Link2, Search, Sparkles } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import { Sheet } from "@/components/bot-page/sheet";
import { useCopy } from "@/components/chat/use-copy";
import { EmbeddingPicker } from "@/components/memory/embedding-picker";
import { usePickerOptions } from "@/components/model/use-picker-options";
import { MainBotModels, ModelPicker } from "@/components/settings/model-picker";
import { ButtonRow, ListGroup, Row, Tile } from "@/components/settings/list";
import { Loaded } from "@/components/states";
import { orpc } from "@/utils/orpc";

/** The models the memory service works with (ADR-026), picked by the superadmin. */
export function MemoryModels() {
  const { t } = useTranslation();
  const model = useQuery({ ...orpc.memory.model.queryOptions(), meta: { ownErrorState: true } });
  return (
    <section aria-labelledby="memory-models" className="space-y-2">
      <h2 id="memory-models" className="px-4 text-footnote font-semibold text-ink-2">
        {t("memory.models.title")}
      </h2>
      <Loaded query={model} failed={t("memory.models.loadFailed")} rows={2}>
        {(data) => (
          <MainBotModels rows={2}>
            {(botId) => <Models key={botId} botId={botId} data={data} />}
          </MainBotModels>
        )}
      </Loaded>
    </section>
  );
}

function Models({ botId, data }: { botId: string; data: MemoryModel }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [picking, setPicking] = useState<"chat" | "embedding" | null>(null);
  const options = usePickerOptions(botId);
  const serviceName = (service: string) =>
    options.data?.groups.find((group) => group.service === service)?.name ?? service;
  const named = (choice: ModelChoice | null) =>
    choice
      ? `${prettyModel(choice.model)} · ${serviceName(choice.service)}`
      : t("memory.models.none");

  const saveChat = useMutation(
    orpc.memory.setModel.mutationOptions({
      onSuccess: async (next) => {
        queryClient.setQueryData(orpc.memory.model.queryKey(), next);
        toast.success(t("memory.models.saved", { model: prettyModel(next.chat?.model ?? "") }));
        setPicking(null);
      },
      onError: () => toast.error(t("memory.models.saveFailed")),
    }),
  );

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <ListGroup>
          <ButtonRow
            id="memory-model-chat"
            icon={
              <Tile>
                <Sparkles />
              </Tile>
            }
            title={t("memory.models.chat")}
            subtitle={named(data.chat)}
            onClick={() => setPicking("chat")}
            chevron
          />
          <ButtonRow
            id="memory-model-embedding"
            icon={
              <Tile>
                <Search />
              </Tile>
            }
            title={t("memory.models.embedding")}
            subtitle={named(data.embedding)}
            onClick={() => setPicking("embedding")}
            chevron
          />
        </ListGroup>
        <p className="px-4 text-footnote text-pretty text-ink-2">{t("memory.models.note")}</p>
      </div>

      <ModelPicker
        open={picking === "chat"}
        onOpenChange={(open) => setPicking(open ? "chat" : null)}
        current={data.chat}
        title={t("memory.models.chatPick")}
        onPick={(choice) => saveChat.mutate({ chat: choice })}
        picking={saveChat.isPending}
      />
      <Sheet
        open={picking === "embedding"}
        onOpenChange={(open) => setPicking(open ? "embedding" : null)}
        title={t("memory.models.embeddingPick")}
      >
        {picking === "embedding" ? (
          <EmbeddingPicker botId={botId} current={data.embedding} onDone={() => setPicking(null)} />
        ) : null}
      </Sheet>
    </div>
  );
}

/**
 * The address and key a Honcho run outside Novogent is given, so that its own work runs on memory's
 * models through this server.
 */
export function ModelConnection() {
  const { t } = useTranslation();
  const model = useQuery({ ...orpc.memory.model.queryOptions(), meta: { ownErrorState: true } });
  return (
    <Loaded query={model} failed={t("memory.models.loadFailed")} rows={2}>
      {(data) => (
        <div className="space-y-2">
          <ListGroup title={t("memory.models.setup")}>
            <CopyRow
              id="memory-model-address"
              icon={<Link2 />}
              title={t("memory.models.address")}
              shown={data.address}
              value={data.address}
            />
            <CopyRow
              id="memory-model-key"
              icon={<KeyRound />}
              title={t("memory.models.key")}
              shown={t("memory.models.keyHidden")}
              value={data.key}
            />
          </ListGroup>
          <p className="px-4 text-footnote text-pretty text-ink-2">
            {t("memory.models.setupNote")}
          </p>
        </div>
      )}
    </Loaded>
  );
}

/** A value Honcho is set up with, copied with one press; the key itself never shows. */
function CopyRow({
  id,
  icon,
  title,
  shown,
  value,
}: {
  id: string;
  icon: ReactNode;
  title: string;
  shown: string;
  value: string;
}) {
  const { t } = useTranslation();
  const { copied, copy } = useCopy();
  return (
    <Row
      id={id}
      icon={<Tile>{icon}</Tile>}
      title={title}
      wrap
      subtitle={<span className="[overflow-wrap:anywhere]">{shown}</span>}
      trailing={
        <IconButton
          label={copied ? t("memory.models.copied") : t("memory.models.copy", { what: title })}
          size="md"
          onClick={() => {
            void copy(value).then((ok) => {
              if (!ok) toast.error(t("memory.models.copyFailed"));
            });
          }}
        >
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
        </IconButton>
      }
    />
  );
}
