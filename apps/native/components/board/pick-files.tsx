import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Paperclip } from "lucide-react-native";
import { useState } from "react";

import { FileSourcesMenu } from "@/components/files/picked-files";
import { type LocalFile, useFileSources } from "@/lib/upload";

/** Adds files from the phone's pictures, its camera or its files, as a button or only its icon. */
export function PickFiles({
  label,
  onPick,
  look = "words",
  busy = false,
  disabled = false,
  testID = "add-files",
}: {
  label: string;
  onPick: (files: LocalFile[]) => void;
  look?: "words" | "icon";
  busy?: boolean;
  disabled?: boolean;
  testID?: string;
}) {
  const [open, setOpen] = useState(false);
  const sources = useFileSources(onPick);
  const press = () => setOpen(true);
  return (
    <>
      {look === "icon" ? (
        <IconButton
          testID={testID}
          icon={Paperclip}
          variant="raised"
          label={label}
          disabled={disabled || busy}
          onPress={press}
        />
      ) : (
        <Button
          testID={testID}
          variant="quiet"
          icon={Paperclip}
          busy={busy}
          disabled={disabled}
          onPress={press}
        >
          {label}
        </Button>
      )}
      <FileSourcesMenu open={open} onClose={() => setOpen(false)} sources={sources} />
    </>
  );
}
