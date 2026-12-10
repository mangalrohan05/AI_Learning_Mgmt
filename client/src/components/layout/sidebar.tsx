'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import {
  LayoutDashboard,
  BookOpen,
  Compass,
  GraduationCap,
  Sparkles,
} from 'lucide-react';

const navigation = [
  { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { name: 'My Courses', href: '/dashboard/courses', icon: BookOpen },
  { name: 'Explore Courses', href: '/dashboard/explore', icon: Compass },
];

export function Sidebar({ className }: { className?: string }) {
  const pathname = usePathname();

  return (
    <aside
      className={cn(
        'flex flex-col border-r border-border bg-card/95 backdrop-blur-md w-64 min-h-screen p-4',
        className
      )}
    >
      {/* Brand Header */}
      <Link
        href="/"
        className="flex items-center gap-3 px-3 py-3.5 mb-5 rounded-xl bg-muted/50 border border-border/70 hover:border-primary/40 transition-colors"
      >
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
          <GraduationCap className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h1 className="font-bold text-base tracking-tight text-foreground leading-none">
            AI LMS
          </h1>
          <p className="text-[11px] text-muted-foreground mt-1">Study Workspace</p>
        </div>
      </Link>

      {/* Navigation Links */}
      <div className="px-2 mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        Navigation
      </div>
      <nav className="flex-1 space-y-1.5">
        {navigation.map((item) => {
          const isActive =
            pathname === item.href ||
            (item.href !== '/dashboard' && pathname.startsWith(item.href));
          const Icon = item.icon;

          return (
            <Link
              key={item.name}
              href={item.href}
              className={cn(
                'relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-150',
                isActive
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:bg-muted/80 hover:text-foreground hover:translate-x-0.5'
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.name}</span>
            </Link>
          );
        })}
      </nav>

      {/* Workspace Hint Card */}
      <div className="mt-4 rounded-xl border border-border/80 bg-muted/40 p-3.5 text-xs space-y-1.5">
        <div className="flex items-center gap-1.5 font-semibold text-foreground">
          <Sparkles className="h-3.5 w-3.5 text-primary shrink-0" />
          <span>Study Companion</span>
        </div>
        <p className="text-[11px] text-muted-foreground leading-relaxed">
          Use the bottom-right assistant anytime for workspace help or instant course Q&amp;A.
        </p>
      </div>
    </aside>
  );
}
