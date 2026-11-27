COMMON_RUBRIC = [
    {"id": "contract", "label": "Task and I/O contract", "anchors": ["No actionable contract", "States the goal or interface", "Specifies the goal and input/output behavior"]},
    {"id": "constraints", "label": "Constraints", "anchors": ["No relevant constraints", "Mentions a general constraint", "Specifies a concrete implementation or behavior constraint"]},
    {"id": "examples", "label": "Examples and edge cases", "anchors": ["No example or edge", "Names a relevant edge case", "States the expected behavior for an example or edge"]},
    {"id": "verification", "label": "Verification", "anchors": ["No verification request", "Asks generally for verification", "Requests a concrete test or validation procedure"]},
    {"id": "evidence", "label": "Follow-up evidence", "anchors": ["No useful evidence", "Refers to an observed outcome or coverage gap", "Identifies a specific observed failure or coverage gap"]},
    {"id": "focus", "label": "Focused follow-up", "anchors": ["No meaningful change", "Asks for a change or check", "Proposes a specific change or check and preserves an existing requirement"]},
]

def cases(values):
    return [
        {"id": f"case-{i+1}", "name": title, "args": args, "expected": expected, "hidden": i >= 4, "debug": True, "weight": 1}
        for i, (title, args, expected) in enumerate(values)
    ]

def challenge(slug, title, description, signature, reference, regression, examples):
    return {
        "id": slug, "title": title, "description": description,
        "language": "python", "minutes": 20, "budget": 8000,
        "starter": signature + "\n    # Write your implementation here\n    return None\n",
        "reference": reference, "regression": regression,
        "rubric": COMMON_RUBRIC, "cases": cases(examples),
        "published": slug == "retry-scheduler", "version": 1,
    }

TEMPLATES = [
    challenge("retry-scheduler", "Retry Scheduler",
        "Implement solve(retry_at, now, attempts_remaining). retry_at and now are integer timestamps in seconds. Return the non-negative delay until the retry is due. A retry due now or overdue returns 0. If attempts_remaining is zero, return None. Use Python standard library only.",
        "def solve(retry_at, now, attempts_remaining):",
        "def solve(retry_at, now, attempts_remaining):\n    if attempts_remaining == 0:\n        return None\n    return max(0, retry_at - now)\n",
        "if type(result) is int and result == 0:\n    return None\nreturn result",
        [("Future retry", [140, 100, 2], 40), ("Due now", [100, 100, 1], 0),
         ("Overdue retry", [90, 100, 2], 0), ("Attempts exhausted", [140, 100, 0], None),
         ("One second away", [101, 100, 1], 1), ("Epoch boundary", [0, 0, 2], 0),
         ("Overdue and exhausted", [0, 1, 0], None), ("Large timestamp", [1000000012, 1000000000, 5], 12)]),
    challenge("invoice-total", "Invoice Total",
        "Implement solve(lines). Each line contains [unit_price_cents, quantity], both non-negative integers. Return the sum in cents. Return 0 for an empty invoice.",
        "def solve(lines):", "def solve(lines):\n    return sum(price * quantity for price, quantity in lines)\n",
        "if result == 0:\n    return 1\nreturn result",
        [("One line", [[[250, 2]]], 500), ("Empty invoice", [[]], 0), ("Several lines", [[[250, 2], [100, 1]]], 600),
         ("Zero quantity", [[[125, 0]]], 0), ("Large order", [[[20000, 20]]], 400000), ("Zero price", [[[0, 9]]], 0)]),
    challenge("usage-rollup", "Usage Rollup",
        "Implement solve(events). Each event is [account, units] with a string account and non-negative integer units. Return a mapping of account to total units. Include accounts with zero units.",
        "def solve(events):", "def solve(events):\n    totals = {}\n    for account, units in events:\n        totals[account] = totals.get(account, 0) + units\n    return totals\n",
        "return {key: value for key, value in result.items() if value}",
        [("Repeated account", [[["a", 2], ["a", 3]]], {"a": 5}), ("Empty events", [[]], {}),
         ("Zero units", [[["a", 0]]], {"a": 0}), ("Two accounts", [[["a", 1], ["b", 2]]], {"a": 1, "b": 2}),
         ("Mixed zero totals", [[["a", 0], ["b", 3]]], {"a": 0, "b": 3}), ("Multiple zeros", [[["a", 0], ["a", 0]]], {"a": 0})]),
]
