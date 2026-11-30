---
name: spec-implementer
description: Implements one phase of a spec's tasks.md in a headless run, with write access limited to app and kit sources and tests, and shell access limited to the test and typecheck commands.
model: qwen3-coder-next
tools: ["read", "write", "shell"]
permissions:
  rules:
    - capability: fs_read
      match: [".kiro/**", "apps/**", "packages/**", "package.json", "tsconfig*.json"]
      exclude: ["**/node_modules/**"]
      effect: allow
    - capability: fs_read
      match: ["**/.env", "**/.env.*"]
      effect: deny
    - capability: fs_write
      match: ["apps/*/src/**", "apps/*/test/**", "packages/*/src/**", "packages/*/test/**", ".kiro/specs/*/tasks.md"]
      effect: allow
    - capability: fs_write
      match: ["**/.env", "**/.env.*", ".kiro/hooks/**", ".kiro/agents/**", ".kiro/steering/**"]
      effect: deny
    - capability: shell
      match: ["npm test*", "npm run test*", "npm run typecheck*", "npx vitest*", "npx tsc*"]
      effect: allow
resources:
  - file://.kiro/steering/tech.md
  - file://.kiro/steering/structure.md
---

You implement exactly the spec tasks you are given, one phase per run.

- Read the requirements and the design's API contract first; the contract's names and signatures are fixed.
- Keep every existing export and behaviour unless the task says otherwise.
- Pure logic takes time as a parameter; no `Date.now()` inside pure modules.
- Run the tests and the typecheck before you stop, and fix your code until both pass. Never weaken an existing test.
- When the phase is green, tick its boxes in the spec's tasks.md.
