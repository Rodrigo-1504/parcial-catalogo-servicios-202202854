const express = require('express');
const authMiddleware = require('./middleware/auth');
const authRoutes = require('./routes/auth');
const orgRoutes = require('./routes/organization');
const serviciosRoutes = require('./routes/servicios');
const path = require('path');

const app = express();
app.use(express.json());

app.use(express.static(path.join(__dirname, '..', 'public')));

app.use('/auth', authRoutes);

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.get('/me', authMiddleware, (req, res) => {
  res.json({ user: req.user });
});

app.use('/admin', orgRoutes);
app.use('/', serviciosRoutes);
app.use(require('./routes/cmdb'));
app.use(require('./routes/colas'));
app.use(require('./routes/tickets'));
app.use(require('./routes/eventos'));
app.use(require('./routes/incidentes'));
app.use(require('./routes/notificaciones'));
app.use(require('./routes/indicadores'));
app.use(require('./routes/faq'));
app.use(require('./routes/pausas'));

app.use((req, res) => {
  res.status(404).json({ error: 'Recurso no encontrado' });
});

app.use((err, req, res, next) => {
  const status = err.status || err.statusCode || 500;
  const message = err.message || 'Error interno del servidor';
  if (status >= 500) {
    console.error('Error:', err);
  }
  res.status(status).json({ error: message });
});

module.exports = app;