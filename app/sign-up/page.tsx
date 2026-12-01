import type { Metadata } from "next";
import { AuthPortal } from "../../components/auth-portal";

export const metadata: Metadata = { title: "Create a workspace · ProofLoop" };

export const dynamic = "force-dynamic";

export default function Page() {
  return (
    <AuthPortal
      variant="sign-up"
      googleAvailable={Boolean(
        process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET,
      )}
      recoveryAvailable={Boolean(
        process.env.RESEND_API_KEY && process.env.RESEND_FROM,
      )}
    />
  );
}
