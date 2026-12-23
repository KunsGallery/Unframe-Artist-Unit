import type { Metadata } from "next";
import { FairPublic } from "./fair-public";
import "../../artist-support/support.css";
import "../../fair-desk/fair-desk.css";

export const metadata: Metadata = { title: "아트페어 | U.A.U" };
export default function FairPage({ params }: { params: { id: string } }) { return <FairPublic fairId={params.id} />; }
