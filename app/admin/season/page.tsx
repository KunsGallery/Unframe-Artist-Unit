import { SeasonAdmin } from "./season-admin";
import "../../opening-season/season.css";

export const metadata = { title: "Opening season · Admin", robots: { index: false } };
export default function Page() { return <SeasonAdmin />; }
