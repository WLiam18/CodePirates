import type { Metadata } from "next";
import { PromptCircuit } from "./prompt-circuit";
import "./games.css";

export const metadata: Metadata = {
  title: "Prompt Circuit — ProofLoop Game Modes",
  description:
    "A live multiplayer coding race. Write the best prompt, clear the checkpoints, and take the lead.",
};

export default function GamesPage() {
  return <PromptCircuit />;
}
