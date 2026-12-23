import type { Metadata } from "next";
import { BoothPage } from "./booth-page";
import "../../../artist-support/support.css";
import "../../../fair-desk/fair-desk.css";

export const metadata: Metadata = { title: "참가 신청·부스 정보 | U.A.U", robots: { index: false, follow: false } };
export default function FairBoothPage({ params }: { params: { id: string } }) { return <BoothPage fairId={params.id} />; }
