'use client';

import React, { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { signIn } from 'next-auth/react';
import { ShieldCheck } from 'lucide-react';

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F7F2EB]" />}>
      <LoginContent />
    </Suspense>
  );
}

function LoginContent() {
  const searchParams = useSearchParams();
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errorCode = searchParams.get('error');
  const authError = errorCode === 'AccessDenied'
    ? 'This GitHub account is not authorized. Ask the workspace owner for an invitation.'
    : errorCode
      ? 'GitHub sign-in failed. Check your OAuth configuration and try again.'
      : null;

  const handleSignIn = async () => {
    setIsSigningIn(true);
    setError(null);
    try {
      const requestedCallback = searchParams.get('callbackUrl');
      const redirectTo =
        requestedCallback?.startsWith('/') && !requestedCallback.startsWith('//')
          ? requestedCallback
          : '/';
      await signIn('github', { redirectTo });
    } catch {
      setError('GitHub sign-in could not be started. Check the OAuth configuration and try again.');
      setIsSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col md:flex-row bg-[#F7F2EB]">
      <div className="w-full md:w-1/2 bg-[#380914] text-white p-8 md:p-14 lg:p-16 flex flex-col justify-between relative overflow-hidden">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg border border-white/30 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <span className="font-serif text-2xl font-bold tracking-tight">AegisAI</span>
        </div>
        <div className="my-10 space-y-4 max-w-lg">
          <h1 className="font-serif text-4xl lg:text-5xl font-bold tracking-tight leading-[1.15]">
            Know the risk before your AI ships.
          </h1>
          <p className="text-[#E5CBD2] text-sm lg:text-base leading-relaxed">
            Sign in with an authorized GitHub account to run audits and review assessment results.
          </p>
        </div>
        <div className="pt-6 border-t border-white/15 text-xs text-[#D8BCC3]">
          Private workspace access is restricted to approved GitHub accounts.
        </div>
      </div>

      <div className="w-full md:w-1/2 flex items-center justify-center p-8 md:p-14 lg:p-20">
        <div className="max-w-md w-full space-y-6">
          <div>
            <h2 className="font-serif text-3xl lg:text-4xl font-bold text-[#2A0913]">Welcome back</h2>
            <p className="text-sm text-[#7A6660] mt-2">Continue securely with GitHub.</p>
          </div>
          {(error || authError) && (
            <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
              {error || authError}
            </p>
          )}
          <button
            type="button"
            disabled={isSigningIn}
            onClick={handleSignIn}
            className="w-full py-3 px-4 bg-[#4A101D] hover:bg-[#5F1525] disabled:opacity-60 text-white rounded-xl text-sm font-semibold transition"
          >
            {isSigningIn ? 'Connecting to GitHub…' : 'Continue with GitHub'}
          </button>
          <p className="text-xs text-[#8C7B80] leading-relaxed">
            Only users listed in the workspace allowlist or holding a valid invitation can access this workspace.
          </p>
        </div>
      </div>
    </div>
  );
}
