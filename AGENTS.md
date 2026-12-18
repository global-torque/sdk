# Repository guide

## Ownership

This package owns typed API clients, request and response contracts, transport errors, authentication integration, and injected wallet-protocol integrations. It does not own Vue state, navigation, screen composition, product workflows, or final business authorization.

## Applicable skills

Before planning, implementation, testing, or review of relevant work, load and apply `open-source-quality-steward` in your own session for reusable package or public API work.

## Source map and contracts

`src/api-report.ts` is the API entry point; `src/` contains clients and public types. Use the declared package exports and preserve transport behavior for consumers. Product-facing reusable application behavior belongs to `torque-packages`, while final composition belongs to `webdevelop-platform`.

## Verification

The assigned check role is `ts_vue_check`. Use `pnpm@10.34.5` from the package metadata. Existing checks include `pnpm run format:check`, `pnpm run lint`, `pnpm run typecheck`, `pnpm run test:run`, `pnpm run docs:check`, `pnpm run api:check`, `pnpm run package:lint`, and `pnpm run pack:smoke`. Build and pack checks create output; inspect generated diffs. Do not run formatting writes or install dependencies.
