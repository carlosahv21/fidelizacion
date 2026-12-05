import { Router } from 'express';
import {
    authenticate,
    requireMerchant,
    requirePasswordChanged,
    requireRole,
} from '#shared/middlewares/authMiddleware.js';
import { ROLES } from '@rebono/shared';
import customersRoutes from '#domains/customers/customers.routes.js';
import cardsRoutes from '#domains/cards/cards.routes.js';
import merchantRoutes from '#domains/merchants/merchant.routes.js';
import teamRoutes from '#domains/team/team.routes.js';
import programRoutes from '#domains/programs/program.routes.js';
import transactionsRoutes from '#domains/transactions/transactions.routes.js';
import dashboardRoutes from '#domains/dashboard/dashboard.routes.js';
import alertsRoutes from '#domains/alerts/alerts.routes.js';
import walletSyncRoutes from '#domains/walletSync/walletSync.routes.js';
import reactivationRoutes from '#domains/reactivation/reactivation.routes.js';
import notificationsRoutes from '#domains/notifications/notifications.routes.js';

const router = Router();

// Todo lo que cuelga de aquí es dato de un comercio: exige sesión de un usuario
// del comercio (dueño o empleado). El comercio sale de la sesión (req.merchantId).
router.use(authenticate, requirePasswordChanged, requireMerchant, requireRole(ROLES.OWNER, ROLES.STAFF));

router.use('/customers', customersRoutes);
router.use('/cards', cardsRoutes);
router.use('/merchant', merchantRoutes);
router.use('/team', requireRole(ROLES.OWNER), teamRoutes);
router.use('/programs', programRoutes);
router.use('/transactions', requireRole(ROLES.OWNER), transactionsRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/alerts', requireRole(ROLES.OWNER), alertsRoutes);
router.use('/wallet-sync', requireRole(ROLES.OWNER), walletSyncRoutes);
router.use('/reactivation', requireRole(ROLES.OWNER), reactivationRoutes);
router.use('/notifications', notificationsRoutes);

export default router;
