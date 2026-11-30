import type { MutableRefObject } from "react";

export const cars = [
  { id: "formula", name: "Vector", style: "Open-wheel" },
  { id: "wedge", name: "Apex", style: "Touring" },
  { id: "rally", name: "Scout", style: "Rally" },
] as const;

export type CarId = (typeof cars)[number]["id"];
export const difficulties = {
  easy: {
    label: "Easy",
    description: "Practice the fundamentals with clear choices.",
  },
  medium: {
    label: "Medium",
    description: "Spot the missing detail in plausible prompts.",
  },
  hard: {
    label: "Hard",
    description: "Compare close calls in context, scope, and verification.",
  },
} as const;
export type Difficulty = keyof typeof difficulties;
export type CameraView = "chase" | "track";
export type Seat = { code: string; token: string };
export type Driver = {
  id: string;
  name: string;
  car: CarId;
  lane: number;
  score: number;
  boosts: number[];
  answered: boolean;
};

export type PromptGate = {
  index: number;
  skill: string;
  task: string;
  closes: number;
  choices: string[];
};

export type Receipt = {
  index: number;
  skill: string;
  task: string;
  points: number;
  best: string;
  selected: string | null;
  feedback: string;
  best_feedback: string;
};

export type RaceTiming = {
  first: number;
  interval: number;
  window: number;
  duration: number;
};
export type RaceRoom = {
  code: string;
  sequence: number;
  state: "lobby" | "countdown" | "racing" | "results";
  now: number;
  starts: number | null;
  host: string;
  difficulty: Difficulty;
  players: Driver[];
  timing: RaceTiming;
  gate_count: number;
  last_close: number;
  gate: PromptGate | null;
  winners: string[];
  you: { id: string; locked_choice: number | null; receipts: Receipt[] };
};

export type RaceHistoryEntry = {
  id: string;
  code: string;
  difficulty: Difficulty;
  finished: number;
  opponent: string;
  score: number;
  opponent_score: number;
  receipts: Receipt[];
};

export type TutorialQuestion = {
  skill: string;
  task: string;
  choices: { text: string; points: number; feedback: string }[];
};

export type FrameDriver = Pick<Driver, "id" | "car" | "lane"> & {
  progress: number;
  boosting: boolean;
};
export type RaceFrame = {
  cars: FrameDriver[];
  focus: string;
  view: CameraView;
};
export type FrameSource = MutableRefObject<(now: number) => RaceFrame>;
export const assetRoot = "/game/solstice/";
export const duelLaps = 2;

export function carInfo(id: CarId) {
  return cars.find((car) => car.id === id) ?? cars[0];
}

export function progressFor(room: RaceRoom, driver: Driver, elapsed: number) {
  const elapsedOnCourse = Math.max(0, elapsed);
  const base =
    (0.81 * Math.min(elapsedOnCourse, room.last_close)) / room.last_close +
    Math.max(0, elapsedOnCourse - room.last_close) / 75;
  const bonus = driver.boosts.reduce((total, points, index) => {
    const close =
      room.timing.first + index * room.timing.interval + room.timing.window;
    const step = Math.min(1, Math.max(0, (elapsedOnCourse - close) / 5));
    return total + points * 0.0011 * step * step * (3 - 2 * step);
  }, 0);
  return Math.min(1, base + bonus);
}
