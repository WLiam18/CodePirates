import type { NextRequest } from "next/server";
import { isIP } from "node:net";
import { assessmentFetch, AssessmentStarting } from "./assessment-host";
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
    "x-proofloop-proctor",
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
  const trustedClientHeader = process.env.PROOFLOOP_CLIENT_IP_HEADER;
  const client = process.env.VERCEL === "1"
    ? request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim()
    : trustedClientHeader && request.headers.get(trustedClientHeader)?.split(",").at(-1)?.trim();
  if (client && isIP(client)) headers.set("X-ProofLoop-Client", client);
  try {
    const endpoint = (googleCallback ? ["v1", ...path] : path)
      .map(encodeURIComponent)
      .join("/") + request.nextUrl.search;
    const { response, host } = await assessmentFetch(
      endpoint,
      {
        method: request.method,
        headers,
        cache: "no-store",
        redirect: googleCallback ? "manual" : "error",
        signal: request.signal,
        body: request.method === "GET" ? undefined : await request.arrayBuffer(),
      },
      { races, retryRead: request.method === "GET" && !googleCallback },
    );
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
    if (error instanceof AssessmentStarting) {
      return Response.json(
        { detail: "We’re still reconnecting to the assessment service. Try again in a moment." },
        { status: 503, headers: { "Retry-After": "2", "X-ProofLoop-Starting": "1" } },
      );
    }
    console.error(
      "Assessment backend request failed",
      error instanceof Error ? error.name : "unknown",
    );
    return Response.json(
      {
        detail: "The connection to the assessment service was interrupted. Refresh to check your progress.",
      },
      { status: 503 },
    );
  }
}
