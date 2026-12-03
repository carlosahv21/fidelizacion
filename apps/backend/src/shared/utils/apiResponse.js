/**
 * Formato estándar de respuesta del API:
 *   éxito → { success: true, message, data }
 *   error → { success: false, message, code?, data?, error? }
 */
class ApiResponse {
    static success(res, status = 200, message = 'OK', data = {}) {
        return res.status(status).json({ success: true, message, data });
    }

    static error(res, status = 500, message = 'Error interno del servidor', { code = null, data = null, error = null } = {}) {
        const body = { success: false, message };
        if (code) body.code = code;
        if (data) body.data = data;
        if (error) body.error = error;
        return res.status(status).json(body);
    }
}

export default ApiResponse;
