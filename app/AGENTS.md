# Project Instructions

## Overview

This is a frontend monorepo for ScribeAid, a web app built with Vite and Electron.
The app needs to work as a normal web app, or a desktop app using Electron.
The app relies on special apis exposed on the window object, but consumed via a `getApi` utility.
The electron app simply loads the web app using a URL for dev and production.

## Architecture

The monorepo contains a shared folder with the following packages:

- `shared-utils`: A package with shared utility functions.
- `shared-types`: A package with shared TypeScript types.
- `shared-services` A package that defined platform agnostic services
- `shared-browser`: A package that implements interfaces for running in a browser

Soon we will also have a `shared-node` package similar to `shared-browser` but for node

## What to do

The browser services are implemented and tested within web/tests/api/\*_/_.spec.ts
Do not worry about the tests, I want you to help with the UI only.

The UI must be build following these requirements:

- Use the components in the `web/components/ui` folder as much as possible.
- Define queries within `web/lib/queries` using React Query `queryOptions` pattern.
- Create UI based on the prompt from the user.

## What NOT to do

- DO NOT touch other packages, please let the user know if you need to.
- DO NOT implement any services, just call the methods exposed in the `getApi()` util.
- DO NOT write tests, I will take care of that.
- DO NOT put any electron specific code in the web app, it must be platform agnostic.
- DO NOT install random dependencies, please let the user know if you need to.
- DO NOT modify build or other config files, please let the user know if you need to.
- DO NOT write a ton of code, it makes debugging difficult. Keep it simple and small.
- I REPEAT, DO NOT write a ton of code!!
