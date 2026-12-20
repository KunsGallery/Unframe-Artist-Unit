import { WorkPageEditor } from "../../work-page/work-page-editor";

export const metadata = { title: "Store page · Admin", robots: { index: false } };

export default function AdminStorePage({ searchParams }: { searchParams: { owner?: string | string[]; work?: string | string[] } }) {
  return <WorkPageEditor admin ownerUid={typeof searchParams.owner === "string" ? searchParams.owner : ""} workId={typeof searchParams.work === "string" ? searchParams.work : ""} />;
}
