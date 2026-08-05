# reportscribe-app

This folder contains the frontend resources for this project:

- `web`: The reportscribe web application, runs in a web browser or inside electron
- `electron`: A shell to host the web app with direct access to node apis for special functionality
- `shared-types`: A package containing types that are used by both apps
- `shared-services`: A package containing service classes that act as a bridge with platform specific code
- `shared-browser`: A package that completes the service classes with browser specific dependencies
- `shared-node`: Doesn't exist yet, but will be the counterpart of `shared-browser` for electron/nodejs specific dependencies

## Architecture

The application is composed of three parts: the web app, the electron shell, and the backend service.
The web version and the electron version need to coexist so that the app can be tryed in a browser first and then installed as a desktop app.
The frontend code will be the same, but the underlying functionality is routed differently depending on the platform.
The browser version will use browser APIs like the MediaRecorder API to capture audio, or localStorage to save data.
The electron version will be able to use the same APIs, or override some of them using system APIs exposed through Node.JS.

```mermaid
graph TD

  subgraph ELECTRON
    WebApp[Web App]
    NodeJS[Node.JS]
    WebApp -->|OS Access| NodeJS
  end

  Backend[Backend]

  WebApp -->|Transcription| Backend
```

## Requirements

- [pnpm@10](https://pnpm.io/installation) - used for workspace management
- [NodeJS@24](https://nodejs.org/en/download/) - pnpm should install the correct version automatically
- [Docker](https://www.docker.com/get-started) - used to build the app for production
- [uv](https://docs.astral.sh/uv/guides/integration/docker/#installing-uv) - used to run the backend locally

## Getting started

### Start the backend

Follow the instructions in the [backend README](../backend/README.md) to start the backend using uv.

### Build workspace packages

From the `app` folder, install the dependencies and build the shared packages:

```bash
pnpm install && pnpm --filter="shared-*" build
```

### Run the web app (in the browser)

Go into the `web` folder and start the dev server

```bash
cd web && pnpm run dev
```

This will start a web dev server at [http://localhost:3001](http://localhost:3001).

### Run the web app (in electron)

With the web dev server running, open a new terminal, go into the `desktop` folder and start electron:

```bash
cd desktop && pnpm run dev
```

Despite the electron renderer server running on [http://localhost:5173](http://localhost:5173), the desktop app will load its content from [http://localhost:3001](http://localhost:3001), where the web dev server is running.

### Making changes to shared packages

When making changes to the shared packages, you need to rebuild them for the changes to take effect.

```bash
pnpm --filter="shared-*" build
```

If the dev server is running, you should see the changes reflected automatically after rebuilding.

## Building for production

To build the app for production, you can use Docker to create a production-ready image.

```bash
make build-web
```

To use specific backend urls, you can set the following env vars:

```bash
export API_URL="https://api.yourdomain.com"
export WS_URL="wss://api.yourdomain.com"
make build-web
```

In one way or the other, after building run this command to start the container:

```bash
make run-web
```

You can then access the web app at [http://localhost:3002](http://localhost:3002).
