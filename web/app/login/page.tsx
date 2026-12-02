'use client';

import { useState } from 'react';
import { signIn } from 'next-auth/react';
import { ShieldCheck } from 'lucide-react';

export default function LoginPage() {
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleGoogleSignIn() {
    setIsSigningIn(true);
    setError(null);
    try {
      const callbackUrl = new URLSearchParams(window.location.search).get('callbackUrl');
      let redirectTo = '/';
      if (callbackUrl?.startsWith('/') && !callbackUrl.startsWith('//')) {
        const destination = new URL(callbackUrl, window.location.origin);
        if (destination.origin === window.location.origin) {
          redirectTo = `${destination.pathname}${destination.search}${destination.hash}`;
        }
      }
      await signIn('google', { redirectTo });
    } catch {
      setError('Unable to start Google sign-in. Please try again.');
      setIsSigningIn(false);
    }
  }

  return (
    <div className="min-h-screen w-full flex flex-col md:flex-row bg-[#F7F2EB]">
      <div className="w-full md:w-1/2 bg-[#380914] text-white p-8 md:p-14 lg:p-16 flex flex-col justify-between relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-[0.07] pointer-events-none"
          style={{
            backgroundImage:
              'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
            backgroundSize: '36px 36px',
          }}
        />
        <div className="relative z-10 flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg border border-white/30 flex items-center justify-center bg-white/5">
            <svg
              className="w-5 h-5 text-white"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              <path d="M12 8v8" />
              <path d="M8 12h8" />
            </svg>
          </div>
          <span className="font-serif text-2xl font-bold tracking-tight">AegisAI</span>
        </div>

        <div className="relative z-10 my-10 space-y-8">
          <div className="space-y-3 max-w-lg">
            <h1 className="font-serif text-4xl lg:text-5xl font-bold tracking-tight leading-[1.15]">
              Know the risk before your AI ships.
            </h1>
            <p className="text-[#E5CBD2] text-sm lg:text-base leading-relaxed">
              Sign in to manage your AI systems, run audits, track risk scores, and prepare
              reports for your reviewers.
            </p>
          </div>
          <div className="max-w-lg rounded-2xl border border-white/10 bg-black/25 p-6">
            <p className="font-serif text-2xl font-bold">Your workspace, protected</p>
            <p className="mt-2 text-sm leading-relaxed text-[#D8BCC3]">
              Systems and assessments are available only to the Google account that owns them.
            </p>
          </div>
        </div>

        <div className="relative z-10 pt-6 border-t border-white/15 grid grid-cols-3 gap-4">
          <div>
            <p className="font-serif text-3xl font-bold">5</p>
            <p className="text-xs text-[#D8BCC3] mt-0.5">risk areas</p>
          </div>
          <div className="border-l border-white/15 pl-4">
            <p className="font-serif text-3xl font-bold">0 to 100</p>
            <p className="text-xs text-[#D8BCC3] mt-0.5">risk score</p>
          </div>
          <div className="border-l border-white/15 pl-4">
            <p className="font-serif text-3xl font-bold">PDF</p>
            <p className="text-xs text-[#D8BCC3] mt-0.5">audit report</p>
          </div>
        </div>
      </div>

      <div className="w-full md:w-1/2 flex items-center justify-center p-8 md:p-14 lg:p-20 bg-[#F7F2EB]">
        <div className="max-w-md w-full space-y-6">
          <div>
            <h2 className="font-serif text-3xl lg:text-4xl font-bold tracking-tight text-[#2A0913]">
              Welcome to AegisAI
            </h2>
            <p className="text-sm text-[#7A6660] mt-2">
              Continue with your Google account to access your account.
            </p>
          </div>

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={isSigningIn}
            className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-xl border border-[#D5C7B8] bg-white text-sm font-semibold text-[#2A0913] hover:bg-[#FDFBF7] disabled:cursor-wait disabled:opacity-60 transition shadow-2xs"
          >
            <svg className="w-5 h-5" viewBox="0 0 48 48" aria-hidden="true">
              <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
              <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.76 7.18l7.73 6C44.42 38.05 46.98 31.9 46.98 24.55z" />
              <path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.87.93 7.53 2.56 10.78l7.97-6.19z" />
              <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.14 1.45-4.88 2.3-8.18 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
            </svg>
            {isSigningIn ? 'Connecting to Google…' : 'Continue with Google'}
          </button>

          {error && (
            <p role="alert" className="text-sm text-rose-700">
              {error}
            </p>
          )}

          <div className="flex items-center justify-center gap-1.5 text-xs text-[#8C7B80] pt-4">
            <ShieldCheck className="w-4 h-4 text-[#6B5A5F]" />
            <span>Secure sign-in with Google OAuth</span>
          </div>
        </div>
      </div>
    </div>
  );
}
