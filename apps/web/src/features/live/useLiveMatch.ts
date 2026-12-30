import { useEffect, useState } from 'react';
import type { SavedMatch } from '../../db/matches';
import { ApiError } from '../../online/api';
import { getPublic, liveAddress } from './publicApi';

const POLL = 15_000;
const RETRY = 5_000;

/**
 * Follows one match. New balls arrive over a WebSocket; while that is down,
 * the match is fetched every few seconds instead.
 */
export function useLiveMatch(id: string) {
  const [match, setMatch] = useState<SavedMatch | null>(null);
  const [gone, setGone] = useState(false);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    let stopped = false;
    let socket: WebSocket | undefined;
    let retry: number | undefined;
    let up = false;

    // An older copy can arrive late, so only ever move forward.
    const show = (next: SavedMatch) =>
      setMatch((old) => (old && old.updatedAt > next.updatedAt ? old : next));
    const fetchNow = () =>
      getPublic(id).then(
        (next) => {
          if (stopped) return;
          setGone(false);
          show(next);
        },
        (error: unknown) => {
          if (!stopped && error instanceof ApiError && error.status === 404) setGone(true);
        },
      );

    const connect = () => {
      socket = new WebSocket(liveAddress(id, window.location));
      socket.onopen = () => {
        up = true;
        setConnected(true);
        void fetchNow(); // whatever was bowled while not connected
      };
      socket.onmessage = (event: MessageEvent<string>) => {
        const data = JSON.parse(event.data) as SavedMatch & { gone?: boolean };
        setGone(!!data.gone);
        if (!data.gone) show(data);
      };
      socket.onclose = () => {
        up = false;
        setConnected(false);
        if (!stopped) retry = window.setTimeout(connect, RETRY);
      };
    };

    void fetchNow();
    connect();
    const poll = window.setInterval(() => {
      if (!up) void fetchNow();
    }, POLL);
    return () => {
      stopped = true;
      window.clearTimeout(retry);
      window.clearInterval(poll);
      socket?.close();
    };
  }, [id]);

  return { match, gone, connected };
}
