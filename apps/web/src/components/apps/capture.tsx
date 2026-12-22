import { callClock, type AppCapture } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { Spinner } from "@novogent/ui/components/spinner";
import { CameraOff, MicOff, SwitchCamera } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { micAvailable, VOICE_CONSTRAINTS } from "@/components/voice/audio";
import { Notice } from "@/components/states";

/** The longest side of a photo, enough to read a receipt and small enough to send. */
const PHOTO_MAX = 2560;
const RECORDING_MAX_MS = 10 * 60_000;
const RECORDING_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"];

type Problem = "refused" | "missing" | "insecure" | "failed";

function problemOf(error: unknown): Problem {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "refused";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "missing";
  return "failed";
}

const stop = (stream: MediaStream | null) => {
  for (const track of stream?.getTracks() ?? []) track.stop();
};

const stamp = () => new Date().toISOString().slice(0, 19).replaceAll(":", "-");

/** What was taken, with an address to show it at that ends with the component. */
function useTaken() {
  const [taken, setTaken] = useState<{ file: File; url: string } | null>(null);
  useEffect(() => () => (taken ? URL.revokeObjectURL(taken.url) : undefined), [taken]);
  const keep = useCallback(
    (file: File | null) => setTaken(file ? { file, url: URL.createObjectURL(file) } : null),
    [],
  );
  return [taken, keep] as const;
}

/**
 * A photo or a voice recording an app asked for (ADR-028), taken in Novogent's own window: the app
 * gets the file once the person presses Use, and nothing when they close it.
 */
export function CaptureSheet({
  kind,
  app,
  onDone,
}: {
  kind: AppCapture;
  app: string;
  onDone: (file: File | null) => void;
}) {
  const { t } = useTranslation();
  return (
    <Sheet
      open
      onOpenChange={(open) => (open ? undefined : onDone(null))}
      title={t(`apps.capture.${kind}`)}
      description={t("apps.capture.intro", { app })}
    >
      <div data-app-capture={kind}>
        {kind === "photo" ? <Photo onUse={onDone} /> : <Recording onUse={onDone} />}
      </div>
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
  return (
    <div role="alert" className="flex flex-col gap-3" data-capture-problem={problem}>
      <Notice tone="warning" icon={kind === "photo" ? <CameraOff /> : <MicOff />}>
        {t(`apps.capture.${problem}`)}
      </Notice>
      {problem === "insecure" ? null : (
        <Button variant="secondary" size="lg" onClick={onRetry}>
          {t("apps.capture.retry")}
        </Button>
      )}
    </div>
  );
}

/** Again and Use, under what was taken. */
function Decide({ onAgain, onUse }: { onAgain: () => void; onUse: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="grid grid-cols-2 gap-2">
      <Button variant="secondary" size="lg" onClick={onAgain}>
        {t("apps.capture.again")}
      </Button>
      <Button variant="primary" size="lg" data-action="capture-use" onClick={onUse}>
        {t("apps.capture.use")}
      </Button>
    </div>
  );
}

function Photo({ onUse }: { onUse: (file: File) => void }) {
  const { t } = useTranslation();
  const video = useRef<HTMLVideoElement>(null);
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [several, setSeveral] = useState(false);
  const [ready, setReady] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [taken, keep] = useTaken();
  const live = taken === null && problem === null;

  useEffect(() => {
    if (!live) return;
    if (!micAvailable()) return setProblem("insecure");
    let over = false;
    let stream: MediaStream | null = null;
    setReady(false);
    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1440 } },
        });
        if (over) return stop(stream);
        const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
        if (over) return;
        setSeveral(devices.filter((device) => device.kind === "videoinput").length > 1);
        if (video.current) video.current.srcObject = stream;
      } catch (error) {
        if (!over) setProblem(problemOf(error));
      }
    })();
    return () => {
      over = true;
      stop(stream);
    };
  }, [live, facing, attempt]);

  const take = () => {
    const source = video.current;
    if (!source?.videoWidth) return;
    const scale = Math.min(1, PHOTO_MAX / Math.max(source.videoWidth, source.videoHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(source.videoWidth * scale);
    canvas.height = Math.round(source.videoHeight * scale);
    canvas.getContext("2d")?.drawImage(source, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) =>
        blob
          ? keep(new File([blob], `photo-${stamp()}.jpg`, { type: "image/jpeg" }))
          : setProblem("failed"),
      "image/jpeg",
      0.9,
    );
  };

  if (problem)
    return (
      <Refused
        kind="photo"
        problem={problem}
        onRetry={() => {
          setProblem(null);
          setAttempt((n) => n + 1);
        }}
      />
    );
  return (
    <div className="flex flex-col gap-3">
      <div className="relative grid aspect-4/3 place-items-center overflow-hidden rounded-2xl bg-fill-1">
        {taken ? (
          <img
            src={taken.url}
            alt={t("apps.capture.preview")}
            className="size-full object-contain"
          />
        ) : (
          <>
            <video
              ref={video}
              autoPlay
              playsInline
              muted
              onLoadedData={() => setReady(true)}
              className="size-full object-contain"
            />
            {ready ? null : (
              <span role="status" className="absolute">
                <Spinner />
                <span className="sr-only">{t("apps.capture.starting")}</span>
              </span>
            )}
          </>
        )}
      </div>
      {taken ? (
        <Decide onAgain={() => keep(null)} onUse={() => onUse(taken.file)} />
      ) : (
        <div className="flex items-center gap-2">
          <Button
            variant="primary"
            size="lg"
            className="flex-1"
            data-action="capture-take"
            disabled={!ready}
            onClick={take}
          >
            {t("apps.capture.take")}
          </Button>
          {several ? (
            <IconButton
              variant="soft"
              className="size-11"
              label={t("apps.capture.flip")}
              onClick={() => setFacing(facing === "user" ? "environment" : "user")}
            >
              <SwitchCamera aria-hidden />
            </IconButton>
          ) : null}
        </div>
      )}
    </div>
  );
}

function Recording({ onUse }: { onUse: (file: File) => void }) {
  const { t } = useTranslation();
  const recorder = useRef<MediaRecorder | null>(null);
  const gone = useRef(false);
  const [phase, setPhase] = useState<"idle" | "starting" | "recording">("idle");
  const [elapsed, setElapsed] = useState(0);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [taken, keep] = useTaken();

  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      stop(recorder.current?.stream ?? null);
    };
  }, []);

  useEffect(() => {
    if (phase !== "recording") return;
    const from = Date.now();
    const timer = setInterval(() => {
      const ms = Date.now() - from;
      setElapsed(ms);
      if (ms >= RECORDING_MAX_MS) recorder.current?.stop();
    }, 250);
    return () => clearInterval(timer);
  }, [phase]);

  const start = async () => {
    setProblem(null);
    if (!micAvailable()) return setProblem("insecure");
    setPhase("starting");
    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: VOICE_CONSTRAINTS });
      if (gone.current) return stop(stream);
      const type = RECORDING_TYPES.find((each) => MediaRecorder.isTypeSupported(each));
      const made = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      const chunks: Blob[] = [];
      made.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };
      made.onstop = () => {
        stop(made.stream);
        if (gone.current) return;
        const bare = (made.mimeType || "audio/webm").split(";")[0] ?? "audio/webm";
        const ending = bare === "audio/mp4" ? "m4a" : bare === "audio/ogg" ? "ogg" : "webm";
        setPhase("idle");
        keep(new File(chunks, `recording-${stamp()}.${ending}`, { type: bare }));
      };
      made.start(1_000);
      recorder.current = made;
      setElapsed(0);
      setPhase("recording");
    } catch (error) {
      stop(stream);
      if (gone.current) return;
      setPhase("idle");
      setProblem(problemOf(error));
    }
  };

  if (problem) return <Refused kind="audio" problem={problem} onRetry={() => void start()} />;
  if (taken)
    return (
      <div className="flex flex-col gap-3">
        {/* oxlint-disable-next-line jsx-a11y/media-has-caption -- the person's own voice, just now */}
        <audio controls src={taken.url} className="w-full" />
        <Decide onAgain={() => keep(null)} onUse={() => onUse(taken.file)} />
      </div>
    );
  const recording = phase === "recording";
  return (
    <div className="flex flex-col gap-3">
      <div className="card flex min-h-24 flex-col items-center justify-center gap-1 bg-fill-1 px-4 py-5">
        <span role="status" className="text-footnote text-ink-2">
          {recording ? t("apps.capture.recording") : t("apps.capture.limit")}
        </span>
        <span className="font-heading text-large tabular-nums">{callClock(elapsed)}</span>
      </div>
      <Button
        variant="primary"
        size="lg"
        data-action={recording ? "capture-stop" : "capture-start"}
        disabled={phase === "starting"}
        onClick={() => (recording ? recorder.current?.stop() : void start())}
      >
        {t(recording ? "apps.capture.stop" : "apps.capture.start")}
      </Button>
    </div>
  );
}
