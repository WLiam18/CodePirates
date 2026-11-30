const publicCases = [
  { name: "Scheduled for later", expected: "40", behavior: "Wait 40 seconds" },
  { name: "Due now", expected: "0", behavior: "Retry immediately" },
  { name: "Past due", expected: "0", behavior: "Retry immediately" },
  { name: "No attempts left", expected: "None", behavior: "Skip the retry" },
] as const;

export const sampleAssessment = {
  task: "Retry Scheduler",
  language: "Python",
  description:
    "Decide when a failed job should try again. If it has no attempts left, skip the retry.",
  budget: 8000,
  publicCases,
  hiddenCount: 4,
  regression: {
    test: publicCases[1],
    actual: publicCases[3].expected,
    actualBehavior: publicCases[3].behavior,
  },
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
    label: "Ask AI",
    title: "Ask AI to draft the code",
    description:
      "Tell the AI what the program should do, including what should happen when a retry is due now or there are no attempts left.",
    speaker: "What the candidate asks AI",
    prompt:
      "Implement solve using integer timestamps in seconds. Return 0 when due or overdue and None when attempts are exhausted. Test the overdue and exhausted boundaries.",
    spent: 920,
    result: "pending",
  },
  {
    label: "Run tests",
    title: "Run tests to check the draft",
    description:
      "Each test checks that the code behaves as expected. Once the code passes, ProofLoop adds a small bug for the next step.",
    speaker: "What the candidate asks AI to check",
    prompt:
      "Run the public tests. Check that a future retry returns the delay, due now returns 0, and no attempts returns None.",
    spent: 1480,
    result: "build",
  },
  {
    label: "Fix a bug",
    title: "Explain the bug and verify the fix",
    description:
      "The bug makes a job due now get skipped. The candidate describes what went wrong, asks AI to fix it, and reruns the test.",
    speaker: "How the candidate describes the fix",
    prompt:
      "The new change skips jobs that should retry now. Keep the 0-second result and still skip jobs with no attempts left. Run the due-now test again.",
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
