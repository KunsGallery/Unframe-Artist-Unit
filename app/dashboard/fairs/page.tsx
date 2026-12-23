import type { Metadata } from "next";
import { FairHub } from "./fair-hub";
import "../../artist-support/support.css";
import "../../fair-desk/fair-desk.css";

export const metadata: Metadata = { title: "아트페어 | U.A.U", robots: { index: false, follow: false } };
export default function FairsPage() { return <FairHub />; }
