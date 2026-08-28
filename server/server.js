import express from 'express';
import fetch from 'node-fetch';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import { config, publicConfig } from './config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json({ limit: '2mb' }));

// Static deployment settings (Jira URL, SSO client details, defaults) live in
// config/app.config.json or env vars — see server/config.js — instead of
// being hardcoded here or re-entered in the UI on every connect.
app.get('/api/config', (req, res) => {
  res.json(publicConfig());
});

// ---------------------------------------------------------------------------
// In-memory session store: sessionId -> { baseUrl, authMode, headers }
// This is a single-process, single-service demo store. For real production
// use, swap this for a proper session/token store (Redis, encrypted cookie).
// ---------------------------------------------------------------------------
const sessions = new Map();

function newSessionId() {
  return crypto.randomBytes(16).toString('hex');
}

function buildAuthHeader({ authMode, email, token }) {
  if (authMode === 'pat-cloud') {
    // Jira Cloud: Basic auth with account email + API token
    const b64 = Buffer.from(`${email}:${token}`).toString('base64');
    return `Basic ${b64}`;
  }
  if (authMode === 'pat-server') {
    // Jira Server / Data Center: Personal Access Token as Bearer
    return `Bearer ${token}`;
  }
  return null; // oauth (sso) sessions store their own bearer token
}

// --- Connect with a Personal Access Token -----------------------------------
app.post('/api/connect/pat', async (req, res) => {
  const { authMode, email, token, projectKey } = req.body || {};
  // Jira URL is a deployment-level static setting: use the configured one if
  // present, otherwise allow the request to specify it (e.g. multi-tenant setups).
  const baseUrl = config.jira.baseUrl || req.body?.baseUrl;
  const resolvedProjectKey = projectKey || config.jira.defaultProjectKey;
  if (!baseUrl || !token || !resolvedProjectKey) {
    return res.status(400).json({ error: 'baseUrl, token and projectKey are required' });
  }
  try {
    const authHeader = buildAuthHeader({ authMode, email, token });
    const who = await fetch(`${baseUrl.replace(/\/$/, '')}/rest/api/2/myself`, {
      headers: { Authorization: authHeader, Accept: 'application/json' }
    });
    if (!who.ok) {
      const body = await who.text();
      return res.status(who.status).json({ error: `Jira rejected credentials (${who.status})`, detail: body.slice(0, 300) });
    }
    const me = await who.json();
    const sessionId = newSessionId();
    sessions.set(sessionId, { baseUrl: baseUrl.replace(/\/$/, ''), authHeader, projectKey: resolvedProjectKey });
    res.json({ sessionId, projectKey: resolvedProjectKey, baseUrl: baseUrl.replace(/\/$/, ''), user: { name: me.displayName, avatar: me.avatarUrls?.['32x32'] } });
  } catch (err) {
    res.status(502).json({ error: 'Could not reach Jira instance', detail: String(err.message || err) });
  }
});

// --- SSO (OAuth 2.0 3LO) -----------------------------------------------------
// Client id/secret/redirect URI are static per-deployment settings, sourced
// from config/app.config.json or env vars (server/config.js) rather than
// typed into the UI — the UI only needs to send the project key. Standard
// Jira/SAML SSO that happens purely in the browser (Server/Data Center)
// can't be proxied by a backend like this — PAT is the supported path there.
const OAUTH_STATE = new Map(); // state -> { projectKey }

app.post('/api/connect/sso/start', (req, res) => {
  if (!config.sso.enabled || !config.sso.clientId || !config.sso.clientSecret) {
    return res.status(400).json({ error: 'SSO is not configured for this deployment. Set sso.* in config/app.config.json.' });
  }
  const projectKey = req.body?.projectKey || config.jira.defaultProjectKey;
  if (!projectKey) return res.status(400).json({ error: 'projectKey is required' });

  const state = newSessionId();
  OAUTH_STATE.set(state, { projectKey });
  const scope = encodeURIComponent('read:jira-work read:jira-user offline_access');
  const authorizeUrl =
    `https://auth.atlassian.com/authorize?audience=api.atlassian.com&client_id=${encodeURIComponent(config.sso.clientId)}` +
    `&scope=${scope}&redirect_uri=${encodeURIComponent(config.sso.redirectUri)}&state=${state}&response_type=code&prompt=consent`;
  res.json({ authorizeUrl, state });
});

app.get('/api/connect/sso/callback', async (req, res) => {
  const { code, state } = req.query;
  const pending = OAUTH_STATE.get(state);
  if (!pending) return res.status(400).send('Unknown or expired OAuth state. Please restart the connection.');
  try {
    const tokenRes = await fetch('https://auth.atlassian.com/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        grant_type: 'authorization_code',
        client_id: config.sso.clientId,
        client_secret: config.sso.clientSecret,
        code,
        redirect_uri: config.sso.redirectUri
      })
    });
    const tokenJson = await tokenRes.json();
    if (!tokenRes.ok) throw new Error(tokenJson.error_description || 'token exchange failed');

    const resourcesRes = await fetch('https://api.atlassian.com/oauth/token/accessible-resources', {
      headers: { Authorization: `Bearer ${tokenJson.access_token}`, Accept: 'application/json' }
    });
    const resources = await resourcesRes.json();
    const site = resources[0];
    if (!site) throw new Error('No accessible Jira site found for this account');

    const sessionId = newSessionId();
    sessions.set(sessionId, {
      baseUrl: `https://api.atlassian.com/ex/jira/${site.id}`,
      authHeader: `Bearer ${tokenJson.access_token}`,
      projectKey: pending.projectKey
    });
    OAUTH_STATE.delete(state);
    // Hand the sessionId (and resolved project key) back to the SPA via a short redirect
    res.redirect(`/?sso_session=${sessionId}&project=${encodeURIComponent(pending.projectKey)}&site=${encodeURIComponent(site.name)}`);
  } catch (err) {
    res.status(502).send(`SSO connection failed: ${String(err.message || err)}`);
  }
});

// --- Authenticated helper -----------------------------------------------------
function requireSession(req, res) {
  const sessionId = req.headers['x-session-id'];
  const session = sessions.get(sessionId);
  if (!session) {
    res.status(401).json({ error: 'No active Jira session. Please reconnect.' });
    return null;
  }
  return session;
}

// --- Generic search proxy (used for parallel paginated fetches) -------------
app.post('/api/jira/search', async (req, res) => {
  const session = requireSession(req, res);
  if (!session) return;
  const { jql, startAt = 0, maxResults = 100, fields } = req.body || {};
  try {
    const r = await fetch(`${session.baseUrl}/rest/api/2/search`, {
      method: 'POST',
      headers: {
        Authorization: session.authHeader,
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({ jql, startAt, maxResults, fields: fields || ['summary', 'status', 'priority', 'issuetype', 'labels', 'assignee', 'created', 'updated', 'resolutiondate'] })
    });
    const json = await r.json();
    if (!r.ok) return res.status(r.status).json(json);
    res.json(json);
  } catch (err) {
    res.status(502).json({ error: String(err.message || err) });
  }
});

app.get('/api/jira/project', async (req, res) => {
  const session = requireSession(req, res);
  if (!session) return;
  try {
    const r = await fetch(`${session.baseUrl}/rest/api/2/project/${session.projectKey}`, {
      headers: { Authorization: session.authHeader, Accept: 'application/json' }
    });
    const json = await r.json();
    if (!r.ok) return res.status(r.status).json(json);
    res.json(json);
  } catch (err) {
    res.status(502).json({ error: String(err.message || err) });
  }
});

app.post('/api/disconnect', (req, res) => {
  const sessionId = req.headers['x-session-id'];
  sessions.delete(sessionId);
  res.json({ ok: true });
});

// --- Serve the built SPA in production ---------------------------------------
const distPath = path.join(__dirname, '..', 'dist');
app.use(express.static(distPath));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api')) return next();
  res.sendFile(path.join(distPath, 'index.html'));
});

const PORT = process.env.PORT || 8787;
app.listen(PORT, () => {
  console.log(`Pulse (Jira dashboard) running on http://localhost:${PORT}`);
});
