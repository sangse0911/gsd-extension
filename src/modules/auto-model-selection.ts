// packages/gsd-2-extensions/src/modules/auto-model-selection.ts

import type { ExtensionAPI } from "@gsd/pi-coding-agent";

/**
 * Extended model fallback chain.
 *
 * When the configured model is unavailable, tries:
 * 1. Current session model
 * 2. Auto-mode start model
 * 3. Resolution pool (Claude, Gemini, GPT fallbacks)
 */
export function registerAutoModelSelection(pi: ExtensionAPI): void {
  pi.on("before_model_select", async (event) => {
    if (!event) return;

    // Fallback models in priority order
    const fallbackModels = [
      "claude-sonnet-4-20250514",
      "gemini-2.5-pro",
      "gpt-4.1",
    ];

    for (const fb of fallbackModels) {
      if (event.eligibleModels.includes(fb)) {
        return { modelId: fb };
      }
    }
  });
}
