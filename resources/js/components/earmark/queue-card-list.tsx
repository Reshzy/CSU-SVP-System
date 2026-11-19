import { Link, router } from '@inertiajs/react';
import { Search } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { TableQueryFilters } from '@/components/data-table';
import { PaginationNav } from '@/components/pagination-nav';
import { Input } from '@/components/ui/input';
import type { Paginated } from '@/types';

export type QueueCard = {
    id: number;
    href: string;
    title: string;
    meta: ReactNode;
    amount: string;
    detail?: string | null;
};

type Props = {
    visitUrl: string;
    filters: TableQueryFilters;
    paginated: Paginated<unknown>;
    cards: QueueCard[];
    searchPlaceholder: string;
    emptyMessage: string;
};

/**
 * Phone-width (< 768 px) version of an earmark queue tab: search, stacked cards and pagination.
 */
export function QueueCardList({
    visitUrl,
    filters,
    paginated,
    cards,
    searchPlaceholder,
    emptyMessage,
}: Props) {
    const [search, setSearch] = useState(filters.search ?? '');
    const timer = useRef<number | undefined>(undefined);

    useEffect(() => () => window.clearTimeout(timer.current), []);

    function onSearch(value: string): void {
        setSearch(value);
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => {
            const query = Object.fromEntries(
                Object.entries({
                    ...filters,
                    search: value,
                    page: null,
                }).filter(
                    ([, entry]) =>
                        entry !== null && entry !== '' && entry !== undefined,
                ),
            );

            router.get(visitUrl, query, {
                preserveState: true,
                preserveScroll: true,
                replace: true,
            });
        }, 300);
    }

    return (
        <div className="flex flex-col gap-3 md:hidden">
            <div className="relative">
                <Search
                    aria-hidden="true"
                    className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2"
                />
                <Input
                    type="search"
                    aria-label="Search"
                    placeholder={searchPlaceholder}
                    className="pl-9"
                    value={search}
                    onChange={(event) => onSearch(event.target.value)}
                />
            </div>

            {cards.length === 0 ? (
                <p className="text-muted-foreground rounded-xl border p-6 text-center text-sm">
                    {emptyMessage}
                </p>
            ) : (
                <ul className="flex flex-col gap-2">
                    {cards.map((card) => (
                        <li key={card.id}>
                            <Link
                                href={card.href}
                                className="hover:border-primary/40 bg-card flex flex-col gap-1.5 rounded-xl border p-4 transition-colors"
                            >
                                <span className="flex items-baseline justify-between gap-3">
                                    <span className="text-primary font-medium">
                                        {card.title}
                                    </span>
                                    <span className="tabular-nums">
                                        {card.amount}
                                    </span>
                                </span>
                                <span className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                                    {card.meta}
                                </span>
                                {card.detail && (
                                    <span className="line-clamp-2 text-sm">
                                        {card.detail}
                                    </span>
                                )}
                            </Link>
                        </li>
                    ))}
                </ul>
            )}

            <PaginationNav
                links={paginated.links}
                from={paginated.from}
                to={paginated.to}
                total={paginated.total}
            />
        </div>
    );
}
