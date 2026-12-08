import type { Metadata } from "next";
import "@fontsource/familjen-grotesk/latin-500.css";
import "@fontsource/familjen-grotesk/latin-600.css";
import "@fontsource/ibm-plex-sans/latin-400.css";
import "@fontsource/ibm-plex-sans/latin-500.css";
import "@fontsource/ibm-plex-sans/latin-600.css";
import "@fontsource/jetbrains-mono/latin-400.css";
import "./globals.css";
import "./studio.css";
import "./page-feedback.css";

export const metadata: Metadata = {
  title: "ProofLoop — Assessment Studio",
  description:
    "AI-assisted coding assessments with an evidence trail and live token budgets.",
  icons: {
    icon: { url: "/proofloop-icon.png", type: "image/png", sizes: "32x32" },
    apple: { url: "/apple-touch-icon.png", sizes: "180x180" },
  },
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
