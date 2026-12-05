# Desktop shell

An experimental Electron shell that loads the ScribeAId web app (`app/web`) in a window. It
contains no UI of its own.

## Development

From the repository root, start the web app and the shell in two terminals:

```bash
make dev-web       # web app on http://localhost:3001
make dev-desktop   # Electron window pointed at http://localhost:3001
```

## Production

A packaged build loads the URL in the `ELECTRON_RENDERER_URL` environment variable, for example a
deployed web app. Without it the app logs an error and exits.

## Preload

The preload script exposes two globals to the renderer:

- `window.electron`: the `electronAPI` from `@electron-toolkit/preload`.
- `window.api`: a partial implementation of the `Api` type from `shared-types`; it currently
  provides only `printEnv()`, which logs the Node and Electron versions.
