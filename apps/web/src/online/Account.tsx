import { useEffect, useRef, useState } from 'react';
import { secondary } from '../features/setup/ui';
import { api, rememberName, signedInName } from './api';
import { sync, syncState } from './sync';

interface GoogleId {
  initialize(options: { client_id: string; callback: (response: { credential: string }) => void }): void;
  renderButton(element: HTMLElement, options: Record<string, string>): void;
}
declare global {
  interface Window { google?: { accounts: { id: GoogleId } } }
}

/** Google's sign-in script, loaded only when someone needs the button. */
function loadGoogle() {
  return new Promise<GoogleId>((resolve, reject) => {
    if (window.google) return resolve(window.google.accounts.id);
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.onload = () => (window.google ? resolve(window.google.accounts.id) : reject(new Error('no google')));
    script.onerror = () => {
      script.remove();
      reject(new Error('offline'));
    };
    document.head.append(script);
  });
}

const stateText = { off: '', syncing: 'Saving…', done: 'Saved online', waiting: 'Waiting for network' };

export function Account({ currentId }: { currentId: string }) {
  const [name, setName] = useState(signedInName);
  const [status, setStatus] = useState(syncState);
  const [problem, setProblem] = useState('');
  const button = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const update = () => {
      setStatus(syncState());
      setName(signedInName());
    };
    window.addEventListener('sync-state', update);
    return () => window.removeEventListener('sync-state', update);
  }, []);

  useEffect(() => {
    if (name) return;
    let gone = false;
    const show = async () => {
      const { googleClientId } = await api<{ googleClientId: string }>('GET', '/config');
      if (!googleClientId) throw new Error('not set up');
      const google = await loadGoogle();
      if (gone || !button.current) return;
      google.initialize({
        client_id: googleClientId,
        callback: ({ credential }) => {
          void api<{ user: { name: string } }>('POST', '/auth/google', { credential }).then(
            ({ user }) => {
              rememberName(user.name);
              setName(user.name);
              void sync(currentId);
            },
            () => setProblem('Sign-in did not work. Try again.'),
          );
        },
      });
      google.renderButton(button.current, { theme: 'filled_black', size: 'large', shape: 'pill' });
    };
    show().catch(() => setProblem('Online saving is not available right now. Matches stay on this phone.'));
    return () => {
      gone = true;
    };
  }, [name, currentId]);

  const signOut = () => {
    void api('POST', '/auth/signout', {}).then(
      () => {
        rememberName('');
        setName('');
        setProblem('');
      },
      () => setProblem('Connect to the internet to sign out.'),
    );
  };

  return (
    <section className="space-y-2 rounded-xl border border-slate-800 p-3 text-sm">
      {name ? (
        <>
          <p>Signed in as <b>{name}</b> <span className="text-slate-400">· {stateText[status]}</span></p>
          <div key="signed-in" className="flex gap-2">
            <button type="button" className={secondary} onClick={() => void sync(currentId)}>Sync now</button>
            <button type="button" className={secondary} onClick={signOut}>Sign out</button>
          </div>
        </>
      ) : (
        <>
          <p className="text-slate-400">Sign in to save your matches online.</p>
          {/* The key stops React reusing this box, with Google's button in it, after sign-in. */}
          <div key="signed-out" ref={button} />
        </>
      )}
      {problem && <p className="text-xs text-amber-400">{problem}</p>}
    </section>
  );
}
