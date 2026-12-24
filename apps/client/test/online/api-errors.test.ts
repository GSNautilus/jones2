import { describe, expect, it } from 'vitest';
import { NOT_HOST, human } from '../../src/online/api';

describe('readable server errors', () => {
  it('turns a refused host call into "open your host link again"', () => {
    // A browser with no sign-in at all (its data was cleared) is refused by the database itself.
    expect(human('permission denied for function host_games')).toBe(NOT_HOST);
    // A signed-in browser that is not a host device is refused by require_host().
    expect(human('only the host can do that')).toBe(NOT_HOST);
    expect(NOT_HOST).toMatch(/host\.bat/);
  });

  it('leaves other messages alone', () => {
    expect(human('the starting state does not match the settings')).toBe('the starting state does not match the settings');
  });
});
