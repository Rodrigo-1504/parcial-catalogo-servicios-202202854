const express = require('express');
const authService = require('../services/authService');

const router = express.Router();

router.post('/login', async (req, res) => {
  try {
    const { usuario, email, contraseña } = req.body;
    const loginOrEmail = usuario || email;

    if (!loginOrEmail || !contraseña) {
      return res.status(400).json({ error: 'Usuario/email y contraseña requeridos' });
    }

    const result = await authService.login(loginOrEmail, contraseña);
    
    if (result.error) {
      return res.status(result.status).json({ error: result.error });
    }

    res.json({ token: result.token, expiresIn: result.expiresIn });
  } catch (err) {
    console.error('Error en login:', err);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

router.post('/logout', async (req, res) => {
  const authorization = req.headers.authorization || '';
  if (!authorization.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No autorizado' });
  }
  try {
    const revoked = await authService.logout(authorization.slice(7));
    if (!revoked) return res.status(401).json({ error: 'Sesión inválida o ya cerrada' });
    return res.json({ mensaje: 'Sesión cerrada' });
  } catch (err) {
    console.error('Error en logout:', err);
    return res.status(500).json({ error: 'Error interno del servidor' });
  }
});

module.exports = router;
