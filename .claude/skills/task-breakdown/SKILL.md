---
name: task-breakdown
description: Break one long message, dictation or recording transcript that holds many requests (10, 50 or more) into separate, numbered tasks, so none is missed. Use when a message lists several jobs at once, when the input is a transcript or dictation, or when the owner says "break this down", "make tasks", "list everything I said" or "do all of these".
---

# Task breakdown

A long spoken message packs many jobs into one run of words. Work through it as a checklist, not as one request. The
owner must be able to see every task, and check that none was dropped.

## 1. Keep the original

- Save the exact input to a file in the scratchpad (for example `scratchpad/transcript-<date>.md`). Never edit it.
- Note its length: sentences and any numbered or spoken cues ("first", "also", "one more thing", "and then").

## 2. Split it into tasks

- One task per action. A sentence with "and", "also" or "then" usually holds two tasks. Split it.
- Give each task: **verb + object + where + done-when**. Example: "Move the notes folder dialog above the tour: done when
  the dialog shows over the tour in the browser test."
- Tag each task: `code`, `docs`, `release`, `site`, `ask` (needs the owner), or `routine` (repeats: ask whether to schedule it).
- Note dependencies ("after X", "before Y") and the order they must run in.
- Group tasks that touch the same file together, so one change covers them.
- Ideas, opinions and background ("I like the look of…") are not tasks. List them separately, so they are not lost.

## 3. Find what is unclear

- Ambiguous items go to an `ask` list with one short question each, and a recommended answer.
- Anything outward-facing (publish, delete, send, spend money, change a public address) is never guessed. It needs a yes.

## 4. Show the list and wait (unless told to go)

- Show the numbered task table: #, task, tag, depends on, status. Then the `ask` list. Keep it short enough to read.
- If the owner says "go" or "all of them", start. If not, wait for approval or changes.

## 5. Track and execute

- Create one tracked task per item (TaskCreate), with dependencies set, and mark each in progress, then done.
- Do one item at a time, verify it (test, screenshot, command output), then mark it done. Do not batch unverified work.
- After every ten tasks, report: done, blocked, asks.

## 6. Coverage check (before the final report)

- Go back to the saved original. For each sentence or cue, name the task number it became, or write "idea" or "not a task".
- Any sentence with no mapping is a missed task: add it and do it, or ask.
- Final report: the mapping table, what is done, what is blocked and why, and the asks still open.

## Rules

- Never silently drop a task. If one cannot be done, say so and say why.
- Do not merge two owner requests into one task just to shorten the list.
- For a recording, use the transcript the owner gives you. Ask for a transcript if only audio is available.
- Keep the original and the mapping in the scratchpad, so the owner can check them later.
