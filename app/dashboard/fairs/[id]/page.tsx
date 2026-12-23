import type { Metadata } from "next";
import { FairConsole } from "./fair-console";
import "../../../artist-support/support.css";
import "../../../fair-desk/fair-desk.css";

export const metadata: Metadata = { title: "페어 운영 | U.A.U", robots: { index: false, follow: false } };
export default function FairConsolePage({ params }: { params: { id: string } }) { return <FairConsole fairId={params.id} />; }
