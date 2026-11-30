import type { Metadata } from "next";
import { AuthPortal } from "../../components/auth-portal";

export const metadata: Metadata = { title: "Create a workspace · ProofLoop" };

export default function Page() {
  return <AuthPortal variant="sign-up" />;
}
