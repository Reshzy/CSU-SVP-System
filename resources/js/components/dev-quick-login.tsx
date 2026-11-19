import { router } from '@inertiajs/react';
import { Search, Zap } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { store as quickLogin } from '@/actions/App/Http/Controllers/Auth/DevLoginController';
import {
    Avatar,
    AvatarFallback,
    AvatarImage,
} from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
} from '@/components/ui/sheet';
import { Spinner } from '@/components/ui/spinner';
import { useInitials } from '@/hooks/use-initials';
import { cn } from '@/lib/utils';

export type QuickLoginUser = {
    id: number;
    name: string;
    email: string;
    role: string;
    department: string | null;
    avatar: string;
};

const ALL_ROLES = '__all__';

function groupByRole(users: QuickLoginUser[]): [string, QuickLoginUser[]][] {
    const groups = new Map<string, QuickLoginUser[]>();

    for (const user of users) {
        const group = groups.get(user.role) ?? [];
        group.push(user);
        groups.set(user.role, group);
    }

    return [...groups.entries()];
}

function matchesQuery(user: QuickLoginUser, query: string): boolean {
    if (query === '') {
        return true;
    }

    return [user.name, user.email, user.role, user.department ?? '']
        .join(' ')
        .toLowerCase()
        .includes(query);
}

/**
 * Local-only account switcher: a floating launcher (also Ctrl/Cmd+K) that opens a
 * full-height, searchable list of seeded accounts.
 */
export default function DevQuickLogin({ users }: { users: QuickLoginUser[] }) {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [role, setRole] = useState(ALL_ROLES);
    const [activeIndex, setActiveIndex] = useState(0);
    const [pendingUserId, setPendingUserId] = useState<number | null>(null);
    const listRef = useRef<HTMLDivElement>(null);
    const getInitials = useInitials();

    const roleCounts = useMemo(
        () =>
            groupByRole(users).map(
                ([name, accounts]) => [name, accounts.length] as const,
            ),
        [users],
    );

    const filteredUsers = useMemo(() => {
        const normalizedQuery = query.trim().toLowerCase();

        return users.filter(
            (user) =>
                (role === ALL_ROLES || user.role === role) &&
                matchesQuery(user, normalizedQuery),
        );
    }, [users, query, role]);

    const groups = useMemo(() => groupByRole(filteredUsers), [filteredUsers]);

    useEffect(() => {
        const handleShortcut = (event: globalThis.KeyboardEvent): void => {
            if (
                (event.ctrlKey || event.metaKey) &&
                event.key.toLowerCase() === 'k'
            ) {
                event.preventDefault();
                setOpen((isOpen) => !isOpen);
            }
        };

        window.addEventListener('keydown', handleShortcut);

        return () => window.removeEventListener('keydown', handleShortcut);
    }, []);

    useEffect(() => {
        setActiveIndex(0);
    }, [query, role]);

    useEffect(() => {
        listRef.current
            ?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`)
            ?.scrollIntoView({ block: 'nearest' });
    }, [activeIndex]);

    const loginAs = (user: QuickLoginUser): void => {
        if (pendingUserId !== null) {
            return;
        }

        router.post(
            quickLogin.url(user),
            {},
            {
                onStart: () => setPendingUserId(user.id),
                onFinish: () => setPendingUserId(null),
            },
        );
    };

    const handleSearchKeyDown = (
        event: KeyboardEvent<HTMLInputElement>,
    ): void => {
        if (filteredUsers.length === 0) {
            return;
        }

        if (event.key === 'ArrowDown') {
            event.preventDefault();
            setActiveIndex((index) =>
                Math.min(index + 1, filteredUsers.length - 1),
            );
        } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            setActiveIndex((index) => Math.max(index - 1, 0));
        } else if (event.key === 'Enter') {
            event.preventDefault();
            loginAs(filteredUsers[activeIndex] ?? filteredUsers[0]);
        }
    };

    let flatIndex = -1;

    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                className="bg-foreground text-background focus-ring fixed right-4 bottom-4 z-40 flex items-center gap-2 rounded-full py-2.5 pr-3 pl-4 text-sm font-medium shadow-lg shadow-zinc-950/20 transition-transform hover:-translate-y-0.5"
            >
                <Zap className="size-4" />
                Dev login
                <kbd className="bg-background/15 rounded-md px-1.5 py-0.5 font-mono text-[10px] tracking-wide">
                    Ctrl K
                </kbd>
            </button>

            <Sheet open={open} onOpenChange={setOpen}>
                <SheetContent
                    side="right"
                    className="w-full gap-0 p-0 sm:max-w-md"
                >
                    <SheetHeader className="gap-1 border-b pr-14">
                        <SheetTitle className="flex items-center gap-2">
                            <Zap className="size-4" />
                            Dev quick login
                        </SheetTitle>
                        <SheetDescription>
                            {users.length} accounts · seeded password{' '}
                            <span className="text-foreground font-mono">
                                password123
                            </span>
                            <span className="mt-1 block text-xs">
                                <kbd className="font-mono">↑↓</kbd> move ·{' '}
                                <kbd className="font-mono">Enter</kbd> sign in ·{' '}
                                <kbd className="font-mono">Ctrl K</kbd> toggle
                            </span>
                        </SheetDescription>
                    </SheetHeader>

                    <div className="space-y-3 border-b p-4">
                        <div className="relative">
                            <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
                            <Input
                                autoFocus
                                value={query}
                                onChange={(event) =>
                                    setQuery(event.target.value)
                                }
                                onKeyDown={handleSearchKeyDown}
                                placeholder="Search name, email, role, office…"
                                className="pl-9"
                                aria-label="Search accounts"
                            />
                        </div>

                        <div className="-mx-4 flex [scrollbar-width:thin] gap-1.5 overflow-x-auto px-4 pb-1">
                            <RoleChip
                                label="All"
                                count={users.length}
                                active={role === ALL_ROLES}
                                onClick={() => setRole(ALL_ROLES)}
                            />
                            {roleCounts.map(([name, count]) => (
                                <RoleChip
                                    key={name}
                                    label={name}
                                    count={count}
                                    active={role === name}
                                    onClick={() => setRole(name)}
                                />
                            ))}
                        </div>
                    </div>

                    <div ref={listRef} className="flex-1 overflow-y-auto pb-4">
                        {groups.length === 0 && (
                            <p className="text-muted-foreground p-8 text-center text-sm">
                                No accounts match “{query}”.
                            </p>
                        )}

                        {groups.map(([groupRole, accounts]) => (
                            <section key={groupRole}>
                                <h3 className="bg-card/95 text-muted-foreground sticky top-0 z-10 flex items-center justify-between border-b px-4 py-2 text-xs font-medium backdrop-blur">
                                    {groupRole}
                                    <span className="font-mono">
                                        {accounts.length}
                                    </span>
                                </h3>

                                <ul className="px-2 pt-1">
                                    {accounts.map((user) => {
                                        flatIndex += 1;
                                        const index = flatIndex;
                                        const isActive = index === activeIndex;
                                        const isPending =
                                            pendingUserId === user.id;

                                        return (
                                            <li key={user.id}>
                                                <button
                                                    type="button"
                                                    data-index={index}
                                                    disabled={
                                                        pendingUserId !== null
                                                    }
                                                    onClick={() =>
                                                        loginAs(user)
                                                    }
                                                    onMouseMove={() =>
                                                        setActiveIndex(index)
                                                    }
                                                    className={cn(
                                                        'flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left transition-colors disabled:cursor-wait disabled:opacity-60',
                                                        isActive &&
                                                            'bg-accent text-accent-foreground',
                                                    )}
                                                >
                                                    <Avatar className="size-9">
                                                        <AvatarImage
                                                            src={user.avatar}
                                                            alt=""
                                                            loading="lazy"
                                                        />
                                                        <AvatarFallback className="text-xs">
                                                            {getInitials(
                                                                user.name,
                                                            )}
                                                        </AvatarFallback>
                                                    </Avatar>
                                                    <span className="flex min-w-0 flex-1 flex-col">
                                                        <span className="truncate text-sm font-medium">
                                                            {user.name}
                                                        </span>
                                                        <span className="text-muted-foreground truncate text-xs">
                                                            {user.email}
                                                        </span>
                                                    </span>
                                                    {isPending ? (
                                                        <Spinner />
                                                    ) : (
                                                        user.department && (
                                                            <Badge variant="secondary">
                                                                {
                                                                    user.department
                                                                }
                                                            </Badge>
                                                        )
                                                    )}
                                                </button>
                                            </li>
                                        );
                                    })}
                                </ul>
                            </section>
                        ))}
                    </div>
                </SheetContent>
            </Sheet>
        </>
    );
}

function RoleChip({
    label,
    count,
    active,
    onClick,
}: {
    label: string;
    count: number;
    active: boolean;
    onClick: () => void;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            aria-pressed={active}
            className={cn(
                'focus-ring shrink-0 rounded-full border px-2.5 py-1 text-xs whitespace-nowrap transition-colors',
                active
                    ? 'bg-foreground text-background border-foreground'
                    : 'text-muted-foreground hover:bg-accent hover:text-foreground',
            )}
        >
            {label}
            <span className="ml-1.5 font-mono opacity-70">{count}</span>
        </button>
    );
}
