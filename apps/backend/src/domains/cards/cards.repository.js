import { scoped } from '#shared/db/scoped.js';

// La tarjeta se filtra por comercio y los joins se atan además por merchant_id;
// las FKs compuestas ya garantizan que cliente y programa son del mismo comercio.
const baseQuery = (merchantId) =>
    scoped('cards as c', merchantId)
        .join('customers as cu', function joinCustomer() {
            this.on('cu.id', 'c.customer_id').andOn('cu.merchant_id', 'c.merchant_id');
        })
        .join('loyalty_programs as p', function joinProgram() {
            this.on('p.id', 'c.program_id').andOn('p.merchant_id', 'c.merchant_id');
        })
        .select(
            'c.id',
            'c.current_stamps',
            'c.rewards_redeemed',
            'c.status',
            'c.created_at',
            'cu.id as customer_id',
            'cu.name as customer_name',
            'p.id as program_id',
            'p.name as program_name',
            'p.stamps_required',
            'p.reward_description'
        );

export function listCards(merchantId) {
    return baseQuery(merchantId).orderBy('c.created_at', 'desc');
}

export function findCardById(merchantId, id) {
    return baseQuery(merchantId).where('c.id', id).first();
}
