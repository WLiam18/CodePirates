import type { Metadata } from "next";
import { AuthPortal } from "../../components/auth-portal";

export const metadata: Metadata = { title: "Candidate check-in · ProofLoop" };

export default function Page() {
  return <AuthPortal variant="join" />;
}
