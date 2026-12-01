export function normalizeGitHubUsername(username: string): string {
  return username.trim().replace(/^@/, '').toLowerCase();
}

export function isGitHubUsernameAllowed(
  username: string | null | undefined,
  allowedUsernames: string[],
): boolean {
  if (!username) return false;
  const normalized = normalizeGitHubUsername(username);
  return allowedUsernames.some(
    (allowedUsername) => normalizeGitHubUsername(allowedUsername) === normalized,
  );
}

export function getAllowedGitHubUsernames(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map(normalizeGitHubUsername)
    .filter(Boolean);
}
