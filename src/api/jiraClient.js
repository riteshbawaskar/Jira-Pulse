const PAGE_SIZE = 100;

async function jsonOrThrow(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

// Static deployment settings (Jira URL, SSO availability, defaults) come
// from the server, which reads them from config/app.config.json / env vars —
// nothing static is hardcoded in the UI or re-typed by the user each time.
export async function fetchAppConfig() {
  const res = await fetch('/api/config');
  return jsonOrThrow(res);
}

export async function connectWithPAT({ baseUrl, authMode, email, token, projectKey }) {
  const res = await fetch('/api/connect/pat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ baseUrl, authMode, email, token, projectKey })
  });
  return jsonOrThrow(res);
}

export async function startSSO({ projectKey }) {
  const res = await fetch('/api/connect/sso/start', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ projectKey })
  });
  return jsonOrThrow(res);
}

export async function disconnect(sessionId) {
  await fetch('/api/disconnect', { method: 'POST', headers: { 'x-session-id': sessionId } });
}

async function searchPage(sessionId, jql, startAt) {
  const res = await fetch('/api/jira/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-session-id': sessionId },
    body: JSON.stringify({ jql, startAt, maxResults: PAGE_SIZE })
  });
  return jsonOrThrow(res);
}

/**
 * Fetches ALL issues for a JQL query. First page determines the total,
 * then remaining pages are requested in parallel (Promise.all) rather than
 * sequentially, which is what keeps a multi-hundred-issue project loading
 * in a couple of seconds instead of tens of seconds.
 */
async function fetchAllPages(sessionId, jql) {
  const first = await searchPage(sessionId, jql, 0);
  const total = first.total || 0;
  const pagesNeeded = Math.max(0, Math.ceil(total / PAGE_SIZE) - 1);

  const rest = await Promise.all(
    Array.from({ length: pagesNeeded }, (_, i) => searchPage(sessionId, jql, (i + 1) * PAGE_SIZE))
  );

  return [...first.issues, ...rest.flatMap((p) => p.issues)];
}

/**
 * Pulls everything the dashboard needs in one parallel burst:
 * all issues, and all defects (bugs), for the connected project.
 * Both queries themselves fan out into parallel paginated requests.
 */
export async function fetchProjectSnapshot(sessionId, projectKey) {
  const baseJql = `project = ${projectKey} ORDER BY updated DESC`;
  const defectJql = `project = ${projectKey} AND issuetype = Bug ORDER BY updated DESC`;

  const [allIssues, defects] = await Promise.all([
    fetchAllPages(sessionId, baseJql),
    fetchAllPages(sessionId, defectJql)
  ]);

  return { allIssues, defects, fetchedAt: Date.now() };
}

export function normalizeIssue(raw) {
  const f = raw.fields || {};
  return {
    key: raw.key,
    summary: f.summary,
    status: f.status?.name || 'Unknown',
    statusCategory: f.status?.statusCategory?.name || 'Unknown',
    priority: f.priority?.name || 'Unset',
    issueType: f.issuetype?.name || 'Unknown',
    labels: f.labels || [],
    assignee: f.assignee?.displayName || 'Unassigned',
    created: f.created,
    updated: f.updated,
    resolved: f.resolutiondate
  };
}
