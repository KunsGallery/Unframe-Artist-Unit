import type { Metadata } from "next";
import { EmailStep } from "./email-step";

export const metadata: Metadata = { title: "Email", robots: { index: false } };

export default function EmailStepPage({ searchParams }: { searchParams: { intent?: string | string[]; role?: string | string[] } }) {
  const one = (value?: string | string[]) => typeof value === "string" ? value : undefined;
  return <EmailStep intent={one(searchParams.intent)} role={one(searchParams.role)} />;
}
