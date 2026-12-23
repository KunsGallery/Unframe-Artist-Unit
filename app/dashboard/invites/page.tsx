import type { Metadata } from "next";
import { InviteDesk } from "./invite-desk";
import "../../artist-support/support.css";

export const metadata: Metadata = { title: "초대 | U.A.U", robots: { index: false, follow: false } };
export default function Page() { return <InviteDesk />; }
