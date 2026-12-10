import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';

// Protect /dashboard routes unless either Clerk session OR client localStorage guest hint cookie exists.
// DashboardLayout still strictly validates the real HMAC guest token stored in localStorage.
const isProtectedRoute = createRouteMatcher(['/dashboard(.*)']);

export default clerkMiddleware(async (auth, request) => {
  const hasGuestCookie = request.cookies.get('ai_lms_guest')?.value === '1';
  if (isProtectedRoute(request) && !hasGuestCookie) {
    await auth.protect();
  }
});

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    // Always run for API routes
    '/(api|trpc)(.*)',
  ],
};
