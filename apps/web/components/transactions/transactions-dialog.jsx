'use client';

import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { cardsApi } from '@/lib/api';
import { Alert } from '@/components/ui/alert';
import { DataTable, Pager, useTableParams } from '@/components/ui/data-table';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { transactionColumns, transactionMobileRow } from './transaction-columns';

const COLUMNS = transactionColumns({ withCustomer: false });

/** Historial de movimientos de la tarjeta de un cliente (FID-24). */
export function TransactionsDialog({ open, onOpenChange, cardId, customerName }) {
    const { params, toggleSort, setPage, setPageSize } = useTableParams({
        storageKey: 'rebono.customer-transactions.pageSize',
        defaults: { sort: 'created_at', dir: 'desc', pageSize: 10 },
    });
    const [state, setState] = useState({ loading: true, error: null, items: [], total: 0 });

    useEffect(() => {
        if (!open || !cardId) return undefined;
        let alive = true;
        setState((s) => ({ ...s, loading: true, error: null }));
        cardsApi
            .transactions(cardId, params)
            .then((data) => alive && setState({ loading: false, error: null, items: data.items, total: data.total }))
            .catch((err) => alive && setState((s) => ({ ...s, loading: false, error: err.message })));
        return () => {
            alive = false;
        };
    }, [open, cardId, params]);

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[92dvh] gap-0 overflow-y-auto p-0 sm:max-w-3xl">
                <DialogHeader className="border-b px-5 py-4">
                    <DialogTitle>Movimientos</DialogTitle>
                    <DialogDescription>{customerName}</DialogDescription>
                </DialogHeader>
                {state.error && <Alert variant="destructive" className="m-4">{state.error}</Alert>}
                {state.loading && state.items.length === 0 ? (
                    <div className="flex items-center justify-center gap-2 py-12 text-muted-foreground">
                        <Loader2 className="size-5 animate-spin text-accent" aria-hidden /> Cargando…
                    </div>
                ) : (
                    <>
                        <DataTable
                            columns={COLUMNS}
                            rows={state.items}
                            sort={params.sort}
                            dir={params.dir}
                            onSort={toggleSort}
                            loading={state.loading}
                            emptyText="Este cliente aún no tiene movimientos."
                            renderMobileRow={(t) => transactionMobileRow(t, { withCustomer: false })}
                        />
                        {state.total > 0 && (
                            <Pager page={params.page} pageSize={params.pageSize} total={state.total} onPage={setPage} onPageSize={setPageSize} loading={state.loading} />
                        )}
                    </>
                )}
            </DialogContent>
        </Dialog>
    );
}
