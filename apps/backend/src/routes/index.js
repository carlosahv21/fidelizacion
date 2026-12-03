import { Router } from 'express';
import tenantMiddleware from '#shared/middlewares/tenantMiddleware.js';
import customersRoutes from '#domains/customers/customers.routes.js';
import cardsRoutes from '#domains/cards/cards.routes.js';

const router = Router();

// Todo lo que cuelga de aquí es dato de un comercio: primero se fija el comercio.
router.use(tenantMiddleware);

router.use('/customers', customersRoutes);
router.use('/cards', cardsRoutes);

export default router;
