import { useLocalSearchParams } from "expo-router";

import { NewGroup } from "@/components/group/new-group";

/** The ids a search param names: once, several times, or as the list a web address writes. */
function ids(value: string | string[] | undefined): string[] {
  return [value ?? []].flat().flatMap((each) => {
    if (!each.startsWith("[")) return each ? [each] : [];
    try {
      const list: unknown = JSON.parse(each);
      return Array.isArray(list) ? list.filter((id) => typeof id === "string") : [];
    } catch {
      return [];
    }
  });
}

/** A new conversation of several, with the Bots and people its address picks at first. */
export default function NewGroupRoute() {
  const { bots, people } = useLocalSearchParams<{ bots?: string[]; people?: string[] }>();
  return <NewGroup bots={ids(bots)} people={ids(people)} />;
}
