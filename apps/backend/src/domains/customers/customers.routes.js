import { Router } from 'express';
import ApiResponse from '#shared/utils/apiResponse.js';
import AppError from '#shared/utils/AppError.js';
import asyncHandler from '#shared/utils/asyncHandler.js';
import { requireUuidParam } from '#shared/utils/params.js';
import { listCustomers, findCustomerById } from './customers.repository.js';

const router = Router();
const NOT_FOUND = 'Cliente no encontrado';

router.get('/', asyncHandler(async (req, res) => {
    const customers = await listCustomers(req.merchantId);
    ApiResponse.success(res, 200, 'Clientes del comercio', customers);
}));

router.get('/:id', asyncHandler(async (req, res) => {
    const id = requireUuidParam(req.params.id, NOT_FOUND);
    const customer = await findCustomerById(req.merchantId, id);
    if (!customer) throw new AppError(NOT_FOUND, 404, 'NOT_FOUND');
    ApiResponse.success(res, 200, 'Cliente', customer);
}));

export default router;
