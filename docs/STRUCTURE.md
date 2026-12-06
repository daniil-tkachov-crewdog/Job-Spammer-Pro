# Project structure

## Rules
- `src/ui/` = **design only** (screens, components, styles). No business logic.
- `src/core/` = **functionality** (runs in Electron main process, Node access).
- `src/shared/` = types/constants used by both sides. No runtime side effects.
- `src/app/` = Electron wiring. Only `ipc.ts` connects UI requests to core.
- UI talks to core **only** via `window.api` (defined in `src/app/preload.ts`, typed in `src/shared/types.ts`).
- Each feature has its own folder in `ui/features/` and/or `core/`.
- Every file starts with a short header comment describing it.

## Map
```
src/app/              Electron wiring
  main.ts             App entry: window + IPC registration
  window.ts           Main window config (size, preload, <webview> enabled)
  preload.ts          Exposes window.api to the UI
  ipc.ts              IPC channel → core handler bindings, core events → UI

src/shared/           Shared contracts
  types.ts            Data types + Api interface
  ipc-channels.ts     IPC channel names
  options.ts          Dropdown option lists

src/core/             Functionality (mostly stubs for now)
  workflow/           Start/pause/stop state machine (orchestrator)
  logs/               Log store + mock logs
  browser/            Future browser automation
  cv/                 CV profile storage, candidate data, PDF rendering, generated CV library
  jobs/               Saved job adverts found by the Job Search stage
  reports/            Workflow run reports (built per run, saved to <storage>/reports)
  ai/                 Future AI API client
  email/              Email connector: IMAP mailbox (Gmail, Outlook, ...) link + inbox sync
  gmail/              Future Gmail verification-code reader
  storage/            JSON file storage in user-data folder

src/ui/               Design only
  App.tsx             Layout: screens + bottom nav
  components/         Reusable dumb components (Button, TextField, MultiSelect, ...)
  hooks/useApi.ts     React hooks over window.api
  styles/index.css    Tailwind + theme colors
  features/
    loading/          Startup loading screen
    dashboard/        Search form + workflow controls + last run report
    logs/             Live log list
    browser/          Embedded browser + address bar + action banner
    cv/               CV profile form
    account/          Coming soon
    settings/         Settings menu + Workflow, AI connectors and Email Connector screens
```

## Adding a new feature
1. Types → `src/shared/types.ts` (and extend `Api`).
2. Channel names → `src/shared/ipc-channels.ts`.
3. Logic → `src/core/<feature>/`.
4. Wire it → `src/app/ipc.ts` + `src/app/preload.ts`.
5. UI → `src/ui/features/<feature>/`.
