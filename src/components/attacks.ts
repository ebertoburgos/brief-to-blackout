import type { Answer, Incident } from '../engine/incidents';

/**
 * Attacks that any service can suffer. Each level says where it happens, what shows it and which design is safe.
 * All of them play out the same way: a stopgap buys time, because the attacker comes back,
 * and only closing the hole ends it.
 */
type Place = Pick<Incident, 'on' | 'seenBy'> & Partial<Incident>;

/** An answer that is much faster for a design that was prepared for it. */
export const preparedAnswer = (action: string, prepared: () => boolean, quick: [name: string, seconds: number], slow: [name: string, seconds: number]): Answer => ({
  action,
  get name() {
    return (prepared() ? quick : slow)[0];
  },
  get seconds() {
    return (prepared() ? quick : slow)[1];
  },
});

/** Passwords that leaked somewhere else are tried here, because people use the same one twice. */
export const stolenPasswords = (place: Place): Incident => ({
  title: 'Somebody tries millions of stolen passwords',
  detail: 'The list was stolen from another company. Many people use the same password here, so some of them work.',
  warning: 12,
  stopgap: { name: 'Block the addresses they come from', seconds: 3, holds: 25, result: 'It is quiet, for now. They are already renting other addresses.' },
  answers: [{ action: 'secondProof', name: 'Ask everybody for a code by email before they go on', seconds: 12, price: 'people have to sign in again' }],
  ...place,
});

/** Text from a form is run as a command by the database. */
export const injectedCommand = (place: Place): Incident => ({
  title: 'A search field runs commands on your database',
  detail: 'An AI assistant wrote the new search, and nobody reviewed it. It puts the text of a visitor straight into a database command, and somebody has noticed.',
  warning: 10,
  detour: { name: 'Hide the error messages', seconds: 12, result: 'The attacker sees less, and still reads your tables.' },
  stopgap: { name: 'Switch the search off', seconds: 3, holds: 25, result: 'Search is off, and people are asking for it. It cannot stay like this.' },
  answers: [{ action: 'safeSearch', name: 'Pass the text separately, so it is never run as a command', seconds: 10 }],
  ...place,
});

/** `hasVault` makes replacing the key a matter of seconds. */
export const leakedKey = ({ hasVault, ...place }: Place & { hasVault: () => boolean }): Incident => ({
  title: 'The key of your database is on the internet',
  detail: 'A developer put code online for everybody to read, and the key was in it. Somebody is using it already.',
  warning: 12,
  detour: { name: 'Delete the page with the key', seconds: 10, result: 'The page is gone. Robots had copied the key within a minute.' },
  answers: [preparedAnswer('newKey', hasVault, ['Replace the key in the vault', 5], ['Replace the key, and change it by hand on every server', 38])],
  ...place,
});

/** Robots that only want to keep everybody else out. */
export const flood = (place: Place): Incident => ({
  title: 'Robots flood you with requests',
  detail: 'Hundreds of thousands of hacked cameras and routers all ask for your home page. A letter asks for money to make it stop.',
  warning: 12,
  detour: { name: 'Pay what they ask', seconds: 12, result: 'It stopped for a minute. Now they ask for twice as much.' },
  answers: [{ action: 'cleanTraffic', name: 'Send all traffic through a company that filters it', seconds: 18 }],
  ...place,
});

/** Somebody reads everything that is public, page by page, until they have a copy of it all. */
export const scraper = (place: Place): Incident => ({
  title: 'Somebody is copying everything',
  detail: 'One account opens thousands of pages a minute, one after the other. Nobody reads that fast.',
  warning: 12,
  stopgap: { name: 'Close that account', seconds: 2, holds: 25, result: 'It is closed. They are opening a hundred new ones.' },
  answers: [{ action: 'slowPages', name: 'Show less to anybody who opens pages too fast', seconds: 8 }],
  ...place,
});

/** An account with more rights than it needs, used by somebody who should not have it. `hasLog` shows at once which one it is. */
export const insider = ({ hasLog, ...place }: Place & { hasLog: () => boolean }): Incident => ({
  title: 'A staff account opens private data at night',
  detail: 'Its owner left the company in spring, and nobody closed the account.',
  warning: 8,
  detour: { name: 'Remind all staff of the rules', seconds: 10, result: 'Everybody agrees with the rules. The account goes on reading.' },
  answers: [preparedAnswer('closeAccount', hasLog, ['Find the account in the access log, and close it', 6], ['Ask every colleague which account it could be', 38])],
  ...place,
});

/** `hasBackups` decides whether the data can come back. */
export const ransom = ({ hasBackups, ...place }: Place & { hasBackups: () => boolean }): Incident => ({
  title: 'Your data has been locked by a stranger',
  detail: 'Somebody got in, scrambled the database, and asks for money to undo it.',
  detour: { name: 'Pay, and hope for the key', seconds: 15, result: 'The key opens half of the tables, and a second bill has arrived.' },
  answers: [preparedAnswer('restore', hasBackups, ['Close the hole, and bring back the last backup', 14], ['Close the hole, and collect what is left from old laptops', 45])],
  ...place,
});
