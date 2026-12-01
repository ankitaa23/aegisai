import { describe, expect, it } from 'vitest';
import {
  getAllowedGitHubUsernames,
  isGitHubUsernameAllowed,
  normalizeGitHubUsername,
} from './auth-access';

describe('GitHub username access checks', () => {
  it('normalizes and filters the configured allowlist', () => {
    expect(getAllowedGitHubUsernames(' @Garima342, reviewer, ,')).toEqual([
      'garima342',
      'reviewer',
    ]);
  });

  it('matches GitHub usernames case-insensitively and rejects missing names', () => {
    expect(isGitHubUsernameAllowed('Garima342', ['garima342'])).toBe(true);
    expect(isGitHubUsernameAllowed(undefined, ['garima342'])).toBe(false);
    expect(isGitHubUsernameAllowed('other', ['garima342'])).toBe(false);
  });

  it('strips an optional leading at sign', () => {
    expect(normalizeGitHubUsername('@Garima342')).toBe('garima342');
  });
});
