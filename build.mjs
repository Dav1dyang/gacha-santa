// Builds the static site into public/.
//   node build.mjs
// Every language in site/i18n/languages.json gets its own fully written page (good for search engines and for
// people on slow phones), and the browser can still switch language in place without a reload.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build as bundle } from 'esbuild';

const root = path.dirname(fileURLToPath(import.meta.url));
const src = (...p) => path.join(root, 'site', ...p);
const out = (...p) => path.join(root, 'public', ...p);
const read = (file) => fs.readFileSync(file, 'utf8');
const json = (file) => JSON.parse(read(file));
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export async function build() {
  const config = json(path.join(root, 'site.config.json'));
  const site = (process.env.SITE_URL || config.url).replace(/\/$/, '');
  const langs = json(src('i18n', 'languages.json'));
  const dict = Object.fromEntries(langs.map((l) => [l.code, json(src('i18n', `${l.code}.json`))]));
  const template = read(src('index.html'));
  const address = (l) => site + (l.path === '/' ? '/' : l.path);

  // Fail loudly if a translation is missing a string, rather than shipping a page with holes in it.
  for (const l of langs) {
    const missing = Object.keys(dict.en).filter((k) => !(k in dict[l.code]));
    if (missing.length) throw new Error(`${l.code}.json is missing: ${missing.join(', ')}`);
  }

  fs.rmSync(out(), { recursive: true, force: true });
  fs.mkdirSync(out(), { recursive: true });

  const alternates = [
    ...langs.map((l) => `<link rel="alternate" hreflang="${l.htmlLang}" href="${address(l)}">`),
    `<link rel="alternate" hreflang="x-default" href="${address(langs[0])}">`,
  ].join('\n');
  const langLinks = langs
    .map((l) => `    <a href="${l.path}" data-set-lang="${l.code}" lang="${l.htmlLang}">${esc(l.label)}</a>`)
    .join('\n');
  const faqIds = Object.keys(dict.en).filter((k) => /^faq\.\w+\.q$/.test(k)).map((k) => k.split('.')[1]);

  function page(l, { canonical, robots }) {
    const words = dict[l.code];
    const t = (key) => {
      if (!(key in words)) throw new Error(`index.html uses a string that does not exist: ${key}`);
      return words[key].split('|')[0];
    };
    const faqHtml = faqIds
      .map((id) => `      <details><summary data-i18n="faq.${id}.q">${esc(t(`faq.${id}.q`))}</summary><p data-i18n="faq.${id}.a">${esc(t(`faq.${id}.a`))}</p></details>`)
      .join('\n');
    // Structured data: what the page is, and its questions and answers, in a form search engines can read.
    const ld = [
      {
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        name: 'Gacha Santa',
        url: canonical,
        description: t('meta.desc'),
        applicationCategory: 'LifestyleApplication',
        operatingSystem: 'Any',
        browserRequirements: 'Requires JavaScript',
        inLanguage: l.htmlLang,
        isAccessibleForFree: true,
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      },
      {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        inLanguage: l.htmlLang,
        mainEntity: faqIds.map((id) => ({
          '@type': 'Question',
          name: t(`faq.${id}.q`),
          acceptedAnswer: { '@type': 'Answer', text: t(`faq.${id}.a`) },
        })),
      },
    ];
    const fill = {
      htmlLang: l.htmlLang,
      lang: l.code,
      canonical,
      url: site,
      ogLocale: l.ogLocale,
      ogImage: site + (l.ogImage || '/og.png'),
      poster: l.poster || '/machine.webp',
      home: l.path,
      repo: config.repo,
      alternates: robots ? '' : alternates,
      langLinks,
      robots: robots ? `<meta name="robots" content="${robots}">` : '',
      fontsExtra: l.font ? `<link rel="stylesheet" href="${esc(l.font)}">` : '',
      jsonLd: robots ? '' : `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`,
      faqHtml,
    };
    return template
      .replace(/\{\{t:([\w.]+)\}\}/g, (_, key) => esc(t(key)))
      .replace(/\{\{(\w+)\}\}/g, (whole, key) => (key in fill ? fill[key] : whole));
  }

  for (const l of langs) {
    const file = l.path === '/' ? out('index.html') : out(l.path.slice(1), 'index.html');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, page(l, { canonical: address(l) }));
  }
  // Mistyped addresses get the same page; app.js sees an unknown address and shows "no party here".
  fs.writeFileSync(out('404.html'), page(langs[0], { canonical: address(langs[0]), robots: 'noindex' }));

  // All wording, plus the code that picks a language, in one small file.
  fs.writeFileSync(out('i18n.js'), `window.I18N=${JSON.stringify({ dict, langs })};\n${read(src('i18n-runtime.js'))}`);
  for (const file of ['style.css', 'app.js', 'sound.js', 'play.js', 'egg.js']) fs.copyFileSync(src(file), out(file));
  // The 3D machine and three.js, bundled into one file that loads after the page has painted.
  const shared = { bundle: true, format: 'esm', minify: true, target: 'es2020', legalComments: 'none', logLevel: 'warning' };
  await bundle({ ...shared, entryPoints: [src('toy3d.js')], outfile: out('toy3d.js'), banner: { js: '/* Gacha Santa 3D machine. Includes three.js (MIT License, https://threejs.org). */' } });
  // The QR code for in-person invites, loaded only when an organizer asks for it.
  await bundle({ ...shared, entryPoints: [src('qr.js')], outfile: out('qr.js'), banner: { js: '/* Includes qrcode-generator (MIT License, Kazuhiko Arase). */' } });
  if (fs.existsSync(src('assets'))) fs.cpSync(src('assets'), out(), { recursive: true });

  const today = new Date().toISOString().slice(0, 10);
  fs.writeFileSync(out('sitemap.xml'), [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...langs.map((l) => [
      '  <url>',
      `    <loc>${address(l)}</loc>`,
      `    <lastmod>${today}</lastmod>`,
      ...langs.map((a) => `    <xhtml:link rel="alternate" hreflang="${a.htmlLang}" href="${address(a)}"/>`),
      '  </url>',
    ].join('\n')),
    '</urlset>',
    '',
  ].join('\n'));
  fs.writeFileSync(out('robots.txt'), `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${site}/sitemap.xml\n`);
  return { site, pages: langs.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const info = await build();
  console.log(`Built ${info.pages} language pages for ${info.site} into public/`);
}
