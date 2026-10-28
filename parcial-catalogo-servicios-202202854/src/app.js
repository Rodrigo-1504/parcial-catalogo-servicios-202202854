const express = require('express');
const authMiddleware = require('./middleware/auth');
const authRoutes = require('./routes/auth');
const orgRoutes = require('./routes/organization');
const serviciosRoutes = require('./routes/servicios');

const app = express();
app.use(express.json());
app.use('/auth', authRoutes);

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.get('/me', authMiddleware, (req, res) => {
  res.json({ user: req.user });
});

app.use('/admin', orgRoutes);
app.use('/', serviciosRoutes);

app.use((req, res) => {
  res.status(404).json({ error: 'Recurso no encontrado' });
});

app.use(require('./routes/cmdb'));

app.use((err, req, res, next) => {
  console.error('Error:', err);
  res.status(500).json({ error: 'Error interno del servidor' });
});

module.exports = app;