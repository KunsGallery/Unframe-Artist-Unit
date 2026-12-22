import type { Metadata } from "next";
import { NaverReturn } from "./naver-return";

export const metadata: Metadata = { title: "Naver", robots: { index: false } };

export default function NaverReturnPage() { return <NaverReturn />; }
