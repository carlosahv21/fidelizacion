import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';

import knex from '#config/knex.js';
import ApiResponse from '#shared/utils/apiResponse.js';
import errorHandler from '#shared/middlewares/errorHandler.js';
import { assertSessionConfig } from '#config/session.js';
import routes from '#routes/index.js';
import { STORAGE_DIR } from '#services/storage/fileStorage.js';
import authRoutes from '#domains/auth/auth.routes.js';
import accountRoutes from '#domains/account/account.routes.js';
import publicRoutes from '#domains/public/public.routes.js';
import adminRoutes from '#domains/admin/admin.routes.js';
import { authenticate, requirePasswordChanged, requireRole } from '#shared/middlewares/authMiddleware.js';
import { ROLES } from '@rebono/shared';
import { startRewardJobs } from '#services/rewards/rewardJobs.js';
import { startWalletSyncJob } from '#services/googleWallet/walletSyncJob.js';
import { startNotificationJobs } from '#services/notifications/notificationJobs.js';

// Sin JWT_SECRET no se arranca: las sesiones no serían seguras.
try {
    assertSessionConfig();
} catch (err) {
    console.error(`\n❌ ${err.message}\n`);
    process.exit(1);
}

const app = express();
const PORT = process.env.PORT || 4000;

app.set('trust proxy', 1);

// CORS: orígenes explícitos, nunca "*". CORS_ORIGIN agrega más separados por coma.
const corsOrigins = [
    ...new Set([
        'http://localhost:3000',
        ...(process.env.CORS_ORIGIN || '').split(',').map((o) => o.trim()).filter(Boolean),
    ]),
];

app.use(morgan('dev'));
app.use(cors({ origin: corsOrigins, credentials: true }));
app.use(helmet());
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());

// Logos subidos (FID-12). La web vive en otro origen, por eso cross-origin.
app.use(
    '/storage/logos',
    helmet.crossOriginResourcePolicy({ policy: 'cross-origin' }),
    express.static(`${STORAGE_DIR}/logos`, { maxAge: '7d', index: false })
);

// Salud: confirma que el proceso responde y que la base está conectada.
app.get('/api/health', async (req, res) => {
    try {
        await knex.raw('SELECT 1');
        ApiResponse.success(res, 200, 'OK', { db_status: 'ok', uptime: process.uptime() });
    } catch (error) {
        console.error('Fallo la conexión a la base:', error.message);
        ApiResponse.error(res, 503, 'Base de datos no disponible', { code: 'DB_UNAVAILABLE' });
    }
});

app.use('/api/auth', authRoutes);
app.use('/api/account', accountRoutes);
app.use('/api/public', publicRoutes);
// FID-35: panel de superadministrador. Va antes de /api, que exige un usuario de comercio.
app.use('/api/admin', authenticate, requirePasswordChanged, requireRole(ROLES.SUPERADMIN), adminRoutes);
app.use('/api', routes);

app.use((req, res) => {
    ApiResponse.error(res, 404, `Ruta no encontrada: ${req.originalUrl}`, { code: 'ROUTE_NOT_FOUND' });
});

app.use(errorHandler);

app.listen(PORT, () => {
    console.log(`🚀 API en http://localhost:${PORT}`);
    console.log(`Entorno: ${process.env.NODE_ENV || 'development'}`);
    startRewardJobs();
    startWalletSyncJob();
    startNotificationJobs();
});
