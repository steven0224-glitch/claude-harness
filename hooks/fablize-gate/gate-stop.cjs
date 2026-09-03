#!/usr/bin/env node
// fablize observation gate — Stop.
// Blocks completion when this turn's observed ledger shows a DEEP, non-docs task
// that changed files but has no observed successful verification. Capped at
// MAX_STOP_BLOCKS reminders, then allows with a warning. Fails open.

'use strict';
const L = require('./lib.cjs');

L.readStdinJson((input) => {
  try {
    if (L.isOff()) return L.emit({});
    // Respect the loop guard so we never block twice in a row on the same stop.
    if (input.stop_hook_active === true) return L.emit({});

    const led = L.loadLedger(input);
    const { block, reason } = L.shouldBlockStop(led);
    if (block) {
      led.stop_blocks = (parseInt(led.stop_blocks || 0, 10) || 0) + 1;
      L.saveLedger(input, led);
      return L.emit({ decision: 'block', reason });
    }

    const warning = L.warningAfterMaxBlocks(led);
    if (warning) {
      L.emit({
        systemMessage: warning,
        hookSpecificOutput: { hookEventName: 'Stop', additionalContext: warning },
      });
    } else {
      L.emit({});
    }
  } catch (e) {
    L.emit({ systemMessage: `fablize gate stop hook failed open: ${e && e.message}` });
  }
});
