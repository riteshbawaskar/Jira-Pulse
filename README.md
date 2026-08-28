# Pulse — Jira Status Dashboard

A standalone, single-service dashboard for real-time Jira project status: summary
metrics, charts, and a filterable/groupable defect table.

**One service, two jobs.** In production there is exactly one Node process
(`server/server.js`): it serves the built React UI *and* proxies requests to
your Jira instance. Everything runs behind one port, which also solves the
browser CORS problem you'd otherwise hit calling Jira's REST API directly
from client-side JS.

## Run it

```bash
npm install
npm run serve      # builds the React app, then starts the single server on :8787
```

Open http://localhost:8787, enter your Jira URL / project key, and connect.

For iterative UI development with hot reload, run the UI and proxy as two
processes (Vite forwards `/api/*` to the server for you — see `vite.config.js`):

```bash
npm run start   # terminal 1: proxy/API on :8787
npm run dev      # terminal 2: Vite dev server on :5173
```

## Deployment config — set once, not re-typed per user

Static, deployment-level settings live in `config/app.config.json` (or the
matching env vars, which always win over the file — handy for dev/stage/prod
without editing config files):

```jsonc
{
  "jira": {
    "baseUrl": "https://yourteam.atlassian.net",  // JIRA_BASE_URL
    "defaultAuthMode": "pat-cloud",                 // JIRA_DEFAULT_AUTH_MODE
    "defaultProjectKey": "ENG"                      // DEFAULT_PROJECT_KEY
  },
  "sso": {
    "enabled": true,                                 // SSO_ENABLED
    "clientId": "…",                                 // SSO_CLIENT_ID
    "clientSecret": "…",                              // SSO_CLIENT_SECRET
    "redirectUri": "https://pulse.yourco.com/api/connect/sso/callback" // SSO_REDIRECT_URI
  },
  "refresh": {
    "defaultIntervalSeconds": 30                      // REFRESH_INTERVAL_SECONDS
  }
}
```

Leave `jira.baseUrl` / `jira.defaultProjectKey` blank to let each person type
their own on the connect screen (useful if one deployment serves several
projects/instances); fill them in to lock the connect screen to a single
project — the fields render as read-only "set by config" instead of inputs.

The server exposes only a safe subset of this at `GET /api/config`
(`jiraBaseUrl`, `defaultAuthMode`, `defaultProjectKey`, `ssoEnabled`,
`refreshIntervalDefault`) — **`clientSecret` never leaves the server.**

## Connecting to a project

Three modes, matched to how Jira deployments actually authenticate:

- **Jira Cloud · API token** — enter your Atlassian account email + an API
  token (create one at `id.atlassian.com/manage-profile/security/api-tokens`).
  The server sends this as Basic auth, which is what Jira Cloud expects.
- **Server / Data Center · Personal Access Token** — enter a PAT created
  under your Jira profile settings. Sent as a Bearer token.
- **SSO (OAuth 2.0, 3LO)** — for Jira Cloud orgs where humans log in via
  SSO. Register an OAuth 2.0 app once at
  `developer.atlassian.com/console/myapps`, with redirect URI matching
  `sso.redirectUri` above and scopes `read:jira-work read:jira-user
  offline_access`, then put the client ID/secret in `config/app.config.json`
  (or env vars). The SSO tab is disabled on the connect screen until this is
  configured. Pulse redirects to your org's real Atlassian/SSO login and
  exchanges the returned code for a token server-side, so the client secret
  and access token never touch the browser.

  > Jira **Server/Data Center** SSO (SAML via a corporate IdP) happens
  > entirely in the browser against your own Jira host and can't be
  > proxied by a generic backend like this one — use the PAT mode for
  > Server/DC even in an SSO-enforced org.

No credentials are ever persisted to disk: they live only in an in-memory
session map on the server for the life of the process, keyed by a random
session id the browser holds. Restarting the server clears every session.

## How the "fetch in parallel, render in seconds" part works

`src/api/jiraClient.js`:

1. Fires the "all issues" and "all defects" JQL searches **concurrently**
   (`Promise.all`), not one after another.
2. For each of those, it fetches page 1 first to learn the total result
   count, then requests every remaining page **in parallel** rather than
   walking `startAt` sequentially — this is what keeps a project with
   several hundred issues loading in a couple of seconds instead of tens
   of seconds.
3. The dashboard aggregates everything client-side (status counts, priority
   breakdown, 14-day defect trend, top labels) — no extra round trips needed
   to render the charts.

Real-time is implemented as configurable polling (15s / 30s / 60s / off) with
a visible countdown and a "refresh now" button — Jira's REST API doesn't
expose a push/websocket channel for issue changes, so polling is the
pragmatic version of "real-time" here. If your org has Jira webhooks
available, the same `/api/jira/*` proxy pattern could be extended with a
webhook receiver that pushes updates to the browser over SSE/WebSocket
instead of polling.

## Project layout

```
config/app.config.json   static deployment settings (Jira URL, SSO, defaults)
server/config.js         loads config, applies env var overrides
server/server.js         single Express service: static UI + Jira proxy/auth
src/api/jiraClient.js    client-side fetch orchestration (parallel paging)
src/components/
  ConnectSetup.jsx        connection screen (URL, PAT, SSO)
  Dashboard.jsx            layout, polling loop, live status line
  SummaryCards.jsx         top metric tiles
  FilterBar.jsx            search + label/status/priority filters + group-by
  DefectTable.jsx          grouped, filtered defect list
  charts/Charts.jsx        status donut, priority bars, defect trend, labels
```

## Customizing

- Change which issues count as "defects": edit the JQL in
  `fetchProjectSnapshot` (`src/api/jiraClient.js`) — currently
  `issuetype = Bug`.
- Add more grouping dimensions: extend the `groupBy` options in
  `FilterBar.jsx` and the corresponding case in `DefectTable.jsx`.
- Add fields to the table/charts: request them via the `fields` array in
  `server/server.js`'s `/api/jira/search` handler, then map them in
  `normalizeIssue` (`src/api/jiraClient.js`).
