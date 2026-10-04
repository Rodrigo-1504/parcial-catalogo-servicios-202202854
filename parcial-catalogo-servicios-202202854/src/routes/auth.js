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

router.post('/logout', (req, res) => {
  res.json({ mensaje: 'Sesión cerrada' });
});

module.exports = router;
