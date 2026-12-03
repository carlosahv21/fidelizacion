import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';

import knex from '#config/knex.js';
import ApiResponse from '#shared/utils/apiResponse.js';
import errorHandler from '#shared/middlewares/errorHandler.js';
import { isDevTenantHeaderEnabled } from '#shared/middlewares/tenantMiddleware.js';
import routes from '#routes/index.js';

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

app.use('/api', routes);

app.use((req, res) => {
    ApiResponse.error(res, 404, `Ruta no encontrada: ${req.originalUrl}`, { code: 'ROUTE_NOT_FOUND' });
});

app.use(errorHandler);

app.listen(PORT, () => {
    console.log(`🚀 API en http://localhost:${PORT}`);
    console.log(`Entorno: ${process.env.NODE_ENV || 'development'}`);
    if (isDevTenantHeaderEnabled()) {
        console.log('⚠️  Header X-Merchant-Id habilitado (solo desarrollo, lo reemplaza FID-11)');
    }
});
