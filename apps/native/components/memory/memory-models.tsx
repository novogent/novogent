import type { MemoryModel } from "@novogent/api/schemas/memory";
import { useApi, useMemoryModel, useMemoryModelNames } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui-native/components/button";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Loaded } from "@novogent/ui-native/components/states";
import {
  Check,
  Copy,
  KeyRound,
  Link2,
  type LucideIcon,
  Search,
  Sparkles,
} from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { useCopy } from "@/components/chat/use-copy";
import { MainBotModels, ModelPicker } from "@/components/settings/model-picker";

import { EmbeddingPicker } from "./embedding-picker";

/** The models the memory service works with (ADR-026), picked by the superadmin. */
export function MemoryModels() {
  const { t } = useTranslation();
  const model = useMemoryModel();
  return (
    <Loaded query={model} failed={t("memory.models.loadFailed")} rows={2}>
      {(data) => (
        <MainBotModels rows={2}>
          {(botId) => <Models key={botId} botId={botId} data={data} />}
        </MainBotModels>
      )}
    </Loaded>
  );
}

function Models({ botId, data }: { botId: string; data: MemoryModel }) {
  const { t } = useTranslation();
  const [picking, setPicking] = useState<"chat" | "embedding" | null>(null);
  const chat = useMemoryModelNames(botId, () => setPicking(null));
  const { named } = chat;

  return (
    <>
      <ListGroup title={t("memory.models.title")} footer={t("memory.models.note")}>
        <Row
          testID="memory-model-chat"
          leading={<Tile icon={Sparkles} />}
          title={t("memory.models.chat")}
          subtitle={named(data.chat)}
          opens
          onPress={() => setPicking("chat")}
        />
        <Row
          testID="memory-model-embedding"
          leading={<Tile icon={Search} />}
          title={t("memory.models.embedding")}
          subtitle={named(data.embedding)}
          opens
          onPress={() => setPicking("embedding")}
        />
      </ListGroup>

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
        onClose={() => setPicking(null)}
        title={t("memory.models.embeddingPick")}
      >
        <EmbeddingPicker botId={botId} current={data.embedding} onDone={() => setPicking(null)} />
      </Sheet>
    </>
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
        <ListGroup title={t("memory.models.setup")} footer={t("memory.models.setupNote")}>
          <CopyRow
            id="memory-model-address"
            icon={Link2}
            title={t("memory.models.address")}
            shown={data.address}
            value={data.address}
          />
          <CopyRow
            id="memory-model-key"
            icon={KeyRound}
            title={t("memory.models.key")}
            shown={t("memory.models.keyHidden")}
            value={data.key}
          />
        </ListGroup>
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
  icon: LucideIcon;
  title: string;
  shown: string;
  value: string;
}) {
  const { t } = useTranslation();
  const { tell } = useApi();
  const { copied, copy } = useCopy();
  return (
    <View>
      <Row
        testID={id}
        leading={<Tile icon={icon} />}
        title={title}
        subtitle={shown}
        trailing={
          <IconButton
            testID={`${id}-copy`}
            icon={copied ? Check : Copy}
            label={copied ? t("memory.models.copied") : t("memory.models.copy", { what: title })}
            onPress={() => {
              void copy(value).then((ok) => {
                if (!ok) tell({ tone: "error", text: t("memory.models.copyFailed") });
              });
            }}
          />
        }
      />
    </View>
  );
}
