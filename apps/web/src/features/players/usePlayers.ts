import { useEffect, useState } from 'react';
import { listMatches, type SavedMatch } from '../../db/matches';
import { knownPlayers } from '../setup/storage';
import { namesIn, ownMatches, peopleFrom } from './directory';
import { loadLinks } from './links';

/** This scorer's matches and players, read again after any change. */
export function usePlayers() {
  const [matches, setMatches] = useState<SavedMatch[]>([]);
  const [links, setLinks] = useState(loadLinks);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const reload = () => {
      setLinks(loadLinks());
      setVersion((v) => v + 1);
    };
    const events = ['players-changed', 'matches-downloaded'];
    events.forEach((e) => window.addEventListener(e, reload));
    return () => events.forEach((e) => window.removeEventListener(e, reload));
  }, []);

  useEffect(() => {
    listMatches().then(
      (all) => setMatches(ownMatches(all)),
      () => setMatches([]),
    );
  }, [version]);

  const people = peopleFrom([...knownPlayers(), ...matches.flatMap(namesIn)], links);
  return { matches, links, people };
}
