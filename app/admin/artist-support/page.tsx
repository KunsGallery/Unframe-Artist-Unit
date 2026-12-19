import type { Metadata } from "next";
import { SupportAdmin } from "./support-admin";
import "../../artist-support/support.css";

export const metadata: Metadata = { title: "Artist support admin", robots: { index: false, follow: false } };
export default function SupportAdminPage() { return <SupportAdmin />; }
