import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const configPath = path.join(__dirname, '..', 'config', 'app.config.json');

let fileConfig = {};
try {
  fileConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
} catch (err) {
  console.warn(`[config] Could not read ${configPath}, falling back to defaults/env only:`, err.message);
}

function pick(envName, fileValue, fallback = '') {
  return process.env[envName] ?? fileValue ?? fallback;
}

function pickBool(envName, fileValue, fallback = false) {
  if (process.env[envName] !== undefined) return process.env[envName] === 'true';
  return fileValue ?? fallback;
}

// Env vars always win over the JSON file, so the same build can be deployed
// to different environments (dev/stage/prod) without editing config files —
// e.g. JIRA_BASE_URL, DEFAULT_PROJECT_KEY, SSO_ENABLED, SSO_CLIENT_ID,
// SSO_CLIENT_SECRET, SSO_REDIRECT_URI, REFRESH_INTERVAL_SECONDS.
export const config = {
  jira: {
    baseUrl: pick('JIRA_BASE_URL', fileConfig.jira?.baseUrl),
    defaultAuthMode: pick('JIRA_DEFAULT_AUTH_MODE', fileConfig.jira?.defaultAuthMode, 'pat-cloud'),
    defaultProjectKey: pick('DEFAULT_PROJECT_KEY', fileConfig.jira?.defaultProjectKey)
  },
  sso: {
    enabled: pickBool('SSO_ENABLED', fileConfig.sso?.enabled, false),
    clientId: pick('SSO_CLIENT_ID', fileConfig.sso?.clientId),
    clientSecret: pick('SSO_CLIENT_SECRET', fileConfig.sso?.clientSecret),
    redirectUri: pick('SSO_REDIRECT_URI', fileConfig.sso?.redirectUri, 'http://localhost:8787/api/connect/sso/callback')
  },
  refresh: {
    defaultIntervalSeconds: Number(pick('REFRESH_INTERVAL_SECONDS', fileConfig.refresh?.defaultIntervalSeconds, 30))
  }
};

// What's safe to hand to the browser: no secrets (clientSecret never leaves this file).
export function publicConfig() {
  return {
    jiraBaseUrl: config.jira.baseUrl,
    defaultAuthMode: config.jira.defaultAuthMode,
    defaultProjectKey: config.jira.defaultProjectKey,
    ssoEnabled: config.sso.enabled && Boolean(config.sso.clientId && config.sso.clientSecret),
    refreshIntervalDefault: config.refresh.defaultIntervalSeconds
  };
}
