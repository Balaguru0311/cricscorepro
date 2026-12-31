// Renames and merges, kept on this phone and copied online with the matches.
import { relink, type Links } from './names';

const KEY = 'cricscore2_links';
const DIRTY = 'cricscore2_links_dirty';

export function loadLinks(): Links {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Links;
  } catch {
    return {};
  }
}

export function storeLinks(links: Links) {
  try {
    localStorage.setItem(KEY, JSON.stringify(links));
  } catch {
    // Without storage the change lasts only until the app is closed.
  }
  window.dispatchEvent(new Event('players-changed'));
}

export function linksDirty(value?: boolean) {
  try {
    if (value === true) localStorage.setItem(DIRTY, '1');
    if (value === false) localStorage.removeItem(DIRTY);
    return localStorage.getItem(DIRTY) !== null;
  } catch {
    return false;
  }
}

/** A change made by the user, to be sent online. */
export function changeLinks(links: Links) {
  linksDirty(true);
  storeLinks(links);
  window.dispatchEvent(new Event('matches-changed'));
}

/** Gives a person a new name, here and online. The time is read here, outside any screen's drawing. */
export const renamePerson = (links: Links, from: string, to: string) => changeLinks(relink(links, from, to, Date.now()));
