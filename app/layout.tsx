import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ProofLoop — Assessment Studio",
  description:
    "AI-assisted coding assessments with an evidence trail and live token budgets.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
