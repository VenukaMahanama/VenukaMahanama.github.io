# Ceylon Volt Distributor – customer site

Public site: products with prices, a basket that sends orders to the POS (**Web orders** page), and about / contact.

- `build.mjs` builds plain HTML pages (good for Google) from the POS product list (`getPublicCatalog`).
- `src/site.js` refreshes prices and stock live, runs the basket and sends orders (`publicOrder`).
- `.github/workflows/deploy.yml` rebuilds and publishes every 3 hours and on every change.
- Preview without the POS: `SAMPLE=1 node build.mjs` then open `out/`.

Products, prices and stock are changed in the POS, never here.
