# Repository guide

## Ownership

This package owns typed API clients, request and response contracts, transport errors, authentication integration, and injected wallet-protocol integrations. It does not own Vue state, navigation, screen composition, product workflows, or final business authorization.

## Applicable skills

Before planning, implementation, testing, or review of relevant work, load and apply `open-source-quality-steward` in your own session for reusable package or public API work. Load `idempotency-key` for SDK HTTP POST, retry, or idempotency behavior; the SDK client owns the shared transport policy.

## Framework and technical-review evidence

The SDK is framework-free. For TypeScript, runtime, or transport behavior, inspect this package's `package.json` and `pnpm-lock.yaml`, then read focused documentation for the resolved language, runtime, or library version. Do not assume Vue or app-level state ownership. Every technical role, including architecture and technical reviewers, follows the workspace Framework documentation and skill evidence rule in its own session and records actual skill IDs, exact references and pins, and the concrete constraint or reuse decision each informed. Missing required evidence makes a technical review inconclusive under the workspace Technical review evidence rule.

## Source map and contracts

`src/api-report.ts` is the API entry point; `src/` contains clients and public types. Use the declared package exports and preserve transport behavior for consumers. Product-facing reusable application behavior belongs to `torque-packages`, while final composition belongs to `webdevelop-platform`.

## Verification

The assigned check role is `ts_vue_check`. Use `pnpm@10.34.5` from the package metadata. Existing checks include `pnpm run format:check`, `pnpm run lint`, `pnpm run typecheck`, `pnpm run test:run`, `pnpm run docs:check`, `pnpm run api:check`, `pnpm run package:lint`, and `pnpm run pack:smoke`. Build and pack checks create output; inspect generated diffs. Do not run formatting writes or install dependencies.

## Agent responsibilities

Resolve agents and skills by ID through OpenCode discovery. Read references relative to the loaded skill's base directory.

| Step or responsibility                                | Agent source                        |
| ----------------------------------------------------- | ----------------------------------- |
| Primary-owned steps and decisions                     | `primary`: [AGENTS.md](./AGENTS.md) |
| Research report required before complexity assessment | `scout`                             |
| Approved review remediation                           | `fixer`                             |
| Specialist review (optional)                          | `review`                            |
| Independent report synthesis                          | `review-consensus`                  |
| Repository verifications                              | `ts_vue_check`                      |
| Execute required checks                               | `ts_vue_check`                      |
| Review-fix verification only                          | `verify`                            |
| Test-value review                                     | `test-value-review`                 |
