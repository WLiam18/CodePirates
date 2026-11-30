"""Authored feedback for the five beginner skills tested in Prompt Circuit."""


def option(text, points, feedback):
    return {"text": text, "points": points, "feedback": feedback}


QUESTIONS = (
    {
        "skill": "Give the AI a target",
        "task": "You want a function that totals prices in a shopping basket.",
        "choices": (
            option("Write total(prices) in Python. Return the sum of the numbers, or 0 for an empty list.", 20,
                   "Name the input, output, and one boundary case. The AI can implement it without guessing."),
            option("Write a Python function that sums the prices in a list.", 10,
                   "The goal and input are clear. Specify the result for an empty list to remove a guess."),
            option("Build something really good for my shopping basket.", 0,
                   "Name the function and the result you want. “Really good” gives the AI no way to check its work."),
        ),
    },
    {
        "id": "e-ceil",
        "skill": "Show a useful example",
        "task": "An app should show a delivery time in minutes, rounded up.",
        "choices": (
            option("Round seconds up to whole minutes. For example, 61 seconds should return 2 minutes.", 20,
                   "An input just past a boundary shows exactly how to round."),
            option("Round the estimate up. For example, 120 seconds should return 2 minutes.", 10,
                   "The example is valid, but even rounding down would pass it. Try a value between whole minutes."),
            option("Here are ten examples of how the delivery page should look.", 0,
                   "A single example of the calculation would help more than page layouts."),
        ),
    },
    {
        "skill": "Debug with evidence",
        "task": "A discount test returns $5 when you expect $2.50 for a $25 order.",
        "choices": (
            option("For $25 at 10%, expected $2.50 but got $5. Check where the rate is applied and fix that calculation.", 20,
                   "Give the AI the input, expected result, and actual result so it can narrow the search."),
            option("Check the calculation that applies the discount to a $25 order.", 10,
                   "You've named the right calculation. Add the rate and the mismatch so the AI can reproduce it."),
            option("The discount is broken. Rewrite checkout from scratch.", 0,
                   "A rewrite risks changing working code. Start with the smallest reproducible failure."),
        ),
    },
    {
        "id": "e-search",
        "skill": "Keep the change small",
        "task": "Search works. You only need it to ignore capitalization.",
        "choices": (
            option("Make search case-insensitive. Keep its existing order, filters, and return format.", 20,
                   "Say what changes and what stays. The AI can make one focused edit without rewriting working behavior."),
            option("Update search so uppercase and lowercase queries match.", 10,
                   "That states the change. Naming behavior to preserve helps avoid accidental edits elsewhere."),
            option("Rewrite search, add suggestions, and update all the filters while you're there.", 0,
                   "Extra changes spend context and make it harder to verify the one behavior you need."),
        ),
    },
    {
        "id": "e-max",
        "skill": "Ask for a check",
        "task": "The AI wrote a function that finds the biggest number in a list.",
        "choices": (
            option("Test [3, 8, 2] → 8 and [-4, -2] → -2. Explain any failure before changing the code.", 20,
                   "A normal case plus an all-negative case can catch a bad initial value. Concrete results make tests actionable."),
            option("Add one test that finds the biggest number in a positive list.", 10,
                   "A normal case is a start. Add one case that could expose a mistaken assumption."),
            option("Tell me whether the code is perfect.", 0,
                   "Ask for checks with exact inputs and outputs you can verify yourself."),
        ),
    },
)


TUTORIAL = (
    {
        "skill": "Be specific",
        "task": "You need a function that greets someone by name.",
        "choices": (
            option("Make the greeting nice.", 0, "Describe what the function receives and the exact text you need back."),
            option("Write greet(name) and return 'Hello, ' followed by the name.", 20,
                   "A function name, input, and exact output give the AI a target it can test."),
            option("Write a greeting function in Python.", 10, "This sets a goal, but the AI still has to guess the greeting and input."),
        ),
    },
    {
        "skill": "Use one example",
        "task": "A label must always show two digits, so 7 should appear as 07.",
        "choices": (
            option("Make the label look correct with every number.", 0, "The assistant needs a rule it can follow."),
            option("Pad single-digit numbers on the left with 0. For example, 7 becomes '07'.", 20,
                   "A short example makes “pad” concrete and gives you a quick way to check the answer."),
            option("Format the number as a two-digit label.", 10, "The target is clear. Showing which side to pad removes the remaining ambiguity."),
        ),
    },
    {
        "skill": "Give evidence",
        "task": "A total should be 14, but it is showing 8 for prices 6 and 8.",
        "choices": (
            option("Fix the problem right away.", 0, "Point to the exact input and mismatch so the AI can reproduce it."),
            option("For prices [6, 8], I expected 14 but got 8. Check whether the loop adds each price.", 20,
                   "The input, expected result, and actual result narrow the search without a long transcript."),
            option("Check the code that adds the prices.", 10, "You gave the location. Add the exact failing example to make it actionable."),
        ),
    },
)
