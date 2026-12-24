import type { BotAvatar } from "@novogent/api/schemas/bots";
import { AVATAR_SKINS, type AvatarExpression, randomLook, sameLook } from "@novogent/avatar";
import { addAvatarWords, useLanguage, useTranslation } from "@novogent/i18n";
import { type BotFaceState, hexHue } from "@novogent/tokens";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { FilterPills } from "@novogent/ui-native/components/filter-pills";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { useSkinFacts } from "@novogent/ui-native/components/skin-facts";
import { ListSkeleton, LoadError, Notice } from "@novogent/ui-native/components/states";
import { useQuery } from "@tanstack/react-query";
import { Info, Shuffle, TriangleAlert, Undo2 } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { ScrollView, View } from "react-native";

import { BotFace } from "@/components/bot-face";

import { BehaviourSection } from "./behaviour";
import { ExpressionsSection } from "./expressions";
import { FaceSection } from "./face";
import { ShapeSection } from "./shape";
import { SkinSection } from "./skin";

const SECTIONS = ["shape", "skin", "face", "expressions", "behaviour"] as const;
type SectionId = (typeof SECTIONS)[number];

/** How long the preview listens or speaks when that is what a person asked to see. */
const VOICE_MS = 4200;

export interface AvatarDrawerProps {
  botId: string;
  hue: number;
  look: BotAvatar;
  onLook: (look: BotAvatar, hue: number) => void;
  /** The Bot wears a picture, so the look waits under it. */
  pictured: boolean;
  /** Called once the editor has left the screen. */
  onClose: () => void;
  /** Saves the Bot as it stands; left out where closing is all there is to do. */
  onSave?: () => void;
}

/**
 * Where a Bot's drawn look is edited, as a sheet over the page that opened it: the live face stays
 * at the top and shows every change, with one section at a time under it.
 */
export function AvatarDrawer({
  botId,
  hue,
  look,
  onLook,
  pictured,
  onClose,
  onSave,
}: AvatarDrawerProps) {
  const { t, i18n } = useTranslation();
  const language = useLanguage();
  const [open, setOpen] = useState(true);
  const [opened] = useState({ look, hue });
  const words = useQuery({
    queryKey: ["avatar-words", language],
    queryFn: () => addAvatarWords(i18n, language).then(() => true),
    staleTime: Number.POSITIVE_INFINITY,
    meta: { ownErrorState: true },
  });
  const skins = useSkinFacts(AVATAR_SKINS);
  // A skin brings the hue closest to it, which colours what stands beside the Bot.
  const change = (next: BotAvatar, nextHue?: number) => {
    const skin = next.skin !== look.skin && next.skin ? skins.facts?.get(next.skin)?.color : null;
    onLook(next, nextHue ?? (skin ? hexHue(skin) : null) ?? hue);
  };
  const changed = hue !== opened.hue || !sameLook(look, opened.look);
  return (
    <Sheet
      open={open}
      onClose={() => setOpen(false)}
      onGone={onClose}
      title={t("botEditor.look")}
      fills
      action={
        words.data ? (
          <View className="flex-row gap-2">
            {changed ? (
              <IconButton
                testID="undo-look"
                icon={Undo2}
                variant="soft"
                label={t("avatar.undo")}
                onPress={() => onLook(opened.look, opened.hue)}
              />
            ) : null}
            <IconButton
              testID="shuffle-look"
              icon={Shuffle}
              variant="soft"
              label={t("avatar.shuffle")}
              onPress={() => change(randomLook(Math.random, look))}
            />
          </View>
        ) : null
      }
      footer={
        words.data ? (
          <Button
            testID="look-done"
            variant="primary"
            size="lg"
            onPress={() => {
              if (changed) onSave?.();
              setOpen(false);
            }}
          >
            {changed && onSave ? t("avatar.save") : t("avatar.done")}
          </Button>
        ) : null
      }
    >
      {skins.reader}
      {words.data ? (
        <Editor
          botId={botId}
          hue={hue}
          look={look}
          onLook={change}
          pictured={pictured}
          failed={skins.failed}
          fixedEyes={look.skin !== null && skins.facts?.get(look.skin)?.eyes === false}
        />
      ) : (
        <View className="px-4">
          {words.isError ? (
            <LoadError message={t("common.loadFailed")} onRetry={() => void words.refetch()} />
          ) : (
            <ListSkeleton rows={5} />
          )}
        </View>
      )}
    </Sheet>
  );
}

function Editor({
  botId,
  hue,
  look,
  onLook,
  pictured,
  failed,
  fixedEyes,
}: Pick<AvatarDrawerProps, "botId" | "hue" | "look" | "pictured"> & {
  onLook: (look: BotAvatar, hue?: number) => void;
  failed: boolean;
  fixedEyes: boolean;
}) {
  const { t } = useTranslation();
  const [section, setSection] = useState<SectionId>("shape");
  const [playing, setPlaying] = useState<{ expression: AvatarExpression } | null>(null);
  const [talking, setTalking] = useState<BotFaceState | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  // Listening and speaking need a voice, which only the Bot's state brings.
  const talk = (state: BotFaceState) => {
    clearTimeout(timer.current);
    setTalking(state);
    timer.current = setTimeout(() => setTalking(null), VOICE_MS);
  };
  const play = (expression: AvatarExpression) => {
    if (expression === "listening" || expression === "speaking") {
      talk(expression);
      return;
    }
    clearTimeout(timer.current);
    setTalking(null);
    setPlaying({ expression });
  };
  const shared = { botId, hue, look, onLook };

  return (
    <View className="flex-1 bg-bg">
      <View className="items-center py-6">
        <BotFace
          botId={botId}
          hue={hue}
          size={120}
          look={look}
          state={talking ?? "idle"}
          playing={playing}
        />
      </View>
      {failed || pictured ? (
        <View className="gap-2 px-4 pb-3">
          {failed ? (
            <Notice tone="warning" icon={TriangleAlert}>
              {t("avatar.failed")}
            </Notice>
          ) : null}
          {pictured ? <Notice icon={Info}>{t("avatar.pictureWorn")}</Notice> : null}
        </View>
      ) : null}
      <FilterPills
        label={t("avatar.sections")}
        value={section}
        options={SECTIONS.map((each) => ({ value: each, label: t(`avatar.tabs.${each}`) }))}
        onChange={setSection}
        reset={false}
      />
      <ScrollView
        // A section opens at its top.
        key={section}
        className="flex-1"
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="gap-5 px-4 pt-4 pb-6"
      >
        {section === "shape" ? (
          <ShapeSection {...shared} />
        ) : section === "skin" ? (
          <SkinSection {...shared} />
        ) : section === "face" ? (
          <FaceSection {...shared} fixedEyes={fixedEyes} />
        ) : section === "expressions" ? (
          <ExpressionsSection {...shared} onPlay={play} />
        ) : (
          <BehaviourSection {...shared} onVoice={() => talk("speaking")} />
        )}
      </ScrollView>
    </View>
  );
}
