import { CreditsStudio } from "./credits-studio";
import "./credits.css";

export const metadata = { title: "Credits · U.A.U", robots: { index: false } };

export default function DashboardCreditsPage() {
  return <CreditsStudio />;
}
