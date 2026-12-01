import type { NextRequest } from "next/server";
import { forwardAssessment } from "../../../../../lib/assessment-proxy";

export const dynamic = "force-dynamic";
export const maxDuration = 180;
export const preferredRegion = "bom1";

async function forward(
  request: NextRequest,
  { params }: { params: Promise<{ race?: string[] }> },
) {
  const { race = [] } = await params;
  return forwardAssessment(request, ["v1", "races", ...race], true);
}

export { forward as GET, forward as POST };
