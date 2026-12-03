import { scoped } from '#shared/db/scoped.js';

const COLUMNS = ['id', 'name', 'phone', 'birth_date', 'created_at'];

export function listCustomers(merchantId) {
    return scoped('customers', merchantId).select(COLUMNS).orderBy('created_at', 'desc');
}

export function findCustomerById(merchantId, id) {
    return scoped('customers', merchantId).where({ id }).first(COLUMNS);
}
