'use client'

import Link from 'next/link'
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

/**
 * The 64px application header: a centred search field, a cluster of
 * notification icons, and an account menu.
 */
export function AppHeader() {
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
            aria-label="Search Olive"
            placeholder="Start typing for search"
            className="bg-muted pl-10"
          />
        </div>
      </form>

      <div className="absolute right-6 top-1/2 flex -translate-y-1/2 items-center gap-2">
        <Sheet>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Search" className="md:hidden">
              <Icon name="search" size={20} aria-hidden />
            </Button>
          </SheetTrigger>
          <SheetContent side="top">
            <SheetTitle>Search Olive</SheetTitle>
            <div className="relative flex items-center">
              <Icon
                name="search"
                size={18}
                className="pointer-events-none absolute left-4 text-primary"
              />
              <Input
                type="search"
                aria-label="Search Olive"
                placeholder="Start typing for search"
                className="bg-muted pl-10"
              />
            </div>
          </SheetContent>
        </Sheet>

        <Button variant="ghost" size="icon" aria-label="Messages, 25 unread" className="relative">
          <Icon name="mail" size={20} aria-hidden />
          <span
            aria-hidden="true"
            className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground"
          >
            25
          </span>
        </Button>

        <Button
          variant="ghost"
          size="icon"
          aria-label="Notifications, unread items"
          className="relative"
        >
          <Icon name="bell" size={20} aria-hidden />
          <span
            aria-hidden="true"
            className="absolute right-1 top-1 size-2 rounded-full bg-destructive"
          />
        </Button>

        <Button variant="ghost" size="icon" aria-label="Chat">
          <Icon name="chat" size={20} aria-hidden />
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Account">
              <Avatar size="sm">
                <AvatarFallback>DL</AvatarFallback>
              </Avatar>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem asChild>
              <Link href="/profile">Profile</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/settings">Settings</Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {/* No auth in this codebase yet — there is nothing to sign out
                of. SidebarRail's own sign-out button is the same kind of
                placeholder; a fake handler here would be worse than none. */}
            <DropdownMenuItem>Sign out</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}
