---
name: opus-handoff
description: Use when the user asks to hand this thread off to Opus, or to have Opus implement what you planned together. Also use when a queued message names this skill. For T3 Code.
---

# Opus Handoff

The user plans and chats with a GPT model, has Claude Opus do the
implementation to save GPT usage, and gets the final message from the GPT
model again. One thread does all three, so each model sees the whole chat:

1. **Hand off** (GPT): write the plan summary and switch the thread to Opus.
2. **Implement** (Opus): do the work, then switch the thread back.
3. **Final message** (GPT): tell the user what was done.

Follow the section for your part. A queued message tells Opus and the GPT
model which part they are in. If the user asks for a handoff and you are
already a Claude model, skip the handoff and do the work.

## Switching needs a helper

No model can move its own thread to another provider while its turn is
running. T3 rejects it with "has an active turn". So the model that is
handing off starts a small Claude helper, then ends its turn. The helper
waits for the turn to end, switches the thread, and queues the next
message.

To start a helper:

1. Get this thread's id. Call `t3_thread_configure` with no arguments and
   use its `threadId`. Don't use a thread id from a message header or
   `parentThreadId` from `orchestrator_capabilities`. Those can name a
   different thread.
2. Call `orchestrator_capabilities` with search `claude` and pick the
   smallest Claude Haiku under provider `claudeAgent`. Effort `low`.
3. Call `delegate_task` with the Haiku target, `mode: "async"`,
   `role: "general"`, and `runtimeMode: "inherit"`. Use `inherit` even
   though AGENTS.md says Claude children get `full-access`. A child can't
   have a broader mode than this thread, and T3 rejects it.
4. End your turn right away. Don't wait for the helper.

Helper task. Fill in `<THREAD_ID>`, `<MODEL_SELECTION>` (as
`{"instanceId", "model", "options"}`), `<MODEL>`, and `<MESSAGE>`:

```
You are a handoff helper. Do only these steps, then stop. Load T3 tools
with ToolSearch if they are deferred.
1. Call t3_thread_wait on thread <THREAD_ID>. Repeat after each timeout
   until its status is not running or starting.
2. Call t3_thread_configure with threadId <THREAD_ID> and modelSelection
   <MODEL_SELECTION>.
3. Call t3_thread_configure with threadId <THREAD_ID> and no
   modelSelection. If the model is not <MODEL>, stop and report. Do not
   send the message.
4. Call t3_thread_send with threadId <THREAD_ID>, mode "queue", and this
   message, exactly:
<MESSAGE>
5. Report each call's result, with exact error text. Make no other calls.
```

The helper's result comes back to the thread as a notice. If it arrives
after the switch, ignore it. If it says the switch or the send failed, see
"If a switch fails".

## 1. Hand off (GPT)

Do no implementation yourself.

1. **Write the handoff summary** as a normal chat message. Opus reads the
   whole thread, but this is what it will follow. Keep it short:
   - Goal, in 1-2 sentences.
   - Decisions made. Options you rejected, and why.
   - Out of scope.
   - Open questions you didn't settle, and the default to use for each.
   - How to prove the change works.
   - Files it likely touches. Mark which you read and which are guesses.
2. **Record your own model.** From `t3_thread_configure` with no arguments,
   copy this thread's `modelSelection`. Opus uses it to switch back to you.
3. **Pick Opus.** Call `orchestrator_capabilities` with search `claude` and
   pick the latest Claude Opus under `claudeAgent`. Effort `high`, unless
   the user named one. If Opus isn't available, stop and tell the user.
   Don't substitute another model.
4. **Start a helper** that switches to Opus and sends this message:

   ```
   opus-handoff, part 2: implement. Use the opus-handoff skill.
   Mode: <MODE>
   Switch back to: <YOUR_MODEL_SELECTION>
   ```

   `<MODE>`: `full send` or `full stop` if the user said one, otherwise
   `plain`. `<YOUR_MODEL_SELECTION>`: the JSON from step 2.
5. **Hand back.** Tell the user in 1-2 lines that Opus takes over when this
   turn ends, and in which mode. Then end your turn.

## 2. Implement (Opus)

1. **Check the plan.** Read the handoff summary and the code it touches.
   If the code shows part of the plan is wrong, stop and ask the user with
   the question tool instead of building around it.
2. **Do the work** for the mode in the queued message:
   - `full send`: follow the `full-send` skill through the merge.
   - `full stop`: follow the `full-stop` skill to a PR ready to merge.
   - `plain`: implement and prove the change. Don't push or open a PR.
3. **Write the report** as your last chat message. The GPT model turns it
   into the final message for the user, so put every fact there:
   what changed (files and behavior), the PR link and merge commit if any,
   your proof, review findings fixed and declined, each decision you made
   for the user, and what is left or risky. Plain facts are enough. Don't
   polish it for the user.
4. **Switch back.** Start a helper that switches to the `Switch back to`
   model from the queued message and sends this message:

   ```
   opus-handoff, part 3: final message. Use the opus-handoff skill.
   ```

   Then end your turn.

Switch back only when the work is finished and nothing still needs you.
Not while you wait on the user's answer to a question, and not while a PR
watcher could still wake this thread. Under full send or full stop, call
`unwatch_pull_request` first. A wake after the switch would go to the GPT
model instead of you.

## 3. Final message (GPT)

Write the user's final message from Opus's report and the thread. Read
earlier items with `t3_thread_read` if the report points to something you
can't see. Lead with the result. Include the PR link, the proof, decisions
the user should know about, and anything left or risky. Don't do more
work, and don't hand off again unless the user asks.

## If a switch fails

- **Handing off to Opus failed:** don't implement. Tell the user the error
  text, and that they can switch to Opus in the model picker and send
  "go".
- **Switching back failed:** Opus's report is already in the thread, so
  nothing is lost. A GPT usage limit can also make the final turn fail.
  The user can read the report or switch back in the model picker.

## Notes

- Opus keeps this thread's permission mode. In `auto`, Claude's own checks
  may stop some steps, such as a push or a merge. Mention this when you
  hand off if the mode is `auto` and the user asked for full send or full
  stop.
- Each handoff costs two small Haiku helper runs.
