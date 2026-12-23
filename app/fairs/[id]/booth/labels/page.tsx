import type { Metadata } from "next";
import { LabelSheet } from "./label-sheet";
import "../../../../artist-support/support.css";
import "../../../../fair-desk/fair-desk.css";

export const metadata: Metadata = { title: "QR 라벨 | U.A.U", robots: { index: false, follow: false } };
export default function LabelsPage({ params }: { params: { id: string } }) { return <LabelSheet fairId={params.id} />; }
