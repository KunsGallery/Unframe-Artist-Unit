import type { Metadata } from "next";
import { OpenTable } from "./table-page";
import "../artist-support/support.css";

export const metadata: Metadata = {
  title: "초청 오픈테이블 | U.A.U",
  description: "초청 작가와 갤러리 대표에게 작업에 대해 묻는 자리. 일정이 열릴 때 신청을 받습니다.",
  alternates: { canonical: "/open-table" },
};
export default function OpenTablePage() { return <OpenTable />; }
