import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  googleProvider: Object.assign(vi.fn(), { id: 'google' }),
  config: undefined as
    | {
        session: { strategy: string; maxAge: number; updateAge: number };
        providers: Array<{ id: string }>;
        callbacks: {
          session: (input: {
            session: { user?: Record<string, unknown> };
            user: { id: string };
          }) => { user?: Record<string, unknown> };
        };
      }
    | undefined,
}));

vi.mock('next-auth', () => ({
  default: (config: typeof mocks.config) => {
    mocks.config = config;
    return {
      handlers: { GET: vi.fn(), POST: vi.fn() },
      auth: mocks.auth,
      signIn: vi.fn(),
      signOut: vi.fn(),
    };
  },
}));
vi.mock('next-auth/providers/google', () => ({
  default: mocks.googleProvider,
}));
vi.mock('@auth/prisma-adapter', () => ({
  PrismaAdapter: () => ({}),
}));
vi.mock('@/lib/prisma', () => ({ prisma: {} }));

import './auth';

describe('Auth.js configuration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('uses the Google provider and persisted database sessions', () => {
    expect(mocks.config?.providers.map((provider) => provider.id)).toEqual([
      'google',
    ]);
    expect(mocks.config?.session).toEqual({
      strategy: 'database',
      maxAge: 30 * 24 * 60 * 60,
      updateAge: 24 * 60 * 60,
    });
  });

  it('exposes the authenticated database user ID in the session', () => {
    const session = { user: { name: 'Test User' } };
    const result = mocks.config?.callbacks.session({
      session,
      user: { id: 'user-a' },
    });

    expect(result?.user).toEqual({ name: 'Test User', id: 'user-a' });
  });
});
