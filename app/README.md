# ScribeAId frontend

pnpm workspace with the web app, the desktop shell and the packages they share.

| Package           | Path               | Role                                                                       |
| ----------------- | ------------------ | -------------------------------------------------------------------------- |
| `web`             | `web/`             | React web app (Vite)                                                       |
| `desktop`         | `desktop/`         | Electron shell that loads the web app, see [its README](desktop/README.md) |
| `shared-types`    | `shared/types/`    | Types shared by every package                                              |
| `shared-services` | `shared/services/` | Platform-independent services                                              |
| `shared-browser`  | `shared/browser/`  | Browser implementations (audio, storage, API clients)                      |
| `shared-utils`    | `shared/utils/`    | Small helpers used by the other packages                                   |
| `shared-config`   | `shared/config/`   | Shared TypeScript and build configuration                                  |

The web app consumes the shared packages from their `dist/` builds, so rebuild them after changing their code:

```bash
pnpm install --frozen-lockfile
pnpm build:shared
```

Run, test and build from the repository root: `make dev-web`, `make dev-desktop`, `make test-web`, `make build-web` (see `make help`).
