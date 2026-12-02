---
name: type-check
description: "Use whenever writing, editing or reviewing TypeScript in this UI project, before calling any work done, and whenever the editor shows a TypeScript error (such as \"JSX element implicitly has type 'any' because no interface 'JSX.IntrinsicElements' exists\" or \"Parameter 'drafts' implicitly has an 'any' type\"). Ensures no type errors: bun run typecheck passes, the editor's Problems panel shows no TypeScript error for any file touched, and an error only the editor shows is traced to its cause (a missing node_modules, the editor's own TypeScript) instead of being patched over in the code."
user-invocable: true
---

No work in this project is done while a TypeScript error shows anywhere: in `bun run typecheck` or in the editor. Both are checked, because they can disagree, and the maintainer sees the editor.

## 1. Check both, every time

1. **`bun run typecheck`** (`tsc --noEmit`, `strict: true`): no output after the command line.
2. **The editor's diagnostics**, when the VS Code tool `getDiagnostics` is available: call it with `minSeverity: "Error"` and no `uri` (every file with an error), then with the `uri` of each file you touched. Zero TypeScript errors. A file that isn't open may not have been checked; an empty answer for it proves nothing on its own, so step 1 still has to pass.

Never say a file has no type errors without both answers in this conversation.

## 2. When only the editor shows errors

If `tsc` passes and the editor doesn't, the code is not what's wrong: the editor's TypeScript is checking without the project's environment. Never change the code to quiet it (no `any`, no casts, no `@ts-ignore`). Find which of these it is:

| What the editor shows | Cause | Fix |
| --- | --- | --- |
| `JSX element implicitly has type 'any' because no interface 'JSX.IntrinsicElements' exists`; `Parameter '…' implicitly has an 'any' type` on callbacks passed to components; `Cannot find module 'react'`; in `tsconfig.json`, `Cannot find type definition file for 'bun'` (or `'node'`) | `node_modules` is missing or incomplete, so React's JSX types and the components' prop types can't be found | `ls node_modules/@types node_modules/typescript/package.json`; if missing, `bun install --frozen-lockfile` (the lockfile's exact versions; never npm), then the editor's TypeScript server must restart (below) |
| The same errors with `node_modules` in place | The editor's TypeScript server started before the install and kept its old picture | The maintainer runs **TypeScript: Restart TS Server** from the command palette; Claude can't. Say so |
| Errors about syntax or options the project uses, or a TypeScript version other than `package.json`'s | The editor is using its own bundled TypeScript, not the project's | The maintainer picks **TypeScript: Select TypeScript Version › Use Workspace Version** (`node_modules/typescript`) |

After the fix, call `getDiagnostics` again. If the errors stay only because the server hasn't restarted, say that plainly; don't report them as fixed.

## 3. Rules for the code itself

- **No `any`**, written or implicit. A callback's parameters take their types from the typed prop or function it's passed to; when TypeScript can't infer one, name the real type (a generated GraphQL type, a type exported beside the component), never `any` or `unknown` to get past it.
- **No `@ts-ignore`, `@ts-expect-error` or `@ts-nocheck`**, and no loosening `tsconfig.json` (`strict`, `noImplicitAny`, `skipLibCheck` stay as they are) to make an error go away.
- **`as` only where data comes in from outside** with no type of its own (`JSON.parse`, a GraphQL answer read by hand, `Response.json()`), and only to the type that data is documented to have. Never `as unknown as …` to force two types together.
- **The generated GraphQL types are never edited.** When they don't match the schema or an operation, run `bun run codegen` (against the gl-node schema the work is built on).
- **A type error in a file you didn't touch** is still reported to the maintainer, with the file and line, even if it isn't fixed in the same change.
