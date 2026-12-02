'use client';

import React, { Suspense } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useEffect } from 'react';
import { Sidebar } from '@/components/Sidebar';

function AppShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { status } = useSession();
  const isPublicPage = pathname === '/login' || pathname === '/landing';

  useEffect(() => {
    if (!isPublicPage && status === 'unauthenticated') {
      router.replace('/login');
    } else if (pathname === '/login' && status === 'authenticated') {
      router.replace('/');
    }
  }, [isPublicPage, pathname, router, status]);

  if (isPublicPage) {
    return <>{children}</>;
  }

  if (status !== 'authenticated') {
    return (
      <div className="flex h-screen items-center justify-center bg-[#F7F2EB]">
        <p role="status" className="text-sm text-stone-600">Checking your session…</p>
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-[#F7F2EB] w-full">
      {/* Sidebar matching Figma design */}
      <Sidebar />

      {/* Main Content Area */}
      <main className="flex-1 overflow-auto bg-[#F7F2EB]">
        <div className="max-w-[1400px] mx-auto p-6 md:p-8 lg:p-10">
          {children}
        </div>
      </main>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen overflow-hidden bg-[#F7F2EB] w-full">
          <main className="flex-1 overflow-auto bg-[#F7F2EB]">
            <div className="max-w-[1400px] mx-auto p-6 md:p-8 lg:p-10">
              {children}
            </div>
          </main>
        </div>
      }
    >
      <AppShellInner>{children}</AppShellInner>
    </Suspense>
  );
}
