import { filesSearch } from "@novogent/core";
import { useLocalSearchParams } from "expo-router";

import { FilesScreen } from "@/components/files/files-screen";

/** The working folder: its overview, one folder, or every file under it that passes the filters. */
export default function Files() {
  const params = useLocalSearchParams();
  const search = filesSearch({ ...params, all: params.all === "true" });
  return <FilesScreen key={search.path ?? ""} search={search} />;
}
