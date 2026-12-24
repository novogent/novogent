import { filesSearch } from "@novogent/core";
import { useAccessStatus } from "@novogent/core/queries";
import { useLocalSearchParams } from "expo-router";

import { HandedOver } from "@/components/files/handed-over";
import { FilesScreen } from "@/components/files/files-screen";

/**
 * The working folder: its overview, one folder, or every file under it that passes the filters. It
 * is an owner's; anyone else gets the files their Bots handed over to them.
 */
export default function Files() {
  const params = useLocalSearchParams();
  const search = filesSearch({ ...params, all: params.all === "true" });
  const { may, data } = useAccessStatus();
  if (data && !may("files")) return <HandedOver section />;
  return <FilesScreen key={search.path ?? ""} search={search} />;
}
