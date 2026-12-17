import type { Metadata } from "next";
import "../programs/programs.css";

export const metadata: Metadata = {
  title: "Theme challenge",
  description: "One word a month. U.A.U artists answer it with one work; three are drawn at random for the cover.",
};

export default function ChallengeLayout({ children }: { children: React.ReactNode }) {
  return children;
}
