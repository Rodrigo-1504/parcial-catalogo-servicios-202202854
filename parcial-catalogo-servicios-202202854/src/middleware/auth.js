const authService = require('../services/authService');

async function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No autorizado' });
  }

  const token = authHeader.substring(7);
  const decoded = authService.verifyToken(token);

  if (!decoded) {
    return res.status(401).json({ error: 'Token inválido o expirado' });
  }

  try {
    if (!await authService.isSessionValid(token, decoded.id)) {
      return res.status(401).json({ error: 'Sesión inválida, revocada o usuario inactivo' });
    }
    req.user = decoded;
    next();
  } catch (err) {
    next(err);
  }
}

module.exports = authMiddleware;
