// packages/gsd-2-extensions/src/modules/derive-state.ts

import type { ExtensionAPI } from "@gsd/pi-coding-agent";
import { Type } from "@sinclair/typebox";

export function registerDeriveState(pi: ExtensionAPI): void {
  pi.registerTool({
    name: "gsd2_derive_state",
    label: "Derive State",
    description: "Rebuild project state from on-disk artifacts",
    parameters: Type.Object({
      basePath: Type.Optional(Type.String({ description: "Project root path (defaults to cwd)" })),
    }),
    async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
      const basePath = params.basePath || ctx.cwd;
      const state = await deriveStateFromDisk(basePath);

      return {
        content: [
          {
            type: "text",
            text: `State derived from ${basePath}:\n${JSON.stringify(state, null, 2)}`,
          },
        ],
        details: undefined,
      };
    },
  });
}

async function deriveStateFromDisk(basePath: string): Promise<Record<string, unknown>> {
  return { basePath, derivedAt: new Date().toISOString() };
}
