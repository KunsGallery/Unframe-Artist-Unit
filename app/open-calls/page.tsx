import Link from "next/link";
import {CallList} from "./list";
import "./calls.css";
export const metadata={title:"갤러리 공개모집 | U.A.U."};
export default function OpenCalls(){return <main className="calls-wrap"><p className="calls-eyebrow">U.A.U. / OPEN CALLS</p><h1>갤러리 공개모집</h1><p className="calls-intro">함께 전시할 작가와 새로운 작업을 찾는 갤러리의 공고예요. 조건을 확인한 뒤 갤러리의 공식 접수처에서 지원하세요.</p><div className="calls-bar"><Link className="text-link" href="/dashboard/open-calls">갤러리 공고 관리 →</Link></div><CallList/></main>;}
