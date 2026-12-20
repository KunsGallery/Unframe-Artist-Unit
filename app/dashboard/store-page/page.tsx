import { WorkPageEditor } from "../../work-page/work-page-editor";

export const metadata = { title: "Store page", robots: { index: false } };

export default function DashboardStorePage({ searchParams }: { searchParams: { work?: string | string[] } }) {
  return <WorkPageEditor workId={typeof searchParams.work === "string" ? searchParams.work : ""} />;
}
