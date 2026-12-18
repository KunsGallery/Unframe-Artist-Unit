import { safeCallId } from "../calls/call-prep-model";
import { PortfolioStudio } from "./portfolio-studio";

export default function PortfolioPage({ searchParams }: { searchParams?: { call?: string | string[] } }) {
  const call = searchParams?.call;
  return <PortfolioStudio callId={safeCallId(call) ? call : null} invalidCallLink={call !== undefined && !safeCallId(call)} />;
}
