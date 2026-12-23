import type { Metadata } from "next";
import { WorkCard } from "./work-card";
import "../../../../artist-support/support.css";
import "../../../../fair-desk/fair-desk.css";

export const metadata: Metadata = { title: "출품작 | U.A.U" };
export default function FairWorkPage({ params }: { params: { id: string; key: string } }) { return <WorkCard fairId={params.id} workKeyParam={decodeURIComponent(params.key)} />; }
