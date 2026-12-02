import type { NextRequest } from "next/server";
import { forwardAssessment } from "../../../lib/assessment-proxy";

export const dynamic = "force-dynamic";
export const maxDuration = 180;

async function forward(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const { path } = await params;
  return forwardAssessment(request, path);
}

export { forward as GET, forward as POST, forward as PUT, forward as DELETE };
