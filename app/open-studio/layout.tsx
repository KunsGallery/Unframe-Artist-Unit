import type { Metadata } from "next";
import "../programs/programs.css";

export const metadata: Metadata = {
  title: "Open studio",
  description: "Work in progress from U.A.U artists: process videos and photos, with picks drawn at random each week.",
};

export default function OpenStudioLayout({ children }: { children: React.ReactNode }) {
  return children;
}
