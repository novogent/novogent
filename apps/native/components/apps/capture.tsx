import {
  type AppCapture,
  callClock,
  capturedName,
  micProblem,
  PHOTO_MAX,
  RECORDING_MAX_MS,
  type Recording as Recorder,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Notice } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { CameraView, useCameraPermissions } from "expo-camera";
import { File as StoredFile } from "expo-file-system";
import { CameraOff, MicOff, SwitchCamera } from "lucide-react-native";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { ActivityIndicator, Image, Linking, View } from "react-native";

import { AudioReader } from "@/components/files/players";
import { useVoicePlatform } from "@/lib/audio";
import { outgoingFile, removeTemporary } from "@/lib/temporary-files";
import { LocalFile } from "@/lib/upload";

type Problem = "refused" | "missing" | "insecure" | "failed";

/** What was taken and not handed over yet, which goes from the phone with the sheet. */
function useTaken() {
  const [taken, setTaken] = useState<LocalFile | null>(null);
  const held = useRef<LocalFile | null>(null);
  const drop = () => {
    if (held.current) removeTemporary(held.current.uri);
    held.current = null;
  };
  const leave = useEffectEvent(drop);
  useEffect(() => () => leave(), []);
  return {
    taken,
    keep: (file: LocalFile | null) => {
      drop();
      held.current = file;
      setTaken(file);
    },
    /** The app has it now, and the phone's copy goes once its page holds it. */
    release: () => {
      held.current = null;
    },
  };
}

/**
 * A photo or a voice recording an app asked for (ADR-028), taken in Novogent's own sheet: the app
 * gets the file once the person presses Use, and nothing when they close it.
 */
export function CaptureSheet({
  kind,
  app,
  onDone,
  onGone,
}: {
  kind: AppCapture;
  app: string;
  onDone: (file: File | null) => void;
  /** Runs once the sheet has left. */
  onGone: () => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(true);
  const done = (file: File | null) => {
    if (!open) return;
    setOpen(false);
    onDone(file);
  };
  return (
    <Sheet open={open} onClose={() => done(null)} onGone={onGone} title={t(`apps.capture.${kind}`)}>
      <View testID={`app-capture-${kind}`} className="gap-3 px-5 pb-2">
        <Text size="subhead" tone="ink-2">
          {t("apps.capture.intro", { app })}
        </Text>
        {kind === "photo" ? <Photo onUse={done} /> : <Recording onUse={done} />}
      </View>
    </Sheet>
  );
}

function Refused({
  kind,
  problem,
  onRetry,
}: {
  kind: AppCapture;
  problem: Problem;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  const photo = kind === "photo";
  const refused = problem === "refused";
  return (
    <View testID={`capture-problem-${problem}`} accessibilityLiveRegion="polite" className="gap-3">
      <Notice tone="warning" icon={photo ? CameraOff : MicOff}>
        {refused
          ? t(photo ? "phone.files.noCamera" : "phone.apps.noMicrophone")
          : t(`apps.capture.${problem}`)}
      </Notice>
      {refused ? (
        <Button size="lg" onPress={() => void Linking.openSettings()}>
          {t("phone.settings.openPhoneSettings")}
        </Button>
      ) : null}
      <Button size="lg" onPress={onRetry}>
        {t("apps.capture.retry")}
      </Button>
    </View>
  );
}

/** Again and Use, under what was taken. */
function Decide({ onAgain, onUse }: { onAgain: () => void; onUse: () => void }) {
  const { t } = useTranslation();
  return (
    <View className="flex-row flex-wrap gap-2">
      <View className="min-w-32 flex-1">
        <Button testID="capture-again" size="lg" onPress={onAgain}>
          {t("apps.capture.again")}
        </Button>
      </View>
      <View className="min-w-32 flex-1">
        <Button testID="capture-use" variant="primary" size="lg" onPress={onUse}>
          {t("apps.capture.use")}
        </Button>
      </View>
    </View>
  );
}

/** The camera's largest picture that is no longer than an app needs, by the names it gives sizes. */
function sizeFor(sizes: readonly string[]): string | undefined {
  const measured = sizes.flatMap((name) => {
    const [, width, height] = /^(\d+)x(\d+)$/.exec(name) ?? [];
    const sides = [Number(width), Number(height)];
    return width && height && Math.max(...sides) <= PHOTO_MAX
      ? [{ name, area: sides[0]! * sides[1]! }]
      : [];
  });
  return measured.sort((a, b) => b.area - a.area)[0]?.name;
}

function Photo({ onUse }: { onUse: (file: File) => void }) {
  const { t } = useTranslation();
  const camera = useRef<CameraView>(null);
  const [permission, ask, look] = useCameraPermissions();
  const [facing, setFacing] = useState<"back" | "front">("back");
  const [size, setSize] = useState<string>();
  const [ready, setReady] = useState(false);
  const [taking, setTaking] = useState(false);
  const [failed, setFailed] = useState(false);
  // Android lets the app ask again after a no; the person asks for that with Try again.
  const [asked, setAsked] = useState(false);
  const { taken, keep, release } = useTaken();

  const mayAsk = permission !== null && !permission.granted && permission.canAskAgain && !asked;
  useEffect(() => {
    if (mayAsk) void ask().finally(() => setAsked(true));
  }, [mayAsk, ask]);

  const take = async () => {
    setTaking(true);
    try {
      const picture = await camera.current?.takePictureAsync({ quality: 0.9 });
      if (!picture) throw new Error("the camera took no picture");
      const name = capturedName("photo", "jpg");
      const file = outgoingFile(name);
      await new StoredFile(picture.uri).move(file);
      const { size: bytes } = new StoredFile(file.uri);
      keep(new LocalFile(file.uri, name, "image/jpeg", 0, bytes));
      setReady(false);
    } catch {
      setFailed(true);
    } finally {
      setTaking(false);
    }
  };

  const refused = permission !== null && !permission.granted && !mayAsk;
  if (refused || failed)
    return (
      <Refused
        kind="photo"
        problem={refused ? "refused" : "failed"}
        onRetry={() => {
          setFailed(false);
          setReady(false);
          setAsked(false);
          void look();
        }}
      />
    );
  return (
    <>
      <View className="aspect-3/4 max-h-96 w-full items-center justify-center self-center overflow-hidden rounded-2xl bg-fill-1">
        {taken ? (
          <Image
            source={{ uri: taken.uri }}
            accessibilityLabel={t("apps.capture.preview")}
            resizeMode="contain"
            style={{ width: "100%", height: "100%" }}
          />
        ) : (
          <>
            {permission?.granted ? (
              <CameraView
                ref={camera}
                facing={facing}
                mode="picture"
                pictureSize={size}
                style={{ width: "100%", height: "100%" }}
                onCameraReady={() => {
                  setReady(true);
                  void camera.current
                    ?.getAvailablePictureSizesAsync()
                    .then((sizes) => setSize(sizeFor(sizes)))
                    .catch(() => undefined);
                }}
                onMountError={() => setFailed(true)}
              />
            ) : null}
            {ready ? null : (
              <View
                accessible
                accessibilityLabel={t("apps.capture.starting")}
                accessibilityState={{ busy: true }}
                className="absolute"
              >
                <ActivityIndicator />
              </View>
            )}
          </>
        )}
      </View>
      {taken ? (
        <Decide
          onAgain={() => keep(null)}
          onUse={() => {
            release();
            onUse(taken);
          }}
        />
      ) : (
        <View className="flex-row items-center gap-2">
          <View className="flex-1">
            <Button
              testID="capture-take"
              variant="primary"
              size="lg"
              disabled={!ready}
              busy={taking}
              onPress={() => void take()}
            >
              {t("apps.capture.take")}
            </Button>
          </View>
          <IconButton
            testID="capture-flip"
            icon={SwitchCamera}
            variant="soft"
            label={t("apps.capture.flip")}
            disabled={taking}
            onPress={() => {
              setReady(false);
              setSize(undefined);
              setFacing(facing === "back" ? "front" : "back");
            }}
          />
        </View>
      )}
    </>
  );
}

const PROBLEM = {
  micDenied: "refused",
  micMissing: "missing",
  micInsecure: "insecure",
  micBusy: "failed",
  micFailed: "failed",
} as const;

function Recording({ onUse }: { onUse: (file: File) => void }) {
  const { t } = useTranslation();
  const voice = useVoicePlatform();
  const recorder = useRef<Recorder | null>(null);
  const gone = useRef(false);
  const [phase, setPhase] = useState<"idle" | "starting" | "recording" | "stopping">("idle");
  const [elapsed, setElapsed] = useState(0);
  const [problem, setProblem] = useState<Problem | null>(null);
  const { taken, keep, release } = useTaken();

  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      recorder.current?.close();
    };
  }, []);

  const start = async () => {
    setProblem(null);
    keep(null);
    setElapsed(0);
    setPhase("starting");
    try {
      const made = await voice.record();
      if (gone.current) return made.close();
      recorder.current = made;
      setPhase("recording");
    } catch (error) {
      if (gone.current) return;
      setPhase("idle");
      setProblem(PROBLEM[micProblem(error, voice) as keyof typeof PROBLEM] ?? "failed");
    }
  };

  const stop = async () => {
    const made = recorder.current;
    if (!made) return;
    recorder.current = null;
    setPhase("stopping");
    const file = await made.finish().catch(() => null);
    if (gone.current) {
      if (file) voice.forget(file);
      return;
    }
    setPhase("idle");
    if (!(file instanceof LocalFile)) return setProblem("failed");
    keep(new LocalFile(file.uri, capturedName("audio", "m4a"), file.type, file.begin, file.end));
  };

  const full = useEffectEvent(() => void stop());
  useEffect(() => {
    if (phase !== "recording") return;
    const from = Date.now();
    const timer = setInterval(() => {
      const ms = Date.now() - from;
      setElapsed(ms);
      if (ms >= RECORDING_MAX_MS) full();
    }, 250);
    return () => clearInterval(timer);
  }, [phase]);

  if (problem) return <Refused kind="audio" problem={problem} onRetry={() => void start()} />;
  if (taken)
    return (
      <>
        <AudioReader
          source={{ uri: taken.uri }}
          name={taken.name}
          onBroken={() => setProblem("failed")}
        />
        <Decide
          onAgain={() => keep(null)}
          onUse={() => {
            release();
            onUse(taken);
          }}
        />
      </>
    );
  const recording = phase === "recording";
  return (
    <>
      <View className="min-h-24 items-center justify-center gap-1 rounded-2xl bg-fill-1 px-4 py-5">
        <Text size="footnote" tone="ink-2" accessibilityLiveRegion="polite" className="text-center">
          {recording ? t("apps.capture.recording") : t("apps.capture.limit")}
        </Text>
        <Text size="large" className="tabular-nums">
          {callClock(elapsed)}
        </Text>
      </View>
      <Button
        testID={recording ? "capture-stop" : "capture-start"}
        variant="primary"
        size="lg"
        busy={phase === "starting" || phase === "stopping"}
        onPress={() => void (recording ? stop() : start())}
      >
        {t(recording ? "apps.capture.stop" : "apps.capture.start")}
      </Button>
    </>
  );
}
