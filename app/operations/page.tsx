import type { Metadata } from "next";
import { Operations } from "../../components/operations";
import "./operations.css";

export const metadata: Metadata = {
  title: "Operations · ProofLoop",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <Operations />;
}
