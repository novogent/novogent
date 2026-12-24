import type { MemoryModel } from "@novogent/api/schemas/memory";
import { useMemoryModel, useMemoryModelNames } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui/components/button";
import { Check, Copy, KeyRound, Link2, Search, Sparkles } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import { Sheet } from "@/components/bot-page/sheet";
import { useCopy } from "@/components/chat/use-copy";
import { EmbeddingPicker } from "@/components/memory/embedding-picker";
import { MainBotModels, ModelPicker } from "@/components/settings/model-picker";
import { ButtonRow, ListGroup, Row, Tile } from "@/components/settings/list";
import { Loaded } from "@/components/states";

/** The models the memory service works with (ADR-026), picked by the superadmin. */
export function MemoryModels() {
  const { t } = useTranslation();
  const model = useMemoryModel();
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
  const [picking, setPicking] = useState<"chat" | "embedding" | null>(null);
  const chat = useMemoryModelNames(botId, () => setPicking(null));
  const { named } = chat;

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
        onPick={chat.pick}
        picking={chat.picking}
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
  const model = useMemoryModel();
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
