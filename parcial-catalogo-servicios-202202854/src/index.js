const app = require('./app');

const PORT = process.env.PORT || process.env.APP_PORT || 3000;
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Servidor en puerto ${PORT}`);
  });
}

module.exports = app;
