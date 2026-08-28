import React, { useEffect, useState } from 'react';
import ConnectSetup from './components/ConnectSetup.jsx';
import Dashboard from './components/Dashboard.jsx';

export default function App() {
  const [session, setSession] = useState(null);

  // Pick up sessionId handed back after an SSO redirect (see server.js callback).
  // The server already resolved the project key/base URL for this session —
  // the dashboard fetches those via the session, so nothing static needs to
  // be reconstructed on the client here.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ssoSession = params.get('sso_session');
    if (ssoSession) {
      setSession({ sessionId: ssoSession, projectKey: params.get('project') || '', baseUrl: '' });
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  function handleConnected(s) {
    setSession(s);
  }

  if (!session) return <ConnectSetup onConnected={handleConnected} />;
  return <Dashboard session={session} onDisconnect={() => setSession(null)} />;
}
