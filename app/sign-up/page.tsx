import type { Metadata } from "next";
import { AuthPortal } from "../../components/auth-portal";
import { accountDestination } from "../../lib/workspace-routes";

export const metadata: Metadata = { title: "Create an account · ProofLoop" };

export const dynamic = "force-dynamic";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  return (
    <AuthPortal
      variant="sign-up"
      returnTo={accountDestination(next)}
      googleAvailable={Boolean(
        process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET,
      )}
      recoveryAvailable={Boolean(
        (process.env.BREVO_API_KEY && process.env.BREVO_FROM) ||
        (process.env.RESEND_API_KEY && process.env.RESEND_FROM),
      )}
    />
  );
}
