import type { Metadata } from "next";
import { PromptCircuit } from "./prompt-circuit";
import "./games.css";

export const metadata: Metadata = {
  title: "Prompt Circuit — ProofLoop Game Modes",
  description:
    "Learn to write better AI prompts on a 3D racecourse. Take a solo practice lap or challenge a friend to a live duel.",
};

export default function GamesPage() {
  return <PromptCircuit />;
}
