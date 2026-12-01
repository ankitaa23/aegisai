import { NextResponse } from 'next/server';
import { auth } from '@/auth';

export default auth((request) => {
  if (request.auth?.user) return NextResponse.next();

  if (request.nextUrl.pathname.startsWith('/api/')) {
    return NextResponse.json({ error: { message: 'Authentication required.' } }, { status: 401 });
  }

  const loginUrl = new URL('/login', request.nextUrl);
  loginUrl.searchParams.set('callbackUrl', request.nextUrl.pathname);
  return NextResponse.redirect(loginUrl);
});

export const config = {
  matcher: ['/((?!login|landing|health|api/auth|_next/static|_next/image|favicon.ico).*)'],
};
