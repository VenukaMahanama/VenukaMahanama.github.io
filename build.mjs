// Builds the customer site into ./out from the POS product list.
//   node build.mjs                 → fetches the live list from the POS backend (CATALOG_URL), falls back to data/catalog.json
//   SAMPLE=1 node build.mjs        → uses data/catalog.sample.json (offline preview)
// Every page is plain HTML that Google can read; assets/site.js then refreshes prices and stock live and runs the basket.
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';

const SITE = (process.env.SITE_URL || 'https://venukamahanama.github.io').replace(/\/$/, '');
// The POS answers from whichever database is live: Google Sheets or Supabase. A server that is not live answers 'MOVED'.
const APIS = { google: 'https://script.google.com/macros/s/AKfycbwC4fMhc-NTsI6RN4nNZpEHgED7RSMS9PoVIOwwyxG3Tw5Ehuszp05HoTsjqicKsfc5MA/exec', supabase: 'https://ntgzyrotctfcotaevtac.supabase.co/functions/v1/pos' };
let API = process.env.CATALOG_URL || APIS.supabase;
const OUT = 'out';

async function load() {
  if (process.env.SAMPLE) return JSON.parse(readFileSync('data/catalog.sample.json', 'utf8'));
  try {
    const ask = u => fetch(u, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ action: 'getPublicCatalog', payload: {} }), redirect: 'follow' }).then(r => r.json());
    let j = await ask(API);
    if (j && j.error === 'MOVED' && j.data && APIS[j.data.to]) { API = APIS[j.data.to]; j = await ask(API); }
    if (!j.success || !j.data || !Array.isArray(j.data.products)) throw new Error(j.error || 'bad answer');
    writeFileSync('data/catalog.json', JSON.stringify(j.data)); // kept for the next build if the POS cannot be reached
    console.log('Live catalogue:', j.data.products.length, 'products');
    return j.data;
  } catch (e) {
    console.warn('Could not reach the POS (' + e.message + '); using the last saved catalogue.');
    return JSON.parse(readFileSync(existsSync('data/catalog.json') ? 'data/catalog.json' : 'data/catalog.sample.json', 'utf8'));
  }
}

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const slug = s => String(s || 'other').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'other';
const money = n => 'Rs ' + Number(n).toLocaleString('en-LK', { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 });
const digits = s => String(s || '').split('/')[0].replace(/\D/g, '');
const wa = b => { const d = digits(b.whatsapp || b.phone); return d ? 'https://wa.me/' + d.replace(/^0/, '94') : ''; };
// Clean, consistent product names on the site (the POS keeps its own spelling): "KELANI LED2 12W" -> "Kelani LED2 12W"
const nice = n => String(n).replace(/\bKealni\b/gi, 'Kelani').replace(/\bKELANI\b/g, 'Kelani').replace(/\s{2,}/g, ' ').trim();

const ICON = {
  wire: 'M4 18c3 0 3-12 8-12s5 12 8 12M4 18h2M18 18h2', coil: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z',
  panel: 'M4 4h16v16H4zM8 8h8v8H8z', box: 'M21 8 12 3 3 8v8l9 5 9-5zM3 8l9 5 9-5M12 13v8', bolt: 'M13 2 4 14h7l-1 8 9-12h-7z',
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2', pin: 'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11zM12 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  mail: 'M3 6h18v12H3zM3 7l9 6 9-6', basket: 'M3 9h18l-1.5 11h-15zM8 9V7a4 4 0 0 1 8 0v2', chat: 'M21 12a8 8 0 0 1-11.6 7.1L3 21l1.9-6.4A8 8 0 1 1 21 12z',
  check: 'M5 12l5 5L20 7', truck: 'M3 6h11v10H3zM14 10h4l3 3v3h-7M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', tag: 'M3 12V4h8l9 9-8 8zM7.5 7.5h.01'
};
const ic = (k, cls = 'i') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICON[k]}"/></svg>`;
const catIcon = n => /bulb|led|lamp/i.test(n) ? 'bulb' : /panel/i.test(n) ? 'panel' : /auto/i.test(n) ? 'coil' : /wire|cable/i.test(n) ? 'wire' : 'box';

const stockBadge = s => s === 'out' ? '<span class="st out">Out of stock</span>' : s === 'low' ? '<span class="st low">Few left</span>' : '<span class="st in">In stock</span>';
function card(p) {
  return `<article class="prod" data-id="${esc(p.id)}" data-cat="${esc(p.categoryId)}" data-q="${esc((nice(p.name) + ' ' + p.sku + ' ' + p.category).toLowerCase())}">
<div class="pic">${ic(catIcon(p.category), 'pi')}</div>
<div class="pb"><span class="sku">${esc(p.sku || p.category)}</span><h3>${esc(nice(p.name))}</h3>
<div class="pr"><b class="price">${money(p.price)}</b>${stockBadge(p.stock)}</div>
<div class="add"><label class="sr" for="q-${esc(p.id)}">Quantity</label><input id="q-${esc(p.id)}" class="qty" type="number" min="1" step="1" value="1" inputmode="numeric">
<button class="btn addb" type="button"${p.stock === 'out' ? ' disabled' : ''}>${p.stock === 'out' ? 'Out of stock' : 'Add to order'}</button></div></div></article>`;
}

function page({ path, title, desc, body, d, jsonld = [], active = '' }) {
  const b = d.business, url = SITE + path, name = 'Ceylon Volt Distributor';
  const nav = [['/', 'Home'], ['/products/', 'Products'], ['/about/', 'About & contact']].map(([h, t]) => `<a href="${h}"${active === h ? ' aria-current="page"' : ''}>${t}</a>`).join('');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<meta name="google-site-verification" content="xW4eeB0aVphU_qnKywztgFVs8sHVmkTj_-shqlO_Ggo">
<meta name="theme-color" content="#283897">
<meta property="og:type" content="website"><meta property="og:site_name" content="${name}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${url}"><meta property="og:locale" content="en_LK">
<link rel="icon" href="/assets/icon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Lato:wght@400;700;900&display=swap">
<link rel="stylesheet" href="/assets/site.css?v=${VER}">
${jsonld.map(j => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, '\\u003c')}</script>`).join('\n')}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="hdr"><div class="wrap hrow">
<a class="brand" href="/" aria-label="${name} home"><span class="mark">CV</span><span><b>CEYLON VOLT</b><small>Distributor · Matara</small></span></a>
<nav class="nav" aria-label="Main">${nav}</nav>
<a class="basket" href="/order/" aria-label="Your order">${ic('basket')}<span>Order</span><span class="bc" id="bc" hidden>0</span></a>
</div></header>
<main id="main">${body}</main>
<footer class="ftr"><div class="wrap fgrid">
<div><a class="brand" href="/"><span class="mark">CV</span><span><b>CEYLON VOLT</b><small>Distributor · Matara</small></span></a>
<p>Kelani Cables wires, cables, LED bulbs, panel lights and electrical items for shops, electricians and homes in Matara.</p></div>
<div><h2>Visit or call</h2><p>${ic('pin')} ${esc(b.address)}</p><p>${ic('phone')} ${b.phone.split('/').map(x => `<a href="tel:${digits(x)}">${esc(x.trim())}</a>`).join(' · ')}</p>${b.email ? `<p>${ic('mail')} <a href="mailto:${esc(b.email)}">${esc(b.email)}</a></p>` : ''}</div>
<div><h2>Pages</h2><p><a href="/products/">All products</a></p><p><a href="/order/">Your order</a></p><p><a href="/about/">About & contact</a></p>${wa(b) ? `<p><a href="${wa(b)}" rel="noopener" target="_blank">WhatsApp us</a></p>` : ''}</div>
</div><div class="wrap fine">© ${new Date().getFullYear()} ${name}. Prices in Sri Lankan rupees; we confirm the final price and stock when we call you.</div></footer>
<script>window.CV=${JSON.stringify({ api: API, apis: APIS, wa: wa(b), p: Object.fromEntries(d.products.map(p => [p.id, { n: nice(p.name), s: p.sku, pr: p.price, st: p.stock }])) }).replace(/</g, '\\u003c')}</script>
<script src="/assets/site.js?v=${VER}" defer></script>
</body>
</html>
`;
}

const VER = Date.now().toString(36);
const d = await load();
const b = d.business;
const cats = d.categories.filter(c => d.products.some(p => p.categoryId === c.id));
const other = d.products.filter(p => !cats.some(c => c.id === p.categoryId));
if (other.length) cats.push({ id: '', name: 'Other items' });
const inCat = c => d.products.filter(p => c.id ? p.categoryId === c.id : !cats.some(x => x.id && x.id === p.categoryId));
const business = {
  '@context': 'https://schema.org', '@type': 'Store', '@id': SITE + '/#store', name: 'Ceylon Volt Distributor', alternateName: b.name,
  description: 'Wholesale and retail of Kelani Cables wires, cables, LED bulbs, panel lights and electrical items in Matara, Sri Lanka.',
  url: SITE + '/', telephone: b.phone.split('/').map(x => x.trim()), email: b.email || undefined,
  address: { '@type': 'PostalAddress', streetAddress: '96/A, Janaraja Rd, Waharaja Watte', addressLocality: 'Matara', addressRegion: 'Southern Province', addressCountry: 'LK' },
  areaServed: ['Matara', 'Southern Province, Sri Lanka'], currenciesAccepted: 'LKR', priceRange: 'Rs'
};

rmSync(OUT, { recursive: true, force: true });
const put = (p, html) => { const f = join(OUT, p, p.endsWith('.xml') || p.endsWith('.txt') || p.endsWith('.html') ? '' : 'index.html'); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, html); };
cpSync('src', join(OUT, 'assets'), { recursive: true });

// ---- home ----
const inStock = d.products.filter(p => p.stock === 'in');
const featured = cats.map(c => inCat(c).find(p => p.stock === 'in')).filter(Boolean).concat(inStock).filter((p, i, a) => a.indexOf(p) === i).slice(0, 8);
put('/', page({ d, path: '/', active: '/', jsonld: [business],
  title: 'Kelani Cables Wires & Electrical Items in Matara | Ceylon Volt Distributor',
  desc: 'Kelani Cables wires, Power Plus and FS cables, auto cables, LED bulbs, panel lights and electrical items in Matara. See prices and stock online and send your order. Call 071 818 2732.',
  body: `<section class="hero"><div class="wrap hgrid"><div>
<p class="eyebrow">Matara · Southern Province</p>
<h1>Kelani Cables wires, bulbs and electrical items in Matara</h1>
<p class="lead">Wires, cables, LED bulbs and panel lights for shops, electricians and homes. See today's prices and stock, then send your order. We call you to confirm.</p>
<p class="si" lang="si">මාතර කැලණි වයර්, බල්බ් සහ විදුලි උපකරණ</p>
<div class="cta"><a class="btn big" href="/products/">See products & prices</a>${wa(b) ? `<a class="btn big alt" href="${wa(b)}" target="_blank" rel="noopener">${ic('chat')} WhatsApp us</a>` : ''}</div>
<ul class="ticks"><li>${ic('check')} ${d.products.length} products with prices</li><li>${ic('check')} Stock updated from our shop system</li><li>${ic('check')} Send your order online, we call to confirm</li></ul>
</div><div class="hart" aria-hidden="true"><span class="s1"></span><span class="s2"></span><span class="s3"></span><div class="hcard">${ic('bolt', 'hb')}<b>${d.products.length}</b><span>products online</span></div></div></div></section>
<section class="wrap sec"><div class="shead"><h2>Shop by category</h2><a href="/products/">All products →</a></div>
<div class="cats">${cats.map(c => `<a class="cat" href="/products/${slug(c.name)}/">${ic(catIcon(c.name), 'ci')}<b>${esc(c.name)}</b><span>${inCat(c).length} items</span></a>`).join('')}</div></section>
<section class="wrap sec"><div class="shead"><h2>In stock now</h2><a href="/products/">See all →</a></div><div class="grid">${featured.map(card).join('')}</div></section>
<section class="band"><div class="wrap steps"><h2>How to order</h2><ol>
<li>${ic('basket', 'stp')}<b>Pick your items</b><span>Choose products and quantities on this site.</span></li>
<li>${ic('phone', 'stp')}<b>We call you</b><span>We confirm stock, the final price and when to collect.</span></li>
<li>${ic('truck', 'stp')}<b>Collect or delivery</b><span>We agree collection or delivery with you on the call.</span></li></ol></div></section>
<section class="wrap sec contact"><div><h2>Visit us in Matara</h2><p>${ic('pin')} ${esc(b.address)}</p><p>${ic('phone')} ${b.phone.split('/').map(x => `<a href="tel:${digits(x)}">${esc(x.trim())}</a>`).join(' · ')}</p><p><a class="btn alt" href="/about/">Map & contact details</a></p></div></section>`
}));

// ---- all products + one page per category ----
const filters = `<div class="tools"><label class="search"><span class="sr">Search products</span>${ic('tag')}<input id="q" type="search" placeholder="Search: wire size, colour, LED 12W, code…" autocomplete="off"></label></div>`;
const listing = cs => cs.map(c => `<section class="catsec" id="${slug(c.name)}" data-cat="${esc(c.id)}"><h2>${esc(c.name)} <small>${inCat(c).length}</small></h2><div class="grid">${inCat(c).map(card).join('')}</div></section>`).join('');
const itemList = ps => ({ '@context': 'https://schema.org', '@type': 'ItemList', itemListElement: ps.map((p, i) => ({ '@type': 'ListItem', position: i + 1, item: { '@type': 'Product', name: nice(p.name), sku: p.sku || undefined, brand: /kelani|kcl|power plus|led2?\b/i.test(p.name + p.sku) ? { '@type': 'Brand', name: 'Kelani Cables' } : undefined, offers: { '@type': 'Offer', price: p.price, priceCurrency: 'LKR', availability: 'https://schema.org/' + (p.stock === 'out' ? 'OutOfStock' : p.stock === 'low' ? 'LimitedAvailability' : 'InStock'), seller: { '@id': SITE + '/#store' } } } })) });
put('/products/', page({ d, path: '/products/', active: '/products/', jsonld: [business, itemList(d.products)],
  title: 'Products & prices – Kelani wires, cables, LED bulbs | Ceylon Volt, Matara',
  desc: `Price list of ${d.products.length} products: Kelani Power Plus and FS wires, auto cables, twin and 3-core cables, LED bulbs, panel lights and electrical items. Matara, Sri Lanka.`,
  body: `<section class="wrap sec"><h1>Products & prices</h1><p class="lead">Today's prices from our shop system. Add items, then send your order. We call to confirm.</p>${filters}
<div class="chips" role="group" aria-label="Category"><button class="chip on" data-f="">All</button>${cats.map(c => `<button class="chip" data-f="${esc(c.id)}">${esc(c.name)}</button>`).join('')}</div>
<p class="none" id="none" hidden>No products match. Try a shorter search, or <a href="/about/">ask us</a>.</p>${listing(cats)}</section>` }));
for (const c of cats) put(`/products/${slug(c.name)}/`, page({ d, path: `/products/${slug(c.name)}/`, active: '/products/', jsonld: [business, itemList(inCat(c))],
  title: `${c.name} – prices in Matara | Ceylon Volt Distributor`,
  desc: `${c.name}: ${inCat(c).slice(0, 4).map(p => nice(p.name)).join(', ')} and more. Prices and stock online. Ceylon Volt Distributor, Matara.`,
  body: `<section class="wrap sec"><p class="crumb"><a href="/products/">Products</a> / ${esc(c.name)}</p><h1>${esc(c.name)}</h1>${c.description ? `<p class="lead">${esc(String(c.description).replace(/\s*\|\s*/g, ' · '))}</p>` : ''}${listing([c])}
<p><a class="btn alt" href="/products/">← All products</a></p></section>` }));

// ---- order (basket + form) ----
put('/order/', page({ d, path: '/order/', active: '', jsonld: [business], title: 'Your order | Ceylon Volt Distributor, Matara', desc: 'Send your order to Ceylon Volt Distributor, Matara. We call you to confirm stock and price.',
  body: `<section class="wrap sec order"><h1>Your order</h1>
<div class="ogrid"><div><div id="lines" class="lines"><p class="muted">Loading your order…</p></div></div>
<form id="of" class="card" novalidate><h2>Your details</h2>
<label for="f-name">Your name *</label><input id="f-name" name="name" autocomplete="name" required maxlength="80">
<label for="f-phone">Phone *</label><input id="f-phone" name="phone" type="tel" autocomplete="tel" required placeholder="07X XXX XXXX" maxlength="20">
<label for="f-shop">Shop / company (optional)</label><input id="f-shop" name="shop" autocomplete="organization" maxlength="100">
<label for="f-addr">Town or address (optional)</label><input id="f-addr" name="address" autocomplete="street-address" maxlength="200">
<label for="f-note">Note (optional)</label><textarea id="f-note" name="note" rows="3" maxlength="400" placeholder="e.g. when you will collect, delivery request"></textarea>
<div class="hp" aria-hidden="true"><label for="f-web">Website</label><input id="f-web" name="website" tabindex="-1" autocomplete="off"></div>
<p class="total">Total <b id="tot">Rs 0</b></p>
<button class="btn big wide" id="send" type="submit">Send order</button>
${wa(b) ? `<button class="btn alt wide" id="sendwa" type="button">${ic('chat')} Send on WhatsApp instead</button>` : ''}
<p class="muted small">We call you to confirm stock, the final price and collection. Nothing is charged online.</p>
<p class="err" id="ferr" role="alert" hidden></p></form></div>
<div id="done" class="card done" hidden></div></section>` }));

// ---- about & contact ----
const map = 'https://www.google.com/maps?q=' + encodeURIComponent(b.address) + '&output=embed';
put('/about/', page({ d, path: '/about/', active: '/about/', jsonld: [business], title: 'About & contact – Ceylon Volt Distributor, Matara',
  desc: 'Ceylon Volt Distributor, 96/A Janaraja Rd, Waharaja Watte, Matara. Kelani Cables wires, cables and electrical items. Call 071 818 2732 or 071 595 8068.',
  body: `<section class="wrap sec about"><h1>About Ceylon Volt Distributor</h1>
<div class="agrid"><div><p class="lead">We are an electrical distribution agency in Matara. We supply Kelani Cables wires and cables, auto cables, LED bulbs, panel lights and other electrical items to shops, electricians and homes in Matara.</p>
<p>Our prices and stock on this site come straight from our shop system, so what you see is what we have. Send your order here, by phone or on WhatsApp, and we will confirm it with you.</p>
<h2>Contact</h2><p>${ic('pin')} ${esc(b.address)}</p><p>${ic('phone')} ${b.phone.split('/').map(x => `<a href="tel:${digits(x)}">${esc(x.trim())}</a>`).join(' · ')}</p>${b.email ? `<p>${ic('mail')} <a href="mailto:${esc(b.email)}">${esc(b.email)}</a></p>` : ''}${wa(b) ? `<p><a class="btn" href="${wa(b)}" target="_blank" rel="noopener">${ic('chat')} WhatsApp us</a></p>` : ''}</div>
<div class="map"><iframe title="Map: Ceylon Volt Distributor, Matara" src="${map}" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe><a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(b.address)}" target="_blank" rel="noopener">Open in Google Maps →</a></div></div></section>` }));

// ---- 404, sitemap, robots ----
put('/404.html', page({ d, path: '/404.html', title: 'Page not found | Ceylon Volt Distributor', desc: 'Page not found.', body: `<section class="wrap sec"><h1>Page not found</h1><p><a class="btn" href="/products/">See our products</a></p></section>` }));
const urls = ['/', '/products/', '/about/'].concat(cats.map(c => `/products/${slug(c.name)}/`));
const today = new Date().toISOString().slice(0, 10);
writeFileSync(join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `<url><loc>${SITE}${u}</loc><lastmod>${today}</lastmod></url>`).join('\n')}\n</urlset>\n`);
writeFileSync(join(OUT, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /order/\nSitemap: ${SITE}/sitemap.xml\n`);
writeFileSync(join(OUT, '.nojekyll'), '');
if (process.env.GSC_TOKEN) writeFileSync(join(OUT, process.env.GSC_TOKEN), 'google-site-verification: ' + process.env.GSC_TOKEN); // Search Console file check
console.log('Built', urls.length + 2, 'pages,', d.products.length, 'products →', OUT);
