import { NextRequest } from "next/server";
import {
  assessmentHost,
  clearAssessmentHost,
} from "../../../lib/assessment-host";

export const dynamic = "force-dynamic";
export const maxDuration = 180;

async function forward(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const { path } = await params;
  const headers = new Headers();
  for (const key of [
    "content-type",
    "x-workspace-key",
    "x-session-key",
    "x-groq-key",
  ]) {
    const value = request.headers.get(key);
    if (value) headers.set(key, value);
  }
  try {
    const host = await assessmentHost();
    const url = new URL(
      path.map(encodeURIComponent).join("/"),
      host.baseUrl.replace(/\/$/, "") + "/",
    );
    url.search = request.nextUrl.search;
    if (host.token) headers.set("X-ProofLoop-Proxy", host.token);
    const response = await fetch(url, {
      method: request.method,
      headers,
      cache: "no-store",
      redirect: "error",
      body: request.method === "GET" ? undefined : await request.text(),
    });
    if (
      host.token &&
      (response.status === 502 ||
        response.status === 503 ||
        response.status === 504)
    ) {
      clearAssessmentHost();
      return Response.json(
        { detail: "The assessment backend is starting. Try again shortly." },
        { status: 503, headers: { "Retry-After": "8" } },
      );
    }
    const resultHeaders = new Headers({ "Cache-Control": "no-store" });
    for (const key of ["content-type", "content-disposition"]) {
      const value = response.headers.get(key);
      if (value) resultHeaders.set(key, value);
    }
    return new Response(response.body, {
      status: response.status,
      headers: resultHeaders,
    });
  } catch (error) {
    clearAssessmentHost();
    console.error(
      "Assessment backend request failed",
      error instanceof Error ? error.name : "unknown",
    );
    return Response.json(
      {
        detail:
          process.env.PROOFLOOP_VERCEL_SANDBOX === "1"
            ? "The assessment backend is starting. Try again shortly."
            : "The assessment API is unavailable. Start the backend or check its connection.",
      },
      { status: 503, headers: { "Retry-After": "8" } },
    );
  }
}

export { forward as GET, forward as POST, forward as PUT };
