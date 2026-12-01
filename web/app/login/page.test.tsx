import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import LoginPage from './page';

const mocks = vi.hoisted(() => ({ signIn: vi.fn() }));
vi.mock('next-auth/react', () => ({ signIn: mocks.signIn }));

describe('Google login page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('starts Google OAuth and returns to the app', async () => {
    mocks.signIn.mockResolvedValue(undefined);
    render(<LoginPage />);

    fireEvent.click(screen.getByRole('button', { name: /continue with google/i }));

    await waitFor(() => {
      expect(mocks.signIn).toHaveBeenCalledWith('google', { redirectTo: '/' });
    });
  });

  it('shows an error when the OAuth flow cannot be started', async () => {
    mocks.signIn.mockRejectedValue(new Error('OAuth unavailable'));
    render(<LoginPage />);

    fireEvent.click(screen.getByRole('button', { name: /continue with google/i }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(
      'Unable to start Google sign-in. Please try again.',
    );
  });
});
