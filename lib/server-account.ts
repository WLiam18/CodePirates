import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Account } from "../components/types";
import { assessmentFetch } from "./assessment-host";
import { signInPath } from "./workspace-routes";

async function readAccount(token: string): Promise<Account | null | undefined> {
  try {
    const headers = new Headers({ Cookie: "proofloop_account=" + token });
    const { response, host } = await assessmentFetch(
      "v1/account",
      { headers, cache: "no-store" },
      { retryRead: true, requestTimeout: 6000 },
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
}

export async function serverAccount() {
  const token = (await cookies()).get("proofloop_account")?.value;
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  return readAccount(token);
}

export async function requireCandidatePage(destination: string) {
  const account = await serverAccount();
  if (account === null) redirect(signInPath(destination));
  if (account && account.role !== "candidate") redirect("/workspace");
  return account;
}
