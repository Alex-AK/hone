import { Dumbbell } from 'lucide-react';
import * as React from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';

import { cn } from '@/lib/utils';

/**
 * Four, and they are the four questions someone arrives with: what am I doing
 * now, where is everything, what should I read, how am I doing. Every format
 * used to have a nav slot, which made a morning start with nine decisions and
 * buried the only one that matters. The formats are reachable from Today and
 * from the library instead.
 */
const LINKS = [
  { to: '/', label: 'Today', end: true },
  { to: '/library', label: 'Library', end: false },
  { to: '/handbook', label: 'Handbook', end: false },
  { to: '/progress', label: 'Progress', end: false },
];

export function AppShell(): React.ReactElement {
  // The workout IDE needs the room: editor and checkpoints side by side.
  const wide = /^\/workouts\/[^/]+/.test(useLocation().pathname);
  const container = wide ? 'max-w-[100rem]' : 'max-w-5xl';

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-10 border-b bg-card/85 backdrop-blur">
        {/* On a phone the wordmark goes and the links tighten, because the four
            links and the name together are wider than a 375px screen and the
            whole page scrolled sideways to make room for them. */}
        <div className={cn('mx-auto flex h-14 items-center gap-3 px-4 sm:gap-6', container)}>
          <NavLink
            to="/"
            aria-label="Hone"
            className="flex shrink-0 items-center gap-2 font-semibold tracking-tight"
          >
            <Dumbbell className="size-5 text-primary" />
            <span className="hidden sm:inline">Hone</span>
          </NavLink>
          <nav className="ml-auto flex min-w-0 items-center gap-0.5 overflow-x-auto text-sm sm:gap-1">
            {LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                className={({ isActive }) =>
                  cn(
                    'shrink-0 rounded-md px-2.5 py-2 transition-colors hover:bg-accent hover:text-accent-foreground sm:px-3 sm:py-1.5',
                    isActive
                      ? 'bg-accent font-medium text-accent-foreground'
                      : 'text-muted-foreground'
                  )
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main className={cn('mx-auto px-4 py-8', container)}>
        <Outlet />
      </main>
      <footer className={cn('mx-auto px-4 pt-4 pb-8 text-xs text-muted-foreground', container)}>
        Content here is largely machine-written, and progressively reviewed through study sessions.{' '}
        <NavLink to="/about" className="underline underline-offset-2 hover:text-foreground">
          What this is, and what it owes to other people
        </NavLink>
        .
      </footer>
    </div>
  );
}
