// Who is who. One person has one name; older spellings point to it. No React or storage here.

/** Capitals, spaces and punctuation do not make a different person: "ravi.k" is "Ravi K". */
export const nameKey = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '') || name.trim();

/** From the key of an old spelling to the name used now. The later change wins between phones. */
export type Links = Record<string, { to: string; at: number }>;

/** The name a person goes by now. */
export function currentName(name: string, links: Links): string {
  const seen = new Set<string>();
  let now = name;
  for (;;) {
    const key = nameKey(now);
    const link = links[key];
    if (!link || seen.has(key)) return now;
    if (nameKey(link.to) === key) return link.to;
    seen.add(key);
    now = link.to;
  }
}

export const personKey = (name: string, links: Links) => nameKey(currentName(name, links));

export function mergeLinks(a: Links, b: Links): Links {
  const all = { ...a };
  for (const [key, link] of Object.entries(b)) {
    if (!all[key] || link.at > all[key].at) all[key] = link;
  }
  return all;
}

/** Renames a person. Renaming to another person's name joins the two. */
export function relink(links: Links, from: string, to: string, at: number): Links {
  const old = personKey(from, links);
  const next = { ...links };
  // Point every earlier spelling straight at the new name.
  for (const key of Object.keys(links)) {
    if (nameKey(currentName(links[key]!.to, links)) === old) next[key] = { to, at };
  }
  next[old] = { to, at };
  next[nameKey(from)] = { to, at };
  next[nameKey(to)] = { to, at };
  return next;
}

/** Makes a joined spelling a separate person again. */
export const separate = (links: Links, spelling: string, at: number): Links => ({
  ...links,
  [nameKey(spelling)]: { to: spelling, at },
});

function oneLetterApart(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let start = 0;
  while (start < a.length && a[start] === b[start]) start += 1;
  let end = 0;
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end += 1;
  return Math.max(a.length, b.length) - start - end <= 1;
}

/** Names that might be the same person: "Ravi" and "Ravee", or "Ravi" and "Ravi K". */
export function looksAlike(a: string, b: string) {
  const [x, y] = [nameKey(a), nameKey(b)];
  if (x === y) return false;
  const digits = /\p{N}/gu;
  if (x.replace(digits, '') === y.replace(digits, '') && /\p{N}/u.test(x + y)) return false;
  const first = (n: string) => nameKey(n.trim().split(/\s+/)[0]!);
  if (first(a) === y || first(b) === x) return true;
  return Math.min(x.length, y.length) >= 4 && oneLetterApart(x, y);
}

/** Checks a typed name against the players already known. */
export function checkName(typed: string, people: string[], links: Links) {
  const key = personKey(typed, links);
  const same = people.find((p) => personKey(p, links) === key) ?? null;
  return { same, alike: same ? [] : people.filter((p) => looksAlike(typed, p)).slice(0, 3) };
}

/** Free names to offer when a different person shares one. */
export function freeNames(typed: string, people: string[], links: Links) {
  const taken = new Set(people.map((p) => personKey(p, links)));
  const free: string[] = [];
  for (let n = 2; free.length < 2; n += 1) {
    const name = `${typed.trim()} ${n}`;
    if (!taken.has(personKey(name, links))) free.push(name);
  }
  return free;
}
