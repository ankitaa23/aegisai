import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { defaultUserSettings } from '@/lib/user-settings';
import { userSettingsMemory } from '@/lib/user-settings';
import { GET, PUT } from './route';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  settingsUpsert: vi.fn(),
}));

vi.mock('@/auth', () => ({ auth: mocks.auth }));
vi.mock('@/lib/prisma', () => ({
  prisma: { userSettings: { upsert: mocks.settingsUpsert } },
}));

const userASettings = {
  userId: 'user-a',
  ...defaultUserSettings,
  maxRiskScore: 42,
  apiKey: 'must-not-be-returned',
};
const userBSettings = {
  userId: 'user-b',
  ...defaultUserSettings,
  maxRiskScore: 78,
};

function put(body: unknown) {
  return new NextRequest('http://localhost/api/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('/api/settings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth.mockResolvedValue({ user: { id: 'user-a' } });
  });

  it('rejects unauthenticated reads and updates', async () => {
    mocks.auth.mockResolvedValue(null);

    const getResponse = await GET();
    const putResponse = await PUT(put(defaultUserSettings));

    expect(getResponse.status).toBe(401);
    expect(putResponse.status).toBe(401);
    expect(mocks.settingsUpsert).not.toHaveBeenCalled();
  });

  it('initializes a new user with defaults scoped to the session identity', async () => {
    mocks.settingsUpsert.mockResolvedValue({ userId: 'user-a', ...defaultUserSettings });

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mocks.settingsUpsert).toHaveBeenCalledWith({
      where: { userId: 'user-a' },
      create: { userId: 'user-a', ...defaultUserSettings },
      update: {},
    });
    expect(body.data).toEqual(defaultUserSettings);
  });

  it('isolates settings between users using the authenticated session', async () => {
    mocks.settingsUpsert
      .mockResolvedValueOnce(userASettings)
      .mockResolvedValueOnce(userBSettings);

    const userAResponse = await GET();
    mocks.auth.mockResolvedValueOnce({ user: { id: 'user-b' } });
    const userBResponse = await GET();

    expect((await userAResponse.json()).data.maxRiskScore).toBe(42);
    expect((await userBResponse.json()).data.maxRiskScore).toBe(78);
    expect(mocks.settingsUpsert.mock.calls.map(([args]) => args.where.userId)).toEqual([
      'user-a',
      'user-b',
    ]);
  });

  it('keeps in-memory fallback settings isolated by session user', async () => {
    const settingsA = { ...defaultUserSettings, maxRiskScore: 31 };
    const settingsB = { ...defaultUserSettings, maxRiskScore: 72 };
    userSettingsMemory.set('user-a', settingsA);
    userSettingsMemory.set('user-b', settingsB);
    mocks.settingsUpsert.mockRejectedValue(new Error('database unavailable'));

    const responseA = await GET();
    mocks.auth.mockResolvedValueOnce({ user: { id: 'user-b' } });
    const responseB = await GET();

    expect((await responseA.json()).data.maxRiskScore).toBe(31);
    expect((await responseB.json()).data.maxRiskScore).toBe(72);
    userSettingsMemory.delete('user-a');
    userSettingsMemory.delete('user-b');
  });

  it('updates only the session user and never returns stored secrets', async () => {
    const updated = { ...userASettings, ...defaultUserSettings, userId: 'user-a', maxRiskScore: 35 };
    mocks.settingsUpsert.mockResolvedValue(updated);

    const response = await PUT(put({ ...defaultUserSettings, maxRiskScore: 35 }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mocks.settingsUpsert).toHaveBeenCalledWith({
      where: { userId: 'user-a' },
      create: { userId: 'user-a', ...defaultUserSettings, maxRiskScore: 35 },
      update: { ...defaultUserSettings, maxRiskScore: 35 },
    });
    expect(JSON.stringify(body)).not.toContain('must-not-be-returned');
    expect(body.data.maxRiskScore).toBe(35);
  });

  it('rejects client-supplied identity rather than allowing settings substitution', async () => {
    const response = await PUT(put({ ...defaultUserSettings, userId: 'user-b' }));

    expect(response.status).toBe(400);
    expect(mocks.settingsUpsert).not.toHaveBeenCalled();
  });

  it('returns an explicit error when a settings update cannot be persisted', async () => {
    mocks.settingsUpsert.mockRejectedValue(new Error('database unavailable'));

    const response = await PUT(put(defaultUserSettings));

    expect(response.status).toBe(503);
  });
});
