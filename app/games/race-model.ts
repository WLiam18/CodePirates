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
    description: "Practice with familiar examples. Up to 25 seconds per gate.",
  },
  medium: {
    label: "Medium",
    description: "Spot the missing detail. Up to 35 seconds per gate.",
  },
  hard: {
    label: "Hard",
    description: "Work through real debugging and design trade-offs. Up to 50 seconds per gate.",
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
  brief?: string;
  opens?: number;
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
  options?: PromptOption[];
  selected_index?: number | null;
};

type PromptOption = { text: string; points: number; feedback: string };

export type PracticeFocus = {
  gate: number;
  skill: string;
  tip: string;
  source: "guide" | "laya";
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
  schedule?: [opens: number, closes: number][] | null;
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
  choices: PromptOption[];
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
  if (room.schedule) {
    const launch = 0.06 * Math.min(1, elapsedOnCourse / room.schedule[0][0]);
    const maxReading = Math.log1p(room.timing.window / 4);
    const checkpoints = room.schedule.reduce(
      (distance, [opens, closes], index) => {
        const reading = Math.max(0, Math.min(elapsedOnCourse, closes) - opens);
        const approach = Math.log1p(reading / 4) / maxReading;
        const boost = Math.min(1, Math.max(0, (elapsedOnCourse - closes) / 4));
        const blend = boost * boost * (3 - 2 * boost);
        return (
          distance +
          0.022 * approach +
          (0.122 + (driver.boosts[index] ?? 0) * 0.0011) * blend
        );
      },
      0,
    );
    return Math.min(
      1,
      launch +
        checkpoints +
        Math.max(0, elapsedOnCourse - room.last_close - 4) * 0.05,
    );
  }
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
