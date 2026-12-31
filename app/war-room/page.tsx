import { WarRoomClient } from "@/components/WarRoomClient";
import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "War Room",
  description: "Tactical maps, Sandsea practice drills, hero formations, SvS war operations, and battle memorials.",
  path: "/war-room"
});

export default function WarRoomPage() {
  return <WarRoomClient />;
}
