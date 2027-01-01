'use client'

import { startTransition } from 'react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Icon } from '@/components/olive/icon'
import type { Workspace } from '@/lib/roles'
import { signOut } from '@/server/auth/actions'

/**
 * The 64px application header: a centred search field, a cluster of
 * notification icons, and an account menu.
 */
export function AppHeader({
  initials,
  workspaces,
  unread,
}: {
  initials: string
  /** The areas this person can open. Offered in the menu when there is a choice. */
  workspaces: readonly Workspace[]
  unread: number
}) {
  const shell = useTranslations('shell')
  const t = useTranslations('shell.header')
  return (
    <header
      role="banner"
      className="relative z-10 flex h-[var(--header-h)] items-center justify-center bg-card px-6"
    >
      <form role="search" className="hidden w-[min(460px,44vw)] md:flex">
        <div className="relative flex w-full items-center">
          <Icon
            name="search"
            size={18}
            className="pointer-events-none absolute left-4 text-primary"
          />
          <Input
            type="search"
            aria-label={t('search')}
            placeholder={t('searchPlaceholder')}
            className="bg-muted pl-10"
          />
        </div>
      </form>

      <div className="absolute right-6 top-1/2 flex -translate-y-1/2 items-center gap-2">
        <Sheet>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={t('openSearch')} className="md:hidden">
              <Icon name="search" size={20} aria-hidden />
            </Button>
          </SheetTrigger>
          <SheetContent side="top">
            <SheetTitle>{t('search')}</SheetTitle>
            <div className="relative flex items-center">
              <Icon
                name="search"
                size={18}
                className="pointer-events-none absolute left-4 text-primary"
              />
              <Input
                type="search"
                aria-label={t('search')}
                placeholder={t('searchPlaceholder')}
                className="bg-muted pl-10"
              />
            </div>
          </SheetContent>
        </Sheet>

        <Button asChild variant="ghost" size="icon">
          <Link href="/messages" aria-label={t('messages')}>
            <Icon name="mail" size={20} aria-hidden />
          </Link>
        </Button>

        <Button asChild variant="ghost" size="icon" className="relative">
          <Link href="/notifications" aria-label={t('notifications', { unread })}>
            <Icon name="bell" size={20} aria-hidden />
            {unread > 0 && (
              <span
                aria-hidden="true"
                data-unread
                className="absolute right-1 top-1 size-2 rounded-full bg-destructive"
              />
            )}
          </Link>
        </Button>

        <Button variant="ghost" size="icon" aria-label={t('chat')}>
          <Icon name="chat" size={20} aria-hidden />
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={t('account')}>
              <Avatar size="sm">
                <AvatarFallback>{initials}</AvatarFallback>
              </Avatar>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {workspaces.length > 1 && (
              <>
                {workspaces.map((workspace) => (
                  <DropdownMenuItem key={workspace.href} asChild>
                    <Link href={workspace.href}>{shell(`workspaces.${workspace.id}`)}</Link>
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
              </>
            )}
            <DropdownMenuItem asChild>
              <Link href="/profile">{t('profile')}</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/settings">{t('settings')}</Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => startTransition(signOut)}>
              {shell('signOut')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}
