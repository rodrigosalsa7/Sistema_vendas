import { useEffect, useState } from 'react';
import { RefreshCw, Sparkles, X } from 'lucide-react';
import { changelog } from './changelog';

export const APP_VERSION = __APP_VERSION__;
export const BUILD_TIME = __BUILD_TIME__;
export const BUILD_COMMIT = __BUILD_COMMIT__;

const OPEN_EVENT = 'vf-open-whats-new';
const SEEN_KEY = 'vf-seen-version';

/** Opens the "Novidades" window from anywhere in the app. */
export function openWhatsNew() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

const formatDate = (value: string) => new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(`${value}T12:00:00`));

function readSeen() {
  try { return localStorage.getItem(SEEN_KEY); } catch { return null; }
}
function writeSeen(version: string) {
  try { localStorage.setItem(SEEN_KEY, version); } catch { /* storage unavailable */ }
}

/**
 * - Shows "Novidades" automatically the first time a new version opens on this device.
 * - Checks /version.json periodically and offers to reload when a newer build is published.
 */
export function VersionManager() {
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);
  const [availableVersion, setAvailableVersion] = useState<string | null>(null);

  useEffect(() => {
    const seen = readSeen();
    if (seen && seen !== APP_VERSION) setWhatsNewOpen(true);
    if (!seen) writeSeen(APP_VERSION);
    const open = () => setWhatsNewOpen(true);
    window.addEventListener(OPEN_EVENT, open);
    return () => window.removeEventListener(OPEN_EVENT, open);
  }, []);

  useEffect(() => {
    if (import.meta.env.DEV) return;
    const check = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const response = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
        if (!response.ok) return;
        const { version } = await response.json() as { version?: string };
        if (version && version !== APP_VERSION) setAvailableVersion(version);
      } catch {
        // Offline: try again later.
      }
    };
    void check();
    const timer = window.setInterval(() => void check(), 5 * 60_000);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);

  const closeWhatsNew = () => {
    writeSeen(APP_VERSION);
    setWhatsNewOpen(false);
  };

  const updateNow = async () => {
    try {
      const registration = await navigator.serviceWorker?.getRegistration();
      await registration?.update();
    } catch {
      // Reload anyway.
    }
    window.location.reload();
  };

  return <>
    {availableVersion && <div className="update-banner" role="status">
      <RefreshCw size={16} />
      <span>Nova versão <strong>{availableVersion}</strong> disponível.</span>
      <button className="button-primary" type="button" onClick={() => void updateNow()}>Atualizar agora</button>
      <button className="update-banner-close" type="button" aria-label="Depois" onClick={() => setAvailableVersion(null)}><X size={15} /></button>
    </div>}
    {whatsNewOpen && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeWhatsNew(); }}>
      <section className="modal-window whats-new" role="dialog" aria-modal="true" aria-label="Novidades">
        <div className="modal-heading"><div><span className="section-kicker">VERSÃO {APP_VERSION}</span><h2><Sparkles size={18} /> Novidades</h2></div><button className="icon-button" type="button" onClick={closeWhatsNew} aria-label="Fechar"><X size={19} /></button></div>
        <div className="whats-new-list">{changelog.map((entry, index) => <article key={entry.version} className={index === 0 ? 'current' : ''}>
          <header><strong>Versão {entry.version}</strong>{index === 0 && <span className="whats-new-badge">atual</span>}<small>{formatDate(entry.date)}</small></header>
          <h3>{entry.title}</h3>
          <ul>{entry.changes.map((change) => <li key={change}>{change}</li>)}</ul>
        </article>)}</div>
        <p className="whats-new-build">Build {BUILD_COMMIT} · {new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(BUILD_TIME))}</p>
      </section>
    </div>}
  </>;
}
