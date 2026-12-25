// Builds the GitHub Pages site into dist/ from the repository's single sources:
// SPEC.md, TAXONOMY.md, ECOSYSTEM.md, ROADMAP.md, schema/*.json, taxonomy/*.json and examples/*.opf.json.
// The app of the Playground page is bundled from site/playground/, with everything it needs.
//
// Environment:
//   SITE_BASE   URL path the site is served under, e.g. "/open-pattern-format/" (default)
//               or "/" for a custom domain. The Pages workflow sets it from configure-pages.
//   REPO_URL    GitHub repository URL for header/footer links.
//   SITE_URL    Canonical origin of the site, default https://open-patterns.org/. Used for
//               canonical links, the sitemap, social cards and llms.txt, wherever the copy is served.
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import MarkdownIt from 'markdown-it';
import { createHighlighter } from 'shiki';
import { renderExampleSvg } from './example-svg.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'dist');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

const base = ((process.env.SITE_BASE ?? '/open-pattern-format/').replace(/\/?$/, '/')).replace(/^\/?/, '/');
const repoUrl =
  process.env.REPO_URL ??
  (process.env.GITHUB_REPOSITORY ? `https://github.com/${process.env.GITHUB_REPOSITORY}` : 'https://github.com/open-patterns-org/open-pattern-format');

const siteUrl = (process.env.SITE_URL ?? 'https://open-patterns.org/').replace(/\/?$/, '/');
const specSource = readFileSync(join(root, 'SPEC.md'), 'utf8');
const taxonomy = JSON.parse(readFileSync(join(root, 'taxonomy/opf-taxonomy.json'), 'utf8'));
const example = JSON.parse(readFileSync(join(root, 'examples/minimal.opf.json'), 'utf8'));
const version = specSource.match(/\*\*Version (\d+\.\d+\.\d+)\*\*/)?.[1] ?? pkg.version;
const statusWord = specSource.match(/\*\*Version [\d.]+\*\*\s*—\s*(\w+)/)?.[1] ?? '';
const status = statusWord === 'Released' ? '' : statusWord; // only show non-final states
const released = specSource.match(/\*\*Version [\d.]+\*\*\s*—\s*Released (\d{4}-\d{2}-\d{2})/)?.[1];

// ---------------------------------------------------------------- markdown

const highlighter = await createHighlighter({
  themes: ['github-light', 'github-dark'],
  langs: ['json', 'jsonc', 'text', 'bash', 'ts'],
});

const escapeHtml = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const md = new MarkdownIt({
  html: false,
  linkify: false,
  typographer: false,
  highlight(code, lang) {
    const language = highlighter.getLoadedLanguages().includes(lang) ? lang : 'text';
    return highlighter.codeToHtml(code, {
      lang: language,
      themes: { light: 'github-light', dark: 'github-dark' },
      defaultColor: false,
    });
  },
});

// GitHub-compatible heading slugs, so that #anchors work on github.com and on the site.
function slugify(text, seen) {
  let slug = text
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-');
  const n = seen.get(slug) ?? 0;
  seen.set(slug, n + 1);
  return n ? `${slug}-${n}` : slug;
}

// Repository documents and the site pages they become.
const pages = { 'SPEC.md': 'spec/', 'TAXONOMY.md': 'taxonomy/', 'ECOSYSTEM.md': 'ecosystem/', 'ROADMAP.md': 'roadmap/' };

function renderDoc(source) {
  const env = {};
  const tokens = md.parse(source, env);
  const toc = [];
  const seen = new Map();
  let title = '';

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.type === 'heading_open') {
      const inline = tokens[i + 1];
      const text = inline.children.map((c) => c.content).join('');
      const level = Number(t.tag.slice(1));
      if (level === 1) {
        // The layout prints the title itself.
        title = text;
        tokens.splice(i, 3);
        i--;
        continue;
      }
      const id = slugify(text, seen);
      t.attrSet('id', id);
      inline.children.push(
        Object.assign(new t.constructor('html_inline', '', 0), {
          content: `<a class="anchor" href="#${id}" aria-label="Link to this section">#</a>`,
        }),
      );
      if (level <= 3) toc.push({ level, id, text: inline.content });
    }
    // Relative links point into the repository. Documents become pages; other files
    // are published at the same path.
    if (t.type === 'inline') {
      for (const c of t.children) {
        if (c.type !== 'link_open') continue;
        const href = c.attrGet('href');
        if (href && !/^([a-z]+:|#|\/)/i.test(href)) {
          const [path, hash] = href.replace(/^\.\//, '').split('#');
          const published = pages[path] ?? (/^(schema|taxonomy|examples)\//.test(path) ? path : null);
          const url = published !== null ? base + published : `${repoUrl}/blob/main/${path}`;
          c.attrSet('href', url + (hash ? `#${hash}` : ''));
        }
        if (href && /^https?:/.test(href)) c.attrSet('rel', 'noopener');
      }
      // Images from site/public/ are published at the site root.
      for (const c of t.children) {
        if (c.type !== 'image') continue;
        const src = c.attrGet('src');
        if (src?.startsWith('site/public/')) c.attrSet('src', base + src.slice('site/public/'.length));
        c.attrSet('class', 'inline-icon');
      }
    }
    // Tables scroll horizontally on narrow screens.
    if (t.type === 'table_open') t.attrSet('data-wrap', '');
  }

  let html = md.renderer.render(tokens, md.options, env);
  html = html
    .replace(/<table data-wrap="">/g, '<div class="table-wrap"><table>')
    .replace(/<\/table>/g, '</table></div>')
    // "*(informative)*" in headings becomes a badge.
    .replace(/<em>\(informative\)<\/em>/g, '<span class="badge">informative</span>');
  return { title, html, toc };
}

// ---------------------------------------------------------------- layout

// Fonts are served from this site (no requests to third parties): the latin and latin-ext
// subsets of the Fontsource variable fonts, under the names the stylesheet uses.
const fontPackages = { inter: 'Inter', 'space-grotesk': 'Space Grotesk', 'jetbrains-mono': 'JetBrains Mono' };
const fontFiles = [];
const fontCss = Object.entries(fontPackages)
  .map(([pkgName, family]) => {
    const dir = join(root, 'node_modules/@fontsource-variable', pkgName);
    const css = readFileSync(join(dir, 'index.css'), 'utf8');
    return [...css.matchAll(/\/\* [\w-]+-(latin|latin-ext)-wght-normal \*\/\s*@font-face \{[\s\S]*?\}/g)]
      .map((m) => {
        const file = m[0].match(/files\/([\w-]+\.woff2)/)[1];
        fontFiles.push([join(dir, 'files', file), file]);
        return m[0].replace(/font-family: '[^']+'/, `font-family: '${family}'`).replace(/url\(\.\/files\//, 'url(./');
      })
      .join('\n');
  })
  .join('\n');
const fonts = `${base}fonts/fonts.css`;

function layout({ title, description, path, body, active, markdown, jsonLd, bodyClass, script }) {
  const canonical = siteUrl + path;
  const ld = jsonLd ? `\n<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>` : '';
  const nav = [
    ['Spec', 'spec/'],
    ['Taxonomy', 'taxonomy/'],
    ['Ecosystem', 'ecosystem/'],
    ['Playground', 'playground/'],
    ['Roadmap', 'roadmap/'],
    ['Schema', 'schema/opf.schema.json'],
  ]
    .map(([label, href]) => `<a href="${base}${href}"${active === href ? ' aria-current="page"' : ''}>${label}</a>`)
    .join('');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}">
${path === '404' ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${canonical}">`}
<meta property="og:type" content="website">
<meta property="og:url" content="${canonical}">
<meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${escapeHtml(description)}">
<meta property="og:site_name" content="Open Pattern Format">
<meta property="og:image" content="${siteUrl}og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Open Pattern Format: the open format for garment patterns">
<meta name="twitter:card" content="summary_large_image">${markdown ? `\n<link rel="alternate" type="text/markdown" href="${base}${markdown}" title="${markdown}">` : ''}
<link rel="alternate" type="text/plain" href="${base}llms.txt" title="llms.txt">${ld}
<meta name="color-scheme" content="light dark">
<link rel="icon" href="${base}favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${fonts}">
<link rel="stylesheet" href="${base}style.css">
${script ? `\n<script type="module" src="${base}${script}"></script>` : ''}
</head>
<body${bodyClass ? ` class="${bodyClass}"` : ''}>
<a class="skip" href="#main">Skip to content</a>
<header class="site-header">
  <div class="bar">
    <a class="brand" href="${base}"><img src="${base}favicon.svg" alt="" width="22" height="22"><span>OPF</span></a>
    <nav aria-label="Main">${nav}</nav>
    <a class="gh" href="${repoUrl}" aria-label="GitHub repository">GitHub</a>
  </div>
</header>
${body}
<footer class="site-footer">
  <div class="bar">
    <span>OPF ${version}${status ? ` · ${status}` : ''}</span>
    <a href="${base}spec/">Spec</a>
    <a href="${base}taxonomy/">Taxonomy ${taxonomy.version}</a>
    <a href="${base}ecosystem/">Ecosystem</a>
    <a href="${base}playground/">Playground</a>
    <a href="${base}roadmap/">Roadmap</a>
    <a href="${base}schema/opf.schema.json">JSON Schema</a>
    <a href="${repoUrl}">GitHub</a>
    <a href="${repoUrl}/issues">Issues</a>
    <a href="${base}legal-notice/">Legal notice</a>
    <a href="${base}privacy/">Privacy</a>
  </div>
</footer>
${Object.values(pages).includes(path) ? `<script>${tocScript}</script>` : ''}
</body>
</html>
`;
}

// Highlights the current section in the "On this page" list.
const tocScript = `
if (matchMedia('(max-width: 1000px)').matches) document.querySelector('.toc details').open = false;
const links = new Map([...document.querySelectorAll('.toc a')].map((a) => [a.hash.slice(1), a]));
const io = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) {
    for (const a of links.values()) a.removeAttribute('aria-current');
    const a = links.get(e.target.id);
    a?.setAttribute('aria-current', 'true');
    const toc = document.querySelector('.toc');
    if (a && toc.scrollHeight > toc.clientHeight) {
      const top = a.offsetTop; // .toc is sticky, so it is the offsetParent
      if (top < toc.scrollTop || top > toc.scrollTop + toc.clientHeight - 40) toc.scrollTop = top - toc.clientHeight / 3;
    }
  }
}, { rootMargin: '0px 0px -75% 0px' });
document.querySelectorAll('.prose h2[id], .prose h3[id]').forEach((h) => io.observe(h));
`;

function tocHtml(toc) {
  let html = '<ol>';
  let open = false;
  for (const item of toc) {
    const label = md.renderInline(item.text.replace(/\*?\(informative\)\*?/, '').trim());
    if (item.level === 2) {
      if (open) html += '</ol></li>';
      html += `<li><a href="#${item.id}">${label}</a>`;
      open = false;
      const next = toc[toc.indexOf(item) + 1];
      if (next?.level === 3) {
        html += '<ol>';
        open = true;
      } else html += '</li>';
    } else html += `<li><a href="#${item.id}">${label}</a></li>`;
  }
  if (open) html += '</ol></li>';
  return html + '</ol>';
}

// ---------------------------------------------------------------- pages

const description =
  'An open, JSON-based format for 2D apparel patterns: pieces, graded sizes, seams and piece semantics. A foundation for pattern exchange and for software agents that work on patterns.';
const descriptions = {
  'SPEC.md': `The Open Pattern Format (OPF) ${version} specification: a JSON format for 2D garment and sewing patterns, with pieces, graded sizes, seams, topstitching and piece classification. An open alternative to ASTM/AAMA DXF, with a JSON Schema and conformance rules.`,
  'TAXONOMY.md': `The OPF Garment Taxonomy ${taxonomy.version}: a brand-neutral vocabulary for classifying garment pattern pieces (body panels, sleeves, collars, cuffs, pockets, …) and garments, for people, tools and software agents.`,
  'ECOSYSTEM.md': 'Tools and libraries for the Open Pattern Format (OPF): the opf command line, TypeScript types and validation with @open-patterns/opf, DXF conversion with dxf2opf and opf2dxf, SVG rendering with opf2svg, and a React viewer with opf-react.',
  'ROADMAP.md': 'The planned versions of the Open Pattern Format: named edges, points of measure, grading, assembly on the body and construction details, plus the taxonomy and tools.',
};

const author = { '@type': 'Person', name: 'Kristian Sons', url: 'https://github.com/ksons' };
const publisher = { '@type': 'Organization', name: 'PixaScale GmbH', url: 'https://pixascale.com' };
const ccBy = 'https://creativecommons.org/licenses/by/4.0/';
const jsonLds = {
  'SPEC.md': {
    '@context': 'https://schema.org',
    '@type': 'TechArticle',
    headline: `Open Pattern Format (OPF) Specification ${version}`,
    alternativeName: 'OPF',
    description: descriptions['SPEC.md'],
    version,
    ...(released && { datePublished: released }),
    inLanguage: 'en',
    url: `${siteUrl}spec/`,
    author,
    publisher,
    license: ccBy,
    isPartOf: { '@type': 'WebSite', name: 'Open Pattern Format', url: siteUrl },
    about: ['sewing patterns', 'garment patterns', 'apparel CAD', 'file format', 'JSON Schema'],
    encoding: { '@type': 'MediaObject', encodingFormat: 'text/markdown', contentUrl: `${siteUrl}SPEC.md` },
    hasPart: { '@type': 'Dataset', name: `OPF JSON Schema ${version}`, url: `${siteUrl}schema/opf-${version}.json`, encodingFormat: 'application/schema+json', license: 'https://www.apache.org/licenses/LICENSE-2.0' },
  },
  'TAXONOMY.md': {
    '@context': 'https://schema.org',
    '@type': 'DefinedTermSet',
    name: `OPF Garment Taxonomy ${taxonomy.version}`,
    description: descriptions['TAXONOMY.md'],
    version: taxonomy.version,
    url: `${siteUrl}taxonomy/`,
    identifier: taxonomy.$id,
    author,
    publisher,
    license: ccBy,
    hasDefinedTerm: taxonomy.pieceGroups.map((g) => ({
      '@type': 'DefinedTerm',
      termCode: g.id,
      name: g.label ?? g.id,
      description: g.definition,
    })),
  },
};

function docPage(file, crumb, pageTitle) {
  const path = pages[file];
  const doc = renderDoc(readFileSync(join(root, file), 'utf8'));
  return layout({
    title: pageTitle(doc.title),
    description: descriptions[file] ?? description,
    markdown: file,
    jsonLd: jsonLds[file],
    path,
    active: path,
    body: `<div class="doc">
  <aside class="toc" aria-label="On this page">
    <details open>
      <summary>On this page</summary>
      ${tocHtml(doc.toc)}
    </details>
  </aside>
  <main id="main" class="prose">
    <nav class="crumbs" aria-label="Breadcrumb"><a href="${base}">OPF</a> <span>/</span> ${crumb}</nav>
    <h1>${escapeHtml(doc.title)}</h1>
    ${doc.html}
    <p class="edit"><a href="${repoUrl}/blob/main/${file}">View ${file} on GitHub</a> · <a href="${repoUrl}/edit/main/${file}">Propose a change</a></p>
  </main>
</div>`,
  });
}

const docPages = {
  'SPEC.md': docPage('SPEC.md', 'Specification', (t) => `${t} Specification, v${version}`),
  'TAXONOMY.md': docPage('TAXONOMY.md', 'Taxonomy', (t) => `${t}, v${taxonomy.version}`),
  'ECOSYSTEM.md': docPage('ECOSYSTEM.md', 'Ecosystem', () => 'Open Pattern Format (OPF) Ecosystem Map'),
  'ROADMAP.md': docPage('ROADMAP.md', 'Roadmap', () => 'Open Pattern Format (OPF) Roadmap'),
};

const snippet = highlighter.codeToHtml(
  `{
  "version": "${version}",
  "asset":  { "unit": "mm", /* … */ },
  "style":  { "name": "ST-1042", "baseSize": "S" },
  "sizes":  ["S", "M"],
  "taxonomy": "${taxonomy.version}",
  "pieces": [{
    "id": "front",
    "name": "FRONT",
    "classification": { "group": "body", "role": "panel",
                        "attributes": { "position": "front" },
                        "source": "authored" },
    "sizes": {
      "S": {
        "vertices": [0, 0, 400, 0, 400, 300, 400, 600, 0, 600],
        "boundary": { "start": 0, "closed": true,
                      "segments": [{ "type": "lines", "to": [1, 2, 3, 4] }] },
        "notches":  [{ "vertex": 2, "type": "v-slit" }]
        /* … */
      }
    }
  }],
  "sewing": [{
    "first":  { "piece": "front", "contour": { "property": "boundary" },
                "start": 0.2, "end": 0.5 },
    "second": { "piece": "back",  "contour": { "property": "boundary" },
                "start": 0, "end": 0.7, "reversed": true }
  }]
}`,
  { lang: 'jsonc', themes: { light: 'github-light', dark: 'github-dark' }, defaultColor: false },
);

const features = [
  ['Pieces, not layers', 'Each piece holds one self-contained snapshot per size, with its own vertex pool. No string matching on DXF block names.'],
  ['Curves stay curves', 'Contours are straight and cubic Bézier segments with SVG path semantics. Drawing a piece is one <code>&lt;path&gt;</code>.'],
  ['Seams survive grading', 'Seams and topstitches are ranges of normalized arc length, so one definition applies to every size.'],
  ['Pieces know what they are', 'A shared, separately versioned taxonomy says which piece is a sleeve, a cuff or a pocket bag, and whether a person stated it or a classifier guessed.'],
  ['Checkable after every change', 'A JSON Schema plus a short list of semantic rules define a conformant document, so tools and agents can verify their own edits.'],
];

const homePage = layout({
  title: 'Open Pattern Format (OPF) — an open format for 2D garment patterns',
  description,
  path: '',
  jsonLd: {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'Open Pattern Format',
    alternateName: ['OPF', 'Open Patterns'],
    url: siteUrl,
    description,
    publisher,
  },
  body: `<main id="main">
  <section class="hero">
    <div class="hero-text">
      <p class="eyebrow">Open Pattern Format · v${version}${status ? ` ${status.toLowerCase()}` : ''}</p>
      <h1>The open format for garment patterns.</h1>
      <p class="lede">OPF describes the pieces of a garment, every size they are graded into, how they are sewn together and what each piece is, in one plain JSON document. An open replacement for DXF, and a foundation for software agents that work on patterns.</p>
      <p class="actions"><a class="button primary" href="${base}spec/">Read the spec</a><a class="button" href="${base}playground/">Playground</a><a class="button" href="${base}taxonomy/">Taxonomy</a><a class="button" href="${base}roadmap/">Roadmap</a></p>
    </div>
    <figure class="hero-figure">
      ${renderExampleSvg(example)}
      <figcaption>The <a href="${base}spec/#appendix-a-worked-example">worked example</a>: two pieces in sizes S and M (dashed), a side seam with matching notches, and a hem topstitch.</figcaption>
    </figure>
  </section>
  <section class="features">
    ${features.map(([h, p]) => `<div><h2>${h}</h2><p>${p}</p></div>`).join('\n    ')}
  </section>
  <section class="sample">
    <div>
      <h2>A document looks like this</h2>
      <p>A style, its size run, and pieces whose geometry is indexed into a per-size vertex pool. Each piece can say what it is, in the terms of the shared taxonomy. Construction data such as seams sits at document level and refers to piece contours by normalized arc length.</p>
      <p><a href="${base}spec/#4-document-structure">Document structure →</a></p>
    </div>
    ${snippet}
  </section>
</main>`,
});

const playgroundPage = layout({
  title: 'OPF Playground: view OPF and DXF garment patterns in the browser',
  description:
    'Open garment patterns in the browser: Open Pattern Format (OPF) documents and ASTM/AAMA DXF files, with all pieces, sizes, seams and measuring. Files are not uploaded.',
  path: 'playground/',
  active: 'playground/',
  bodyClass: 'playground-page',
  script: 'playground/app.js',
  body: `<main id="main" class="playground"><noscript>The playground needs JavaScript.</noscript></main>`,
});

function legalPage(file, path) {
  const doc = renderDoc(readFileSync(join(root, 'site/content', file), 'utf8'));
  return layout({
    title: `${doc.title} — Open Pattern Format`,
    description: doc.title,
    path,
    body: `<main id="main" class="prose narrow"><h1>${escapeHtml(doc.title)}</h1>${doc.html}</main>`,
  });
}
const legalPages = { 'legal-notice/': legalPage('legal-notice.md', 'legal-notice/'), 'privacy/': legalPage('privacy.md', 'privacy/') };

const notFound = layout({
  title: 'Not found — Open Pattern Format',
  description,
  path: '404',
  body: `<main id="main" class="prose narrow"><h1>Page not found</h1><p><a href="${base}">Go to the home page</a> or <a href="${base}spec/">read the spec</a>.</p></main>`,
});

// ---------------------------------------------------------------- write

rmSync(out, { recursive: true, force: true });
for (const dir of ['schema', 'taxonomy', ...Object.values(pages)]) mkdirSync(join(out, dir), { recursive: true });
writeFileSync(join(out, 'index.html'), homePage);
writeFileSync(join(out, '404.html'), notFound);
for (const [path, html] of Object.entries(legalPages)) {
  mkdirSync(join(out, path), { recursive: true });
  writeFileSync(join(out, path, 'index.html'), html);
}
mkdirSync(join(out, 'fonts'), { recursive: true });
writeFileSync(join(out, 'fonts/fonts.css'), fontCss + '\n');
for (const [src, name] of fontFiles) cpSync(src, join(out, 'fonts', name));
for (const pkgName of Object.keys(fontPackages)) {
  cpSync(join(root, 'node_modules/@fontsource-variable', pkgName, 'LICENSE'), join(out, 'fonts', `LICENSE-${pkgName}.txt`));
}
for (const [file, html] of Object.entries(docPages)) {
  writeFileSync(join(out, pages[file], 'index.html'), html);
  writeFileSync(join(out, file), readFileSync(join(root, file), 'utf8'));
}
mkdirSync(join(out, 'playground'), { recursive: true });
writeFileSync(join(out, 'playground/index.html'), playgroundPage);
await build({
  entryPoints: [join(root, 'site/playground/main.tsx')],
  outfile: join(out, 'playground/app.js'),
  bundle: true,
  minify: true,
  format: 'esm',
  target: 'es2022',
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
  legalComments: 'linked',
  logLevel: 'warning',
});
cpSync(join(root, 'site/public'), out, { recursive: true });
cpSync(join(root, 'examples'), join(out, 'examples'), { recursive: true });

// Every schema version under its $id name, and the current one as opf.schema.json.
for (const f of readdirSync(join(root, 'schema')).filter((f) => f.endsWith('.json'))) {
  const text = readFileSync(join(root, 'schema', f), 'utf8');
  const v = JSON.parse(text).$id.match(/opf-(\d+\.\d+\.\d+)\.json$/)[1];
  writeFileSync(join(out, `schema/opf-${v}.json`), text);
  if (f === 'opf.schema.json') writeFileSync(join(out, 'schema/opf.schema.json'), text);
}
// Every taxonomy version under its $id name, and the current one as opf-taxonomy.json.
for (const f of readdirSync(join(root, 'taxonomy')).filter((f) => f.endsWith('.json'))) {
  const text = readFileSync(join(root, 'taxonomy', f), 'utf8');
  writeFileSync(join(out, 'taxonomy', `opf-taxonomy-${JSON.parse(text).version}.json`), text);
  if (f === 'opf-taxonomy.json') writeFileSync(join(out, 'taxonomy/opf-taxonomy.json'), text);
}
writeFileSync(join(out, '.nojekyll'), '');

// Discovery: sitemap and robots for search engines, llms.txt for agents. All use canonical URLs.
const today = new Date().toISOString().slice(0, 10);
const urls = ['', ...Object.values(pages), 'playground/'];
writeFileSync(
  join(out, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${siteUrl}${u}</loc><lastmod>${today}</lastmod></url>`).join('\n')}
</urlset>
`,
);
writeFileSync(join(out, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}sitemap.xml\n`);
writeFileSync(
  join(out, 'llms.txt'),
  `# Open Pattern Format (OPF)

> OPF is an open JSON format for 2D garment (sewing) patterns: the cut pieces of a garment, every size they are graded into, how they are sewn together, and what each piece is, classified in the terms of a shared taxonomy. It is an open alternative to ASTM/AAMA DXF and a foundation for software agents that read, change, check and explain patterns. Current version: OPF ${version}, OPF Garment Taxonomy ${taxonomy.version}.

A document is plain JSON, validated by a JSON Schema (2020-12) plus the semantic rules in SPEC.md §11. Geometry uses SVG path semantics; seams are ranges of normalized arc length; every classification and seam records whether it was authored, derived or inferred.

## Specification

- [SPEC.md](${siteUrl}SPEC.md): the complete, normative OPF ${version} specification (Markdown)
- [JSON Schema](${siteUrl}schema/opf-${version}.json): structure of an OPF ${version} document
- [Worked example](${siteUrl}examples/minimal.opf.json): a small valid document with two pieces, two sizes, a seam and a topstitch

## Taxonomy

- [TAXONOMY.md](${siteUrl}TAXONOMY.md): the vocabulary for piece groups, roles and attributes, and garment categories and attributes
- [Taxonomy JSON](${siteUrl}taxonomy/opf-taxonomy-${taxonomy.version}.json): the same vocabulary, machine-readable

## Tools

- [Ecosystem map](${siteUrl}ECOSYSTEM.md): all tools, with installation, supported OPF versions and status
- [@open-patterns/opf-cli](https://www.npmjs.com/package/@open-patterns/opf-cli): one command to verify, summarize, convert and draw documents, made for agents too. \`npx @open-patterns/opf-cli verify --json pattern.opf.json\` after every change to a document; \`info pattern.opf.json\` instead of reading the large file; \`image pattern.opf.json --base -o pattern.png\` to look at it; \`schema\` and \`schema taxonomy\` for the structure and the vocabulary; \`dxf2opf\`, \`opf2dxf\` and \`opf2svg\` to convert. \`help <command>\` shows options and examples
- [@open-patterns/opf](https://www.npmjs.com/package/@open-patterns/opf): TypeScript types, JSON Schemas, taxonomy and validator. \`npm install @open-patterns/opf\`, then \`import { validate } from '@open-patterns/opf/validate'\`; \`validate(doc)\` returns \`{ valid, version, errors, warnings }\`. Run it after every change to a document
- [@open-patterns/dxf2opf](https://www.npmjs.com/package/@open-patterns/dxf2opf): converts an ASTM/AAMA DXF pattern to an OPF document. \`npx @open-patterns/dxf2opf pattern.dxf -o pattern.opf.json\`
- [@open-patterns/opf2dxf](https://www.npmjs.com/package/@open-patterns/opf2dxf): converts an OPF document to an ASTM/AAMA DXF pattern for pattern CAD systems. \`npx @open-patterns/opf2dxf pattern.opf.json -o pattern.dxf\`
- [@open-patterns/opf2svg](https://www.npmjs.com/package/@open-patterns/opf2svg): converts an OPF document to an SVG drawing, to look at a pattern or show it to a person. \`npx @open-patterns/opf2svg pattern.opf.json -o pattern.svg\`, or \`generateSVG(doc)\` as a library
- [@open-patterns/opf-react](https://www.npmjs.com/package/@open-patterns/opf-react): React viewer for OPF documents, for web apps in which people look at patterns. \`npm install @open-patterns/opf-react react\`, then \`<PatternViewer data={doc} />\` in a parent element with a height. Examples with code: https://open-patterns-org.github.io/opf-react/

## For people

- [Playground](${siteUrl}playground/): opens OPF and DXF files in the browser, without an upload. Send people there who want to look at a pattern without installing anything

## Optional

- [ROADMAP.md](${siteUrl}ROADMAP.md): planned versions
- [Repository](${repoUrl}): sources, checker (\`npm run check\`), issues
`,
);

console.log(`Built ${readdirSync(out).length} entries into dist/ (base ${base}, OPF ${version}, taxonomy ${taxonomy.version})`);
