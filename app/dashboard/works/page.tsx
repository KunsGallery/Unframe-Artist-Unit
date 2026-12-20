import { MyWorks } from "./my-works";

export const metadata = { title: "My works", robots: { index: false } };

export default function DashboardWorksPage({ searchParams }: { searchParams: { edit?: string | string[] } }) {
  return <MyWorks initialEdit={typeof searchParams.edit === "string" ? searchParams.edit : ""} />;
}
