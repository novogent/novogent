import { router, useLocalSearchParams } from "expo-router";

import { ForYouScreen } from "@/components/for-you/for-you";

/** For you, with the item its address opens: `decision:<id>`, `ask:…`, `card:…` or `request:…`. */
export default function WaitingRoute() {
  const { open } = useLocalSearchParams<{ open?: string }>();
  return (
    <ForYouScreen
      open={open && open.length <= 600 ? open : undefined}
      onOpen={(key) => router.setParams({ open: key })}
    />
  );
}
