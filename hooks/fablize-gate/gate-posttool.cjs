#!/usr/bin/env node
// fablize observation gate — PostToolUse (Bash|Edit|Write|NotebookEdit|MultiEdit).
// Records observed evidence after each tool call: whether files changed (and their
// kind), and whether a verification command ran and observably succeeded or failed.
// Fail-open.

'use strict';
const L = require('./lib.cjs');

L.readStdinJson((input) => {
  try {
    if (L.isOff()) return L.emit({});
    const kinds = L.changedKinds(input);
    const failure = L.detectFailure(input);
    const verification = L.verificationRecord(input);
    const command = L.commandFromInput(input);

    const led = L.updateLedger(input, (l) => {
      if (kinds.length) {
        l.changed_files_seen = true;
        L.addUnique(l, 'change_kinds', kinds);
        l.verification_results = [];
        l.verification_commands = [];
      }
      if (verification) {
        l.verification_results.push(verification);
        if (command) l.verification_commands.push(verification.command);
      }
      if (failure) l.failures.push(failure);
    });

    // silent-recovery guard: recover quietly from one-offs, but disclose a
    // repeating failure class (>=2 of the same normalized signature).
    const repeat = failure ? L.repeatedFailure(led.failures || []) : null;
    if (repeat) {
      const count = repeat[1];
      L.emit({
        hookSpecificOutput: {
          hookEventName: 'PostToolUse',
          additionalContext: `fablize: the same class of failure has repeated ${count} times. Stop retrying silently — report it briefly (what failed / recovery already tried / next path).`,
        },
      });
    } else if (failure) {
      L.emit({
        hookSpecificOutput: {
          hookEventName: 'PostToolUse',
          additionalContext: 'fablize gate observed a tool failure. Do not report completion until it is fixed, isolated as a known baseline, or explicitly documented.',
        },
      });
    } else {
      L.emit({});
    }
  } catch (e) {
    L.emit({ systemMessage: `fablize gate post-tool hook failed open: ${e && e.message}` });
  }
});
