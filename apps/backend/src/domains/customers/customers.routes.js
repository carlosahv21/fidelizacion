import { Router } from 'express';
import ApiResponse from '#shared/utils/apiResponse.js';
import asyncHandler from '#shared/utils/asyncHandler.js';
import { requireUuidParam } from '#shared/utils/params.js';
import { validateBody } from '#shared/middlewares/validate.js';
import { requireRole } from '#shared/middlewares/authMiddleware.js';
import {
    CUSTOMER_FILTERS,
    CUSTOMER_PAGE_SIZES,
    CUSTOMER_SORTS,
    DEFAULT_CUSTOMER_PAGE_SIZE,
    ROLES,
    customerCreateSchema,
    customerUpdateSchema,
} from '@rebono/shared';
import { listCustomersPage, setCustomerReminders } from './customers.repository.js';
import AppError from '#shared/utils/AppError.js';
import {
    createCustomer,
    editCustomer,
    getTrash,
    purgeCustomer,
    restoreFromTrash,
    toCustomerPayload,
    trashCustomer,
} from './customers.service.js';

// Montado en /api/customers. Ver, crear y editar: dueño y empleado. Papelera: solo dueño.
const router = Router();
const ownerOnly = requireRole(ROLES.OWNER);
const customerId = (req) => requireUuidParam(req.params.id, 'Cliente no encontrado');

const pick = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback);
const positiveInt = (value, fallback) => {
    const n = Number.parseInt(value, 10);
    return Number.isInteger(n) && n > 0 ? n : fallback;
};

// Lista paginada: ?q=&filter=all|ready|new_month&sort=name|stamps|last_stamp|created_at&dir=asc|desc&page=1&pageSize=10|25|50
router.get('/', asyncHandler(async (req, res) => {
    const params = {
        q: typeof req.query.q === 'string' ? req.query.q.slice(0, 60) : '',
        filter: pick(req.query.filter, CUSTOMER_FILTERS, 'all'),
        sort: pick(req.query.sort, CUSTOMER_SORTS, 'created_at'),
        dir: req.query.dir === 'asc' ? 'asc' : 'desc',
        page: positiveInt(req.query.page, 1),
        pageSize: pick(Number(req.query.pageSize), CUSTOMER_PAGE_SIZES, DEFAULT_CUSTOMER_PAGE_SIZE),
    };

    const { rows, total } = await listCustomersPage(req.merchantId, params);
    ApiResponse.success(res, 200, 'Clientes del comercio', {
        items: rows.map(toCustomerPayload),
        total,
        page: params.page,
        pageSize: params.pageSize,
    });
}));

router.post('/', validateBody(customerCreateSchema), asyncHandler(async (req, res) => {
    ApiResponse.success(res, 201, 'Cliente creado', await createCustomer(req.merchantId, req.user.id, req.body));
}));

// ── Papelera (solo dueño). Antes de /:id para que "trash" no se lea como id.
// ?q=&sort=name|stamps|deleted_at&dir=asc|desc&page=1&pageSize=10|25|50
router.get('/trash', ownerOnly, asyncHandler(async (req, res) => {
    const params = {
        q: typeof req.query.q === 'string' ? req.query.q.slice(0, 60) : '',
        sort: pick(req.query.sort, ['name', 'stamps', 'deleted_at'], 'deleted_at'),
        dir: req.query.dir === 'asc' ? 'asc' : 'desc',
        page: positiveInt(req.query.page, 1),
        pageSize: pick(Number(req.query.pageSize), CUSTOMER_PAGE_SIZES, DEFAULT_CUSTOMER_PAGE_SIZE),
    };
    ApiResponse.success(res, 200, 'Papelera', await getTrash(req.merchantId, params));
}));

router.patch('/:id', validateBody(customerUpdateSchema), asyncHandler(async (req, res) => {
    ApiResponse.success(res, 200, 'Cliente actualizado', await editCustomer(req.merchantId, customerId(req), req.body));
}));

// FID-30: { enabled: false } = el cliente pidió no recibir recordatorios.
router.patch('/:id/reminders', asyncHandler(async (req, res) => {
    if (typeof req.body?.enabled !== 'boolean') throw new AppError('Indica si recibe recordatorios', 400, 'INVALID_BODY');
    const updated = await setCustomerReminders(req.merchantId, customerId(req), req.body.enabled);
    if (!updated) throw new AppError('Cliente no encontrado', 404, 'NOT_FOUND');
    ApiResponse.success(res, 200, req.body.enabled ? 'Volverá a recibir recordatorios' : 'Ya no recibirá recordatorios', { noReminders: !req.body.enabled });
}));

router.delete('/:id', ownerOnly, asyncHandler(async (req, res) => {
    ApiResponse.success(res, 200, 'Cliente movido a la papelera', await trashCustomer(req.merchantId, customerId(req), req.user.id));
}));

router.post('/:id/restore', ownerOnly, asyncHandler(async (req, res) => {
    ApiResponse.success(res, 200, 'Cliente restaurado', await restoreFromTrash(req.merchantId, customerId(req)));
}));

router.delete('/:id/permanent', ownerOnly, asyncHandler(async (req, res) => {
    ApiResponse.success(res, 200, 'Cliente eliminado definitivamente', await purgeCustomer(req.merchantId, customerId(req)));
}));

export default router;
