const publicCases = [
  { name: "Future retry", expected: "40" },
  { name: "Due now", expected: "0" },
  { name: "Overdue retry", expected: "0" },
  { name: "Attempts exhausted", expected: "None" },
] as const;

export const sampleAssessment = {
  task: "Retry Scheduler",
  language: "Python",
  signature: "solve(retry_at, now, attempts_remaining)",
  description: "Return the delay until a retry is due.",
  budget: 8000,
  publicCases,
  hiddenCount: 4,
  regression: { test: publicCases[1], actual: "None" },
  rubricFlags: ["I/O contract", "Edge cases", "Verification"],
  reviewer: {
    draft: 38,
    reason: "The initial prompt names both boundaries and asks to test them.",
  },
  score: [
    { label: "Prompt quality", points: 40, color: "quality" },
    { label: "Prompt improvement", points: 10, color: "improvement" },
    { label: "Build tests", points: 30, color: "build" },
    { label: "Debug tests", points: 20, color: "debug" },
  ],
} as const;

export const sampleSteps = [
  {
    label: "Prompt",
    title: "Say what the code needs to do.",
    description: "Name the expected output and the edge case that matters.",
    speaker: "Candidate prompt",
    prompt:
      "Implement solve using integer timestamps in seconds. Return 0 when due or overdue and None when attempts are exhausted. Test the overdue and exhausted boundaries.",
    spent: 920,
    result: "pending",
  },
  {
    label: "Test",
    title: "Check the behavior with evidence.",
    description:
      "Passing the build tests opens a reproducible debugging round.",
    speaker: "Candidate follow-up",
    prompt:
      "Run the public tests. Check that a future retry returns the delay, due now returns 0, and no attempts returns None.",
    spent: 1480,
    result: "build",
  },
  {
    label: "Debug",
    title: "Explain why the result changed.",
    description:
      "The build is frozen. Trace the mismatch in the editable adapter.",
    speaker: "Candidate repair prompt",
    prompt:
      "The adapter turns a valid 0 into None. Preserve 0, leave exhausted retries unchanged, and verify the due-now case again.",
    spent: 2140,
    result: "repaired",
  },
] as const;

export type SampleStep = (typeof sampleSteps)[number];
export const sampleTotal = sampleAssessment.score.reduce(
  (sum, criterion) => sum + criterion.points,
  0,
);
export const formatTokens = new Intl.NumberFormat("en-US").format;
