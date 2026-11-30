type Example = { label: string; text: string };

export type Section = {
  id: string;
  title: string;
  paragraphs: string[];
  steps?: { title: string; text: string }[];
  examples?: [Example, Example];
};

export type Guide = {
  slug: string;
  title: string;
  description: string;
  introduction: string;
  sections: Section[];
  takeaway: string;
  check: { question: string; answer: string };
};

export const guides: Guide[] = [
  {
    slug: "efficient-prompting",
    title: "Prompt efficiently",
    description:
      "Give the assistant a clear target, the constraints that matter, and a way to check the result.",
    introduction:
      "An efficient prompt gives the assistant enough information to act and gives you a way to tell whether the result is right. Start with the behavior you want in this turn.",
    sections: [
      {
        id: "the-brief",
        title: "Write a brief the assistant can act on",
        paragraphs: [
          "Name the function or part of the code, say what it should return or change, and include the rule that would be easiest to misread. A short example can carry more information than a paragraph of adjectives.",
        ],
        steps: [
          {
            title: "Target",
            text: "Name the file, function, or behavior you want to address.",
          },
          {
            title: "Constraint",
            text: "Say which behavior must stay and which boundary case matters.",
          },
          {
            title: "Check",
            text: "Give an input and the expected result, or ask for a specific test.",
          },
        ],
      },
      {
        id: "work-an-example",
        title: "Make the expected result visible",
        paragraphs: [
          "Here the goal sounds simple. The tricky part is handling blank names while preserving the spelling and spacing of every other name.",
        ],
        examples: [
          {
            label: "Broad request",
            text: "Improve the way names are displayed.",
          },
          {
            label: "Focused request",
            text: "Update display_name(name). If it contains only spaces or is empty, return Guest. Otherwise return the original string unchanged. Check that '  ' returns Guest and ' Ada ' returns ' Ada '.",
          },
        ],
      },
      {
        id: "reuse-context",
        title: "Reuse the context you already have",
        paragraphs: [
          "In ProofLoop, the assistant receives the task and the current editable file. Point at the relevant function and state the change. When you have a failing public case, attach it so the assistant can use the input, expected result, and actual result directly.",
        ],
      },
    ],
    takeaway:
      "A prompt is ready to send when you can describe the change in one sentence and name one check that would prove it worked.",
    check: {
      question:
        "Which example better tests a shipping rule that starts at $40, an order of $60 or one of exactly $40?",
      answer:
        "Exactly $40. A rule using “more than $40” and one using “$40 or more” both accept $60. The boundary case separates them.",
    },
  },
  {
    slug: "session-compaction",
    title: "Understand session compaction",
    description:
      "See how earlier decisions and failures fit into a smaller request as a conversation grows.",
    introduction:
      "Each AI request has an input. Over a long session, that input can grow as previous prompts, code, and test results accumulate. Compaction turns older context into a smaller checkpoint so the assistant can focus on what matters now.",
    sections: [
      {
        id: "what-is-sent",
        title: "What ProofLoop sends",
        paragraphs: [
          "The current request carries the task, the current editable file, and any public failure evidence you attach. For longer sessions, ProofLoop can fold older turns into a bounded checkpoint of decisions and failures. It keeps short recent requests and proposed code changes to help connect the current request to the last few moves.",
        ],
        steps: [
          {
            title: "Older work",
            text: "Keep the relevant decisions and failure evidence in a short checkpoint.",
          },
          {
            title: "Recent changes",
            text: "Carry recent intent and code differences to explain how the workspace got here.",
          },
          {
            title: "Current request",
            text: "Send the editable file and any attached public test alongside your latest ask.",
          },
        ],
      },
      {
        id: "see-the-difference",
        title: "Follow a decision through compaction",
        paragraphs: [
          "Imagine that three earlier turns discussed duplicate tags. The checkpoint can retain the chosen rule and the evidence that led to it.",
        ],
        examples: [
          {
            label: "Earlier conversation",
            text: "The request was to remove repeats and keep first appearance order. A proposal sorted ['z', 'a', 'z'] into ['a', 'z']. The public test expected ['z', 'a'].",
          },
          {
            label: "Compact checkpoint",
            text: "Decision — Keep first appearance order.\nEvidence — ['z', 'a', 'z'] should give ['z', 'a'].",
          },
        ],
      },
      {
        id: "keep-key-details",
        title: "Carry forward anything critical",
        paragraphs: [
          "ProofLoop estimates both the compact request and the full-history version and uses the smaller one. The original transcript and code revisions remain available for review. A checkpoint is selective, so restate an essential invariant in your next prompt if the change depends on it.",
        ],
      },
    ],
    takeaway:
      "Keep the follow-up focused on the next change. Repeat a critical constraint in one line when the assistant needs it to make that change correctly.",
    check: {
      question:
        "After several edits you need the assistant to preserve the original return format. What should go in the next prompt?",
      answer:
        "Include a short line such as “Keep the return format as [name, total].” The current file and compacted history can provide the rest of the context.",
    },
  },
  {
    slug: "debugging-with-evidence",
    title: "Debug with evidence",
    description:
      "Turn a public test failure into a small, reproducible repair request.",
    introduction:
      "Start with what you observed. A failing test can tell the assistant where to look, and a passing test can tell it what to preserve.",
    sections: [
      {
        id: "capture-the-failure",
        title: "Capture the smallest failing case",
        paragraphs: [
          "Record the input, expected result, and actual result. Look for a nearby input that still works. Together they narrow the likely cause and give you two checks for the repair.",
        ],
        examples: [
          { label: "Vague report", text: "Total is wrong. Fix it." },
          {
            label: "Reproducible report",
            text: "For prices [6, 8], expected 14 and got 8. A single price still works. Inspect whether the loop overwrites the running total, then check both cases again.",
          },
        ],
      },
      {
        id: "debug-round",
        title: "Work with the injected bug",
        paragraphs: [
          "In a ProofLoop debug round, the passing solution is frozen and a controlled bug is introduced in the result adapter. Start by running the public tests and reading how the adapter changes the returned value. Ask for a repair to that editable file and attach the case that demonstrates the mismatch.",
        ],
      },
      {
        id: "confirm-the-repair",
        title: "Verify the specific repair",
        paragraphs: [
          "Read the proposed change before applying it. Run the failed case again, then check neighboring cases that had been passing. A focused repair should explain both the previous failure and the behavior you expect to keep.",
        ],
      },
    ],
    takeaway:
      "Give the assistant a reproducible mismatch and a small surface to investigate.",
    check: {
      question:
        "A test started failing only after the debug round began. Where should you inspect first?",
      answer:
        "Inspect the editable result adapter and compare its output with the public case. The build solution remains frozen during the repair.",
    },
  },
  {
    slug: "verifying-ai-code",
    title: "Verify AI-generated code",
    description:
      "Review the proposed diff and design tests that can distinguish a good solution from a lucky one.",
    introduction:
      "An assistant can sound confident, and a passing example can miss the point of a requirement. Decide what would convince you the change works, then pick checks that separate the likely mistakes.",
    sections: [
      {
        id: "review-the-diff",
        title: "Read the change in context",
        paragraphs: [
          "Inspect the proposed diff before applying it. Check that the function signature, return type, and unrelated behavior match the challenge. When a proposed edit is wider than the task, use a follow-up to narrow it.",
        ],
      },
      {
        id: "choose-tests",
        title: "Choose tests that can fail for a reason",
        paragraphs: [
          "Combine a normal case with a boundary or counterexample. For a stable ranking, two items with different scores test sorting direction. Two tied items in reverse alphabetical order test whether the original order survives.",
        ],
        examples: [
          {
            label: "Weak test request",
            text: "Add more examples of sorting players by score.",
          },
          {
            label: "Discriminating check",
            text: "Rank by descending score. Include Zara then Amit with the same score and assert that Zara stays ahead of Amit.",
          },
        ],
      },
      {
        id: "use-the-test-results",
        title: "Use public and hidden tests well",
        paragraphs: [
          "Public tests expose the inputs and results you can use to diagnose failures. Hidden tests evaluate the same task on unseen cases when you submit. If a submission fails, use the brief to reason about a missing boundary case and reproduce it with an example you can inspect.",
        ],
      },
    ],
    takeaway:
      "Choose at least one test that would pass under the correct rule and fail under a plausible wrong rule.",
    check: {
      question:
        "An undo operation should restore a deleted item to its original position. Should your first useful test delete the last item or a middle item?",
      answer:
        "Delete a middle item. Appending a restored item would pass if you deleted the last one. A middle deletion checks the actual position.",
    },
  },
  {
    slug: "working-with-token-budgets",
    title: "Work within a token budget",
    description:
      "Read the meter, understand input and output tokens, and spend what remains where it helps.",
    introduction:
      "Tokens are pieces of text processed by the model. A request can include your prompt, task context, code, and test evidence. The model’s response also uses tokens.",
    sections: [
      {
        id: "read-the-meter",
        title: "Read the estimate and the receipt",
        paragraphs: [
          "ProofLoop shows an input estimate before you send. It estimates the request context and reserves room for the response. After the call, the budget uses the provider’s reported input and output counts. A short prompt can still produce a larger request when the current file and evidence are included.",
        ],
        examples: [
          {
            label: "Before sending",
            text: "Estimated request input: about 620 tokens. The workspace needs enough budget for input and a useful response.",
          },
          {
            label: "After the response",
            text: "Reported usage: 640 input + 260 output = 900 tokens. That is the amount recorded for this turn.",
          },
        ],
      },
      {
        id: "spend-on-uncertainty",
        title: "Spend tokens on uncertainty",
        paragraphs: [
          "Keep the exact constraint, failing example, or outcome you need. Remove repeated code the workspace already sends. When a narrow change is enough, name that change and the behavior that must stay in place.",
        ],
      },
      {
        id: "when-the-budget-is-low",
        title: "Plan the next move when the budget is low",
        paragraphs: [
          "Run the public tests and pick the failure that will tell you the most. You can continue editing and running tests after the AI budget is spent. Save the next AI request for the point where its answer changes your decision.",
        ],
      },
    ],
    takeaway:
      "Use the estimate to plan your next request and the receipt to learn what it actually cost.",
    check: {
      question:
        "Your prompt has 30 words. Can you predict the whole request’s token count from that alone?",
      answer:
        "The request also includes context such as the task and editable file. Use the workspace’s estimate, then check the provider’s receipt after generation.",
    },
  },
  {
    slug: "writing-better-follow-ups",
    title: "Write better follow-ups",
    description:
      "Use a test result or a reviewed change to make your next request more precise.",
    introduction:
      "A follow-up is a chance to use what you’ve learned. Connect your next request to a result, then identify what to change and what to preserve.",
    sections: [
      {
        id: "capture-what-changed",
        title: "Say what changed since the first request",
        paragraphs: [
          "Start with an observation from the latest run or diff. A test name, a small input, or an unexpected return value gives the assistant a concrete reason to revise its proposal.",
        ],
        examples: [
          {
            label: "Repeated request",
            text: "Try again. The duplicate removal still needs improving.",
          },
          {
            label: "Evidence-led follow-up",
            text: "Duplicate removal passes, but ['z', 'a', 'z'] returns ['a', 'z']. Preserve first appearance order, so this case returns ['z', 'a']. Keep returning a list.",
          },
        ],
      },
      {
        id: "change-one-thing",
        title: "Make one useful revision at a time",
        paragraphs: [
          "Ask for the smallest change that can address the observed issue. Review its diff and run your checks against that revision. If several things move at once, a green result tells you less about which change mattered.",
        ],
      },
      {
        id: "show-your-reasoning",
        title: "Leave a trail someone can follow",
        paragraphs: [
          "ProofLoop reviews prompt quality, improvement across prompts, and the build and debug test outcomes. A good trail connects the original request, the evidence from a run, and the edit you asked for next. Focus on making that connection visible in your own words.",
        ],
      },
    ],
    takeaway:
      "When a test fails, use its outcome to change the next prompt and give the assistant a focused check.",
    check: {
      question:
        "The assistant fixed the empty-list case, but its change broke a working single-item case. What belongs in your next request?",
      answer:
        "Describe the new mismatch, ask for a repair to the single-item case, and explicitly preserve the empty-list behavior. Rerun both checks after reviewing the diff.",
    },
  },
];
