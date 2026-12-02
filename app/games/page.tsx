import type { Metadata } from "next";
import { PromptCircuit } from "./prompt-circuit";
import { requireCandidatePage } from "../../lib/server-account";
import { WorkspacePending } from "../../components/workspace-pending";
import "./games.css";

export const metadata: Metadata = {
  title: "Prompt Circuit — ProofLoop Game Modes",
  description:
    "Learn to write better AI prompts on a 3D racecourse. Take a solo practice lap or challenge a friend to a live duel.",
  robots: { index: false, follow: false },
};

export default async function GamesPage({
  searchParams,
}: {
  searchParams: Promise<{ room?: string }>;
}) {
  const { room } = await searchParams;
  const code = typeof room === "string" ? room.toUpperCase() : "";
  const destination = /^[2-9A-HJ-NP-Z]{6}$/.test(code)
    ? "/games?room=" + code
    : "/games";
  if (!(await requireCandidatePage(destination))) return <WorkspacePending />;
  return <PromptCircuit />;
}
