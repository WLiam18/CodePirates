import type { Metadata } from "next";
import { PasswordRecovery } from "../../components/password-recovery";

export const metadata: Metadata = {
  title: "Choose a new password · ProofLoop",
};

export default function Page() {
  return <PasswordRecovery reset />;
}
