import { NextRequest } from "next/server";

export const dynamic = "force-dynamic";
export const maxDuration = 180;

async function forward(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const { path } = await params;
  const url = new URL(
    path.map(encodeURIComponent).join("/"),
    (process.env.ASSESSMENT_API_URL || "http://127.0.0.1:8765").replace(
      /\/$/,
      "",
    ) + "/",
  );
  url.search = request.nextUrl.search;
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
    const response = await fetch(url, {
      method: request.method,
      headers,
      cache: "no-store",
      body: request.method === "GET" ? undefined : await request.text(),
    });
    const resultHeaders = new Headers({ "Cache-Control": "no-store" });
    for (const key of ["content-type", "content-disposition"]) {
      const value = response.headers.get(key);
      if (value) resultHeaders.set(key, value);
    }
    return new Response(response.body, {
      status: response.status,
      headers: resultHeaders,
    });
  } catch {
    return Response.json(
      {
        detail:
          "The assessment API is unavailable. Start the backend or check its connection.",
      },
      { status: 503 },
    );
  }
}

export { forward as GET, forward as POST, forward as PUT };
