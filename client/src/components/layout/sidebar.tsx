'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import {
  LayoutDashboard,
  BookOpen,
  Compass,
  GraduationCap,
  PanelLeftClose,
  PanelLeftOpen,
  Sparkles,
  Target,
} from 'lucide-react';

const navigation = [
  { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { name: 'My Courses', href: '/dashboard/courses', icon: BookOpen },
  { name: 'Explore Courses', href: '/dashboard/explore', icon: Compass },
  { name: 'SSC CGL Prep', href: '/dashboard/ssc-cgl', icon: Target },
];

interface SidebarProps {
  className?: string;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

export function Sidebar({
  className,
  collapsed = false,
  onToggleCollapse,
}: SidebarProps) {
  const pathname = usePathname();

  return (
    <aside
      data-collapsed={collapsed ? 'true' : 'false'}
      className={cn(
        'flex flex-col border-r border-border bg-card/90 backdrop-blur-md overflow-y-auto transition-[width,padding] duration-200 ease-out shrink-0',
        collapsed ? 'w-[76px] p-3' : 'w-64 p-4',
        className
      )}
    >
      {/* Brand Row + Collapse Toggle */}
      <div
        className={cn(
          'flex items-center mb-5 rounded-xl bg-muted/55 border border-border/75 transition-all',
          collapsed ? 'flex-col gap-2 p-2' : 'justify-between gap-2 px-3 py-3'
        )}
      >
        <Link
          href="/"
          title="AI LMS Home"
          className={cn(
            'flex items-center gap-3 min-w-0 hover:opacity-90 transition-opacity',
            collapsed && 'justify-center'
          )}
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
            <GraduationCap className="h-5 w-5" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <h1 className="font-bold text-base tracking-tight text-foreground leading-none truncate">
                AI LMS
              </h1>
              <p className="text-[11px] text-muted-foreground mt-1 truncate">
                Study Workspace
              </p>
            </div>
          )}
        </Link>

        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand side panel' : 'Collapse side panel'}
            title={collapsed ? 'Expand side panel' : 'Collapse side panel'}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-background/80 border border-transparent hover:border-border/80 transition-colors"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        )}
      </div>

      {/* Navigation Section Label */}
      {!collapsed && (
        <div className="px-2 mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Navigation
        </div>
      )}

      {/* Navigation Links */}
      <nav className="flex-1 space-y-1.5" aria-label="Main navigation">
        {navigation.map((item) => {
          const isActive =
            pathname === item.href ||
            (item.href !== '/dashboard' && pathname.startsWith(item.href));
          const Icon = item.icon;

          return (
            <Link
              key={item.name}
              href={item.href}
              title={collapsed ? item.name : undefined}
              aria-label={item.name}
              className={cn(
                'relative flex items-center rounded-xl text-sm font-medium transition-all duration-150',
                collapsed ? 'justify-center h-11 px-0' : 'gap-3 px-3 py-2.5',
                isActive
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:bg-muted/80 hover:text-foreground',
                !collapsed && !isActive && 'hover:translate-x-0.5'
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {!collapsed && <span className="truncate">{item.name}</span>}
            </Link>
          );
        })}
      </nav>

      {/* Workspace Hint Card */}
      {collapsed ? (
        <div
          title="Need a hand? Open the companion in the bottom-right corner."
          className="mt-4 flex h-10 w-full items-center justify-center rounded-xl border border-border/80 bg-muted/45 text-primary"
        >
          <Sparkles className="h-4 w-4" />
        </div>
      ) : (
        <div className="mt-4 rounded-xl border border-border/80 bg-muted/45 p-3.5 text-xs space-y-1.5">
          <div className="flex items-center gap-1.5 font-semibold text-foreground">
            <Sparkles className="h-3.5 w-3.5 text-primary shrink-0" />
            <span>Need a hand?</span>
          </div>
          <p className="text-[11px] text-muted-foreground leading-relaxed">
            Open the assistant in the bottom-right corner anytime for quick help.
          </p>
        </div>
      )}
    </aside>
  );
}
