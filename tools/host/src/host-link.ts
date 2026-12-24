/**
 * Make a new host link, print it, and save it to `host-link.txt` in the project
 * folder (git-ignored), where `host.bat` opens it from. Opening the link signs
 * the browser in and makes it a host device: on the site it can create online
 * games, list them, copy and replace player links, and delete games. The link
 * never expires; open it again any time a browser has forgotten it.
 *
 *   npm run host-link -w @jones2/host
 *
 * Running it again replaces the link and signs every host device out (use it
 * if the host link ever reaches someone it should not).
 */
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { adminClient, checkReachable, explain, projectUrl } from './admin';
import { DEFAULT_SITE, hostLink, newToken, parseArgs, tokenHash } from './games';

/** Where host.bat looks for the link: the project folder, beside host.bat. */
export const HOST_LINK_FILE = resolve(dirname(fileURLToPath(import.meta.url)), '../../../host-link.txt');

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const client = adminClient();
  const unreachable = await checkReachable(projectUrl());
  if (unreachable) throw new Error(unreachable);
  const token = newToken();
  const devices = await client.from('host_devices').delete().not('user_id', 'is', null);
  if (devices.error) throw new Error(explain('Signing out the old host devices', devices.error.message));
  const keys = await client.from('host_keys').delete().not('token_hash', 'is', null);
  if (keys.error) throw new Error(explain('Retiring the old host link', keys.error.message));
  const add = await client.from('host_keys').insert({ token_hash: tokenHash(token) });
  if (add.error) throw new Error(explain('Saving the host link', add.error.message));
  const link = hostLink(args.site ?? DEFAULT_SITE, token);
  writeFileSync(HOST_LINK_FILE, `${link}\r\n`);
  console.log('Your host link. Keep it private: it lets whoever holds it create games and see every');
  console.log('player link. It never expires; open it again whenever a browser has forgotten you.\n');
  console.log(`  ${link}\n`);
  console.log(`Saved to ${HOST_LINK_FILE}; host.bat opens it.`);
  console.log('Any earlier host link no longer works, and devices it opened are no longer hosts.');
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
