# Agent instructions

The frontend workspace for ScribeAId. Follow [CONTRIBUTING.md](../CONTRIBUTING.md): small,
coherent PRs, tests where behaviour changes, no real patient data.

## Layout

- `web`: the React + Vite web app. It reaches platform services only through the `getApi()`
  utility, so it stays free of Electron-specific code.
- `desktop`: an Electron shell that loads the web app (see `desktop/README.md`).
- `shared/*`: `shared-types`, `shared-utils`, `shared-services` (platform-agnostic services) and
  `shared-browser` (their browser implementation).

## Conventions

- Reuse the components in `web/components/ui`.
- Define queries in `web/lib/queries` with the React Query `queryOptions` pattern.
- Ask before adding dependencies.

## Commands

Run from `app/`:

```bash
pnpm install --frozen-lockfile
pnpm build:shared        # build the shared packages the web app depends on
pnpm -r lint
pnpm -r typecheck
pnpm format:check
cd web && pnpm exec playwright test   # Playwright suite in web/tests
```
