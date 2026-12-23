import type { Metadata } from "next";
import { OpeningSeason } from "./opening-season";
import "./season.css";

export const metadata: Metadata = { title: "오프닝 시즌 | U.A.U", description: "오픈 기간에 가입한 작가를 투표·팔로우·방문으로 함께 뽑아 쿤스갤러리 5인 단체전을 엽니다." };
export default function Page() { return <OpeningSeason />; }
