import { NextResponse } from "next/server";
import { readUnframeCalls } from "../../server/unframe-calls";

// Read again at most every five minutes. When a later read fails this throws, and
// the last good list stays up. Only the build answers null, so a deploy never fails.
export const revalidate = 300;

export async function GET() {
  try {
    return NextResponse.json({ calls: await readUnframeCalls() });
  } catch (error) {
    if (process.env.NEXT_PHASE === "phase-production-build") return NextResponse.json({ calls: null });
    throw error;
  }
}
