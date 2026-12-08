/* Ceylon Volt Distributor — customer site script.
   1. Refreshes prices and stock live from the POS (the page itself was built a few hours ago).
   2. Basket kept in this browser (localStorage), count in the header.
   3. Products page: search box and category chips.
   4. Order page: edit quantities, send the order to the POS (Web orders) or on WhatsApp. */
(function () {
  const CV = window.CV || { p: {} }, $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const money = n => 'Rs ' + Number(n || 0).toLocaleString('en-LK', { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 });
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const KEY = 'cv_basket';
  const get = () => { try { const b = JSON.parse(localStorage.getItem(KEY) || '{}'); return b && typeof b === 'object' ? b : {}; } catch (e) { return {}; } };
  const set = b => { try { localStorage.setItem(KEY, JSON.stringify(b)); } catch (e) {} count(); };
  function count(pop) {
    const n = Object.values(get()).reduce((a, q) => a + (Number(q) || 0), 0), el = $('#bc');
    if (!el) return; el.textContent = n; el.hidden = !n;
    if (pop) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
  }
  // Talk to whichever POS database is live; a server that is not live answers 'MOVED' and names the other one.
  try { const u = localStorage.getItem('cv_api'); if (u && CV.apis && Object.values(CV.apis).indexOf(u) > -1) CV.api = u; } catch (e) {}
  function call(action, payload, again) {
    return fetch(CV.api, { method: 'POST', body: JSON.stringify({ action: action, payload: payload }) }).then(r => r.json()).then(j => {
      if (j && j.error === 'MOVED' && j.data && CV.apis && CV.apis[j.data.to] && !again) { CV.api = CV.apis[j.data.to]; try { localStorage.setItem('cv_api', CV.api); } catch (e) {} return call(action, payload, true); }
      return j;
    });
  }
  const STOCK = { in: ['in', 'In stock'], low: ['low', 'Few left'], out: ['out', 'Out of stock'] };

  // ---- 1. live prices and stock ----
  function paint() {
    $$('.prod').forEach(card => {
      const p = CV.p[card.dataset.id], btn = $('.addb', card);
      if (!p) { card.classList.add('gone'); if (btn) { btn.disabled = true; btn.textContent = 'Not available'; } return; }
      const pr = $('.price', card); if (pr) pr.textContent = money(p.pr);
      const st = $('.st', card), s = STOCK[p.st] || STOCK.in; if (st) { st.className = 'st ' + s[0]; st.textContent = s[1]; }
      if (btn && !btn.classList.contains('ok')) { btn.disabled = p.st === 'out'; btn.textContent = p.st === 'out' ? 'Out of stock' : 'Add to order'; }
    });
    if ($('#lines')) drawOrder();
  }
  function live() {
    if (!CV.api) return;
    call('getPublicCatalog', {}).then(j => {
        if (!j || !j.success) return;
        const np = {}; j.data.products.forEach(x => { np[x.id] = { n: (CV.p[x.id] && CV.p[x.id].n) || x.name, s: x.sku, pr: x.price, st: x.stock }; });
        CV.p = np; paint();
      }).catch(() => {});
  }

  // ---- 2. add to order ----
  document.addEventListener('click', e => {
    const btn = e.target.closest('.addb'); if (!btn) return;
    const card = btn.closest('.prod'), id = card.dataset.id, qi = $('.qty', card), q = Math.max(1, Math.floor(Number(qi && qi.value) || 1));
    const b = get(); b[id] = (Number(b[id]) || 0) + q; set(b); count(true);
    btn.classList.add('ok'); btn.textContent = 'Added ✓ (' + b[id] + ')';
    clearTimeout(btn._t); btn._t = setTimeout(() => { btn.classList.remove('ok'); btn.textContent = 'Add to order'; }, 1600);
    if (qi) qi.value = 1;
  });

  // ---- 3. search + category chips ----
  const q = $('#q');
  function filter() {
    const words = (q ? q.value : '').toLowerCase().split(/\s+/).filter(Boolean), on = $('.chip.on'), cat = on ? on.dataset.f : '';
    let shown = 0;
    $$('.prod').forEach(c => { const ok = (!cat || c.dataset.cat === cat) && words.every(w => c.dataset.q.indexOf(w) > -1); c.hidden = !ok; if (ok) shown++; });
    $$('.catsec').forEach(s => { s.hidden = !$$('.prod', s).some(c => !c.hidden); });
    const none = $('#none'); if (none) none.hidden = shown > 0;
  }
  if (q) q.addEventListener('input', filter);
  $$('.chip').forEach(ch => ch.addEventListener('click', () => { $$('.chip').forEach(x => x.classList.toggle('on', x === ch)); filter(); }));
  if (location.hash && $('.chips')) { const s = $(location.hash); if (s && s.dataset.cat !== undefined) { const ch = $('.chip[data-f="' + s.dataset.cat + '"]'); if (ch) ch.click(); } }

  // ---- 4. order page ----
  function lines() { const b = get(); return Object.keys(b).map(id => ({ id, qty: Number(b[id]) || 0, p: CV.p[id] })).filter(l => l.qty > 0); }
  function drawOrder() {
    const L = lines(), box = $('#lines'); if (!box) return;
    let tot = 0;
    box.innerHTML = L.length ? L.map(l => {
      const p = l.p; if (!p) return '<div class="line gone"><div><b>An item that is no longer listed</b><small>It will be left out.</small></div><span></span><span></span><button class="rm" type="button" data-rm="' + esc(l.id) + '" aria-label="Remove">×</button></div>';
      const lt = p.pr * l.qty; tot += lt;
      return '<div class="line"><div><b>' + esc(p.n) + '</b><small>' + esc(p.s || '') + ' · ' + money(p.pr) + ' each' + (p.st === 'out' ? ' · <span style="color:var(--bd)">out of stock now</span>' : p.st === 'low' ? ' · few left' : '') + '</small></div>' +
        '<label class="sr" for="lq-' + esc(l.id) + '">Quantity</label><input id="lq-' + esc(l.id) + '" type="number" min="1" step="1" value="' + l.qty + '" data-q="' + esc(l.id) + '" inputmode="numeric">' +
        '<span class="lt">' + money(lt) + '</span><button class="rm" type="button" data-rm="' + esc(l.id) + '" aria-label="Remove ' + esc(p.n) + '">×</button></div>';
    }).join('') : '<div class="empty"><p><b>Your order is empty.</b></p><p><a class="btn" href="/products/">See products & prices</a></p></div>';
    const t = $('#tot'); if (t) t.textContent = money(tot);
    const s = $('#send'); if (s) s.disabled = !L.some(l => l.p);
  }
  const lb = $('#lines');
  if (lb) {
    lb.addEventListener('change', e => { const id = e.target.dataset.q; if (!id) return; const b = get(); b[id] = Math.max(1, Math.floor(Number(e.target.value) || 1)); set(b); drawOrder(); });
    lb.addEventListener('click', e => { const id = e.target.dataset && e.target.dataset.rm; if (!id) return; const b = get(); delete b[id]; set(b); drawOrder(); });
    drawOrder();
  }
  const f = $('#of');
  function form() { const v = k => (f.elements[k] ? f.elements[k].value : '').trim(); return { name: v('name'), phone: v('phone'), shop: v('shop'), address: v('address'), note: v('note'), website: v('website') }; }
  function fail(m) { const e = $('#ferr'); e.textContent = m; e.hidden = !m; }
  function check(d) {
    if (d.name.length < 2) { fail('Please enter your name.'); f.elements.name.focus(); return false; }
    if (!/^(\+?94|0)\d{9}$/.test(d.phone.replace(/[\s-]/g, ''))) { fail('Please enter a valid phone number, e.g. 071 234 5678.'); f.elements.phone.focus(); return false; }
    if (!lines().some(l => l.p)) { fail('Your order is empty.'); return false; }
    fail(''); return true;
  }
  if (f) {
    f.addEventListener('submit', e => {
      e.preventDefault(); const d = form(); if (!check(d)) return;
      const btn = $('#send'); btn.disabled = true; btn.textContent = 'Sending…';
      d.items = lines().filter(l => l.p).map(l => ({ id: l.id, qty: l.qty }));
      call('publicOrder', d).then(j => {
        if (!j.success) throw new Error(j.error || 'Could not send the order.');
        set({});
        $('.ogrid').hidden = true; const done = $('#done'); done.hidden = false;
        done.innerHTML = '<span class="tick"><svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7"/></svg></span><h2>Thank you, ' + esc(d.name) + '!</h2>' +
          '<p>Your order <b>' + esc(j.data.orderNo) + '</b> is with us (' + j.data.items + ' item' + (j.data.items === 1 ? '' : 's') + ', ' + money(j.data.total) + ' at site prices).</p><p>We will call you on <b>' + esc(d.phone) + '</b> to confirm stock, price and collection.</p>' +
          '<p><a class="btn alt" href="/products/">Back to products</a>' + (CV.wa ? ' <a class="btn" href="' + CV.wa + '?text=' + encodeURIComponent('Hello Ceylon Volt, I sent order ' + j.data.orderNo + ' on your website. ' + d.name) + '" target="_blank" rel="noopener">Message us on WhatsApp</a>' : '') + '</p>';
        done.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }).catch(err => { fail(err.message === 'Failed to fetch' ? 'No connection. Please check your internet, or send it on WhatsApp.' : err.message); })
        .finally(() => { btn.disabled = false; btn.textContent = 'Send order'; });
    });
    const w = $('#sendwa');
    if (w) w.addEventListener('click', () => {
      const d = form(), L = lines().filter(l => l.p); if (!L.length) { fail('Your order is empty.'); return; }
      let tot = 0; const rows = L.map(l => { tot += l.p.pr * l.qty; return '• ' + l.qty + ' x ' + l.p.n + (l.p.s ? ' (' + l.p.s + ')' : ''); });
      const txt = 'Hello Ceylon Volt, I would like to order:\n' + rows.join('\n') + '\nTotal at site prices: ' + money(tot) + (d.name ? '\nName: ' + d.name : '') + (d.shop ? '\nShop: ' + d.shop : '') + (d.phone ? '\nPhone: ' + d.phone : '') + (d.address ? '\nAddress: ' + d.address : '') + (d.note ? '\nNote: ' + d.note : '');
      window.open(CV.wa + '?text=' + encodeURIComponent(txt), '_blank', 'noopener');
    });
  }
  count(); live();
})();
