import type { Metadata } from "next";
import { ViewingInvitation } from "./viewing-invitation";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const metadata: Metadata = {
  title: "U.A.U | Invitation",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

export default function ViewingRoomPage({ params }: { params: { token: string } }) {
  return <ViewingInvitation key={params.token} token={params.token} />;
}
