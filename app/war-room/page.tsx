import type { Metadata } from "next";
import { WarRoomClient } from "@/components/WarRoomClient";

export const metadata: Metadata = {
  title: "Server 248 War Room · Lands of Jail",
  description:
    "Tactical maps, Sandsea practice drills, hero formations, SvS war operations, and battle memorials for Server 248."
};

export default function WarRoomPage() {
  return <WarRoomClient />;
}
