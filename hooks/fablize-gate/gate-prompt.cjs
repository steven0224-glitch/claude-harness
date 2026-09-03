#!/usr/bin/env node
// fablize observation gate — UserPromptSubmit.
// Classifies the new prompt's task mode and resets the per-prompt ledger so the
// Stop gate judges only this turn's evidence. Fail-open (emits {} on any error).

'use strict';
const L = require('./lib.cjs');

L.readStdinJson((input) => {
  try {
    if (L.isOff()) return L.emit({});
    const prompt = String(input.prompt || input.user_prompt || '');
    const { mode, risks } = L.classifyPrompt(prompt);

    L.updateLedger(input, (led) => {
      led.task_mode = mode;
      led.changed_files_seen = false;
      led.change_kinds = [];
      led.risk_flags = [];
      led.verification_commands = [];
      led.verification_results = [];
      led.failures = [];
      led.stop_blocks = 0;
      L.addUnique(led, 'risk_flags', risks);
    });

    L.emit({
      hookSpecificOutput: {
        hookEventName: 'UserPromptSubmit',
        additionalContext: L.contextForMode(mode, risks),
      },
    });
  } catch (e) {
    L.emit({ systemMessage: `fablize gate prompt hook failed open: ${e && e.message}` });
  }
});
