import type { SkillDetail } from "@novogent/api/schemas/abilities";
import { writtenOut } from "@novogent/api/schemas/written-out";
import { fileSize } from "@novogent/core";
import { useSkillFile } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { useState } from "react";
import { View } from "react-native";

import { MONO } from "@/components/chat/markdown";

/**
 * The files beside a piece of know-how, each opening as plain text: sharing it hands them to
 * another Bot too, and a Bot runs the scripts among them.
 */
export function SkillFiles({ botId, detail }: { botId: string; detail: SkillDetail }) {
  const { t, i18n } = useTranslation();
  // The path stays while the sheet leaves, so its text does not go before it.
  const [path, setPath] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  if (detail.files.length === 0) return null;
  return (
    <>
      <ListGroup title={t("abilities.skill.files")} footer={t("abilities.skill.filesNote")}>
        {detail.files.map((file) => (
          <Row
            key={file.path}
            title={file.path}
            detail={fileSize(file.bytes, i18n.language)}
            opens
            onPress={() => {
              setPath(file.path);
              setOpen(true);
            }}
          />
        ))}
      </ListGroup>
      <Sheet open={open} onClose={() => setOpen(false)} title={path ?? ""}>
        {path === null ? null : (
          <View className="px-5 pt-1">
            <FileText botId={botId} name={detail.name} version={detail.version} path={path} />
          </View>
        )}
      </Sheet>
    </>
  );
}

function FileText(input: { botId: string; name: string; version: string; path: string }) {
  const { t } = useTranslation();
  const file = useSkillFile(input);
  if (file.isPending) return <ListSkeleton rows={4} />;
  if (file.isError)
    return (
      <LoadError message={t("abilities.skill.fileFailed")} onRetry={() => void file.refetch()} />
    );
  return (
    <View className="rounded-xl bg-fill-1 px-4 py-3">
      <Text
        testID="skill-file-text"
        size="footnote"
        selectable
        style={[MONO, { writingDirection: "ltr" }]}
      >
        {writtenOut(file.data.content)}
      </Text>
    </View>
  );
}
