import type { FileCategory } from "@novogent/api/schemas/file-kinds";
import {
  File,
  FileArchive,
  FileAudio,
  FileCode,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileVideo,
  Presentation,
  type LucideIcon,
} from "lucide-react-native";

/** Each group of files by its icon, in a reply and on the Files page. */
export const FILE_ICONS: Record<FileCategory, LucideIcon> = {
  sheet: FileSpreadsheet,
  document: FileText,
  slides: Presentation,
  archive: FileArchive,
  image: FileImage,
  audio: FileAudio,
  video: FileVideo,
  code: FileCode,
  other: File,
};
