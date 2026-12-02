import type { NextRequest } from "next/server";
import { assessmentHost, clearAssessmentHost } from "./assessment-host";
import { accountDestination } from "./workspace-routes";

export async function forwardAssessment(
  request: NextRequest,
  path: string[],
  races = false,
) {
  const route = path.join("/");
  const googleCallback =
    request.method === "GET" && route === "auth/callback/google";
  const origin = request.headers.get("origin");
  const hostName = request.headers.get("host");
  const sameOrigin =
    origin === request.nextUrl.origin ||
    origin === "https://" + hostName ||
    origin === "http://" + hostName;
  if (
    request.method !== "GET" &&
    (request.headers.get("sec-fetch-site") === "cross-site" ||
      (origin && !sameOrigin))
  ) {
    return Response.json(
      { detail: "This request must come from ProofLoop." },
      { status: 403 },
    );
  }
  const headers = new Headers();
  for (const key of [
    "accept",
    "content-type",
    "x-workspace-key",
    "x-session-key",
    "x-groq-key",
    "x-race-token",
    "cookie",
  ]) {
    const value = request.headers.get(key);
    if (value) headers.set(key, value);
  }
  if (/^v1\/races\/[^/]+\/events$/.test(route)) {
    headers.set("Accept-Encoding", "identity");
  }
  if (route === "v1/internal/notifications") {
    const authorization = request.headers.get("authorization");
    if (authorization) headers.set("Authorization", authorization);
  }
  const client = request.headers.get("x-vercel-forwarded-for")?.split(",")[0];
  if (client && process.env.VERCEL === "1")
    headers.set("X-ProofLoop-Client", client);
  let host: Awaited<ReturnType<typeof assessmentHost>> | undefined;
  try {
    host = await assessmentHost(races);
    const url = new URL(
      (googleCallback ? ["v1", ...path] : path)
        .map(encodeURIComponent)
        .join("/"),
      host.baseUrl.replace(/\/$/, "") + "/",
    );
    url.search = request.nextUrl.search;
    if (host.token) headers.set("X-ProofLoop-Proxy", host.token);
    const response = await fetch(url, {
      method: request.method,
      headers,
      cache: "no-store",
      redirect: googleCallback ? "manual" : "error",
      signal: request.signal,
      body: request.method === "GET" ? undefined : await request.arrayBuffer(),
    });
    if (
      host.token &&
      !response.headers.has("x-proofloop-api") &&
      (response.status === 410 ||
        response.status === 502 ||
        response.status === 503 ||
        response.status === 504)
    ) {
      clearAssessmentHost(host);
      return Response.json(
        { detail: "The assessment backend is starting. Try again shortly." },
        { status: 503, headers: { "Retry-After": "8" } },
      );
    }
    const resultHeaders = new Headers({ "Cache-Control": "no-store" });
    if (host.region) resultHeaders.set("X-ProofLoop-Race-Region", host.region);
    for (const key of [
      "content-type",
      "content-disposition",
      "cache-control",
      "retry-after",
      "x-accel-buffering",
    ]) {
      const value = response.headers.get(key);
      if (value) resultHeaders.set(key, value);
    }
    for (const cookie of response.headers.getSetCookie()) {
      resultHeaders.append("Set-Cookie", cookie);
    }
    if (googleCallback && response.status === 303) {
      const destination = response.headers.get("location");
      if (
        !destination ||
        (!/^\/(sign-in|sign-up|workspace|operations)(\?|#|$)/.test(
          destination,
        ) &&
          accountDestination(destination) !== destination)
      ) {
        return Response.json(
          { detail: "Invalid sign-in destination." },
          { status: 502 },
        );
      }
      resultHeaders.set("Location", destination);
    }
    return new Response(response.body, {
      status: response.status,
      headers: resultHeaders,
    });
  } catch (error) {
    if (request.signal.aborted) {
      return new Response(null, { status: 499 });
    }
    clearAssessmentHost(host);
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
