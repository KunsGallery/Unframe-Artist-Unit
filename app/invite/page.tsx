import type { Metadata } from "next";
import { InvitePage } from "./invite-page";
import "../artist-support/support.css";
import "./invite.css";

export const metadata: Metadata = { title: "초대 | U.A.U", description: "초대 링크나 초대코드로 가입하면 30일 동안 멤버 도구를 써 볼 수 있어요.", robots: { index: false, follow: true } };
export default function Page() { return <InvitePage />; }
