import { stylePrices } from "./model";
import { ExhibitionStudio } from "./studio";

export const metadata={title:"전시 준비 | U.A.U.",robots:"noindex,nofollow"};
export const dynamic="force-dynamic";
export default function Page(){return <ExhibitionStudio prices={stylePrices(process.env)}/>;}
