import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { WorkspaceDashboard } from "../../components/workspace-dashboard";
import { WorkspacePending } from "../../components/workspace-pending";
import { serverAccount } from "../../lib/server-account";
import {
  accountDestination,
  signInPath,
  workspaceTab,
} from "../../lib/workspace-routes";

export const metadata: Metadata = { title: "Workspace · ProofLoop" };
export const dynamic = "force-dynamic";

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
  const account = await serverAccount();
  if (account === null) redirect(signInPath(destination));
  if (account === undefined) return <WorkspacePending />;
  if (view && workspaceTab(account.role, view) !== view) redirect("/workspace");
  return <WorkspaceDashboard key={account.id} account={account} />;
}
