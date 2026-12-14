// Shared by every page: who is logged in, and a small helper for talking to the server.
(() => {
  const BASE = (window.BRAINBLITZ_API || '').replace(/\/+$/, '');
  const T = 'brainblitz-token', U = 'brainblitz-user';
  const read = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const write = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} };

  async function api(path, {method = 'GET', body, raw} = {}) {
    if (!BASE) throw Object.assign(new Error('Accounts need the online game. Start it with “Start BrainBlitz”.'), {status: 0});
    const headers = {};
    if (body) headers['Content-Type'] = 'application/json';
    if (read(T)) headers.Authorization = `Bearer ${read(T)}`;
    let res;
    try { res = await fetch(BASE + path, {method, headers, body: body && JSON.stringify(body)}); }
    catch (e) { throw Object.assign(new Error('Can’t reach the game. Check your connection.'), {status: 0}); }
    if (raw && res.ok) return res;
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const d = data.detail;
      throw Object.assign(new Error(Array.isArray(d) ? d[0].msg.replace(/^Value error, /, '') : d || 'Something went wrong.'), {status: res.status});
    }
    return data;
  }
  const BB = window.BB = {
    online: !!BASE, api,
    token: () => read(T),
    user: () => { try { return JSON.parse(read(U)); } catch (e) { return null; } },
    home: role => role === 'student' ? 'student.html' : 'discover.html',
    save(login) { write(T, login.access_token); write(U, JSON.stringify({name: login.name, role: login.role, email: login.email, coins: login.coins, skin: login.skin})); },
    logout() { write(T, null); write(U, null); try { sessionStorage.removeItem(T); } catch (e) {} },
    // Confirms the saved login with the server (and picks up the role). Returns the user, or null if logged out.
    async check() {
      if (!read(T)) return null;
      try { const me = await api('/me'); write(U, JSON.stringify({name: me.name, role: me.role, email: me.email, coins: me.coins, skin: me.skin})); return BB.user(); }
      catch (e) { if (e.status === 401) BB.logout(); return e.status === 401 ? null : BB.user(); }
    },
    // Sends people to the right page for their role. Pass the role the page is meant for.
    async require(role) {
      const user = await BB.check();
      if (!user) { location.replace(`login.html?next=${encodeURIComponent(location.pathname.split('/').pop())}`); return null; }
      if (user.role !== role) { location.replace(BB.home(user.role)); return null; }
      return user;
    }
  };
  // Landing page menu: "Log in" or "My home"
  document.addEventListener('DOMContentLoaded', () => {
    const links = document.getElementById('links');
    if (!links || !BB.online) return;
    const user = BB.user();
    const li = document.createElement('li');
    const a = Object.assign(document.createElement('a'), user ? {href: BB.home(user.role), textContent: `${user.role === 'student' ? '🎒' : '🧑‍🏫'} ${user.name}`} : {href: 'login.html', textContent: 'Log in'});
    li.append(a); links.append(li);
    if (user) { const shop = document.createElement('li'); shop.append(Object.assign(document.createElement('a'), {href: 'shop.html', textContent: '🛍️ Shop'})); links.append(shop); }
  });
})();
