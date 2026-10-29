const App = {
  getToken() { return localStorage.getItem('token'); },
  setToken(t) { localStorage.setItem('token', t); },
  clear() { localStorage.removeItem('token'); localStorage.removeItem('usuario'); },
  getUsuario() { try { return JSON.parse(localStorage.getItem('usuario') || 'null'); } catch { return null; } },
  setUsuario(u) { localStorage.setItem('usuario', JSON.stringify(u)); },

  async api(path, opts = {}) {
    const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
    const token = this.getToken();
    if (token) headers['Authorization'] = 'Bearer ' + token;
    const res = await fetch(path, { ...opts, headers });
    if (res.status === 401) { this.clear(); location.href = '/'; throw new Error('No autorizado'); }
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Error ' + res.status);
    }
    return res.json();
  },

  async login(usuario, contraseña) {
    const r = await this.api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ usuario, contraseña }),
    });
    this.setToken(r.token);
    this.setUsuario(r.usuario || { usuario });
    return r;
  },

  logout() { this.clear(); location.href = '/'; },

  requireAuth() {
    if (!this.getToken()) { location.href = '/'; return false; }
    return true;
  },

  header(titulo) {
    const u = this.getUsuario();
    return `
      <header>
        <strong>${titulo}</strong>
        <nav>
          <a href="/">Portal</a>
          <a href="/faq.html">FAQ</a>
          <a href="/agente.html">Agentes</a>
          <a href="/tablero.html">Tablero</a>
          <span style="margin-left:12px">${u?.usuario || ''}</span>
          <button onclick="App.logout()">Salir</button>
        </nav>
      </header>`;
  },

  badge(estado) {
    const cls = estado === 'cerrado' || estado === 'cancelado' ? 'cerrado' : 'activo';
    return `<span class="badge ${cls}">${estado}</span>`;
  },

  fmtMin(m) {
    if (m === null || m === undefined) return '—';
    if (m < 60) return m + ' min';
    const h = Math.floor(m / 60), min = m % 60;
    if (h < 24) return h + 'h ' + min + 'm';
    const d = Math.floor(h / 24);
    return d + 'd ' + (h % 24) + 'h';
  },
};