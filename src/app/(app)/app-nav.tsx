
'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Home,
  Landmark,
  UserPlus,
} from 'lucide-react';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

interface NavProps {
    isAdmin: boolean;
    isMobile?: boolean;
}

export function AppNav({ isAdmin, isMobile = false }: NavProps) {
  const pathname = usePathname();

  const navItems = [
    { href: '/dashboard', icon: Home, label: 'Dashboard' },
    { href: '/onboarding', icon: Landmark, label: 'ACH Info' },
  ];

  if (isAdmin) {
      navItems.push({ href: '/admin', icon: UserPlus, label: 'Admin' });
  }

  if (isMobile) {
       return (
        <>
            {navItems.map((item) => (
                <Link
                key={item.href}
                href={item.href}
                className={cn("flex items-center gap-4 px-2.5",
                    pathname === item.href ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
                )}
                >
                <item.icon className="h-5 w-5" />
                {item.label}
                </Link>
            ))}
        </>
       )
  }

  return (
    <>
        {navItems.map((item) => (
        <Tooltip key={item.href}>
            <TooltipTrigger asChild>
            <Link
                href={item.href}
                className={cn(
                'flex h-9 w-9 items-center justify-center rounded-lg transition-colors hover:text-foreground md:h-8 md:w-8',
                pathname === item.href
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted-foreground'
                )}
            >
                <item.icon className="h-5 w-5" />
                <span className="sr-only">{item.label}</span>
            </Link>
            </TooltipTrigger>
            <TooltipContent side="right">{item.label}</TooltipContent>
        </Tooltip>
        ))}
    </>
  );
}
