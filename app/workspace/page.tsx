import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Account } from "../../components/types";
import { WorkspaceDashboard } from "../../components/workspace-dashboard";
import { WorkspacePending } from "../../components/workspace-pending";
import { assessmentHost, clearAssessmentHost } from "../../lib/assessment-host";
import {
  accountDestination,
  signInPath,
  workspaceTab,
} from "../../lib/workspace-routes";

export const metadata: Metadata = { title: "Workspace · ProofLoop" };
export const dynamic = "force-dynamic";

async function readAccount(token: string): Promise<Account | null | undefined> {
  let host: Awaited<ReturnType<typeof assessmentHost>> | undefined;
  try {
    host = await assessmentHost();
    const headers = new Headers({ Cookie: "proofloop_account=" + token });
    if (host.token) headers.set("X-ProofLoop-Proxy", host.token);
    const response = await fetch(
      host.baseUrl.replace(/\/$/, "") + "/v1/account",
      { headers, cache: "no-store", signal: AbortSignal.timeout(6000) },
    );
    if (
      response.status === 401 &&
      (!host.token || response.headers.has("x-proofloop-api"))
    ) {
      return null;
    }
    if (response.ok) return (await response.json()) as Account;
  } catch {
    // A temporary backend failure keeps the authenticated content gated.
  }
  clearAssessmentHost(host);
}

export default async function WorkspacePage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; drive?: string }>;
}) {
  const { view, drive } = await searchParams;
  const query = new URLSearchParams();
  if (typeof view === "string") query.set("view", view);
  if (typeof drive === "string") query.set("drive", drive);
  const destination = accountDestination(
    "/workspace" + (query.size ? "?" + query : ""),
  );
  const token = (await cookies()).get("proofloop_account")?.value;
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    redirect(signInPath(destination));
  }
  const account = await readAccount(token);
  if (account === null) redirect(signInPath(destination));
  if (account === undefined) return <WorkspacePending />;
  if (view && workspaceTab(account.role, view) !== view) redirect("/workspace");
  return <WorkspaceDashboard key={account.id} account={account} />;
}
