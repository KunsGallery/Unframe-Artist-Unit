import type { Metadata } from "next";
import { FeedbackDesk } from "./feedback-desk";
import "../../artist-support/support.css";

export const metadata: Metadata = { title: "Artist feedback | U.A.U", robots: { index: false, follow: false } };
export default function FeedbackPage() { return <FeedbackDesk />; }
