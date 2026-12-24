import { folderSearch } from "@novogent/core";
import { useLocalSearchParams } from "expo-router";

import { FileView } from "@/components/files/file-view";

/** One file of the working folder. */
export default function File() {
  const { path = "" } = folderSearch(useLocalSearchParams());
  return <FileView key={path} path={path} />;
}
