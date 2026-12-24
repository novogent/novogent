import { useLocalSearchParams } from "expo-router";

import { RoomScreen } from "@/components/group/room-screen";

/** One group chat. Another group is another room, so nothing of the last one stays in it. */
export default function GroupRoute() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  return <RoomScreen key={groupId} groupId={groupId} />;
}
