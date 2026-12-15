import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const resolveModule = createRequire(import.meta.url);

function loadTsx(file, resolve) {
  const source = fs.readFileSync(path.join(import.meta.dirname, '..', file), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  const compiled = { exports: {} };
  new Function('require', 'module', 'exports', outputText)(resolve, compiled, compiled.exports);
  return compiled.exports;
}

const { PhotoGallery } = loadTsx('src/components/photo-gallery.tsx', name => name.endsWith('.module.css') ? { default: new Proxy({}, { get: (_, key) => String(key) }) } : resolveModule(name));
const photos = Array.from({ length: 6 }, (_, i) => ({ src: `https://media.example.test/${i}/full.webp`, thumbnail: `https://media.example.test/${i}/thumb.webp` }));
for (const allowFullscreen of [true, false]) {
  const html = renderToStaticMarkup(React.createElement(PhotoGallery, { photos, title: 'Example ad', allowFullscreen }));
  const images = [...html.matchAll(/<img\b[^>]*>/g)].map(match => match[0]);
  for (const [index, photo] of photos.entries()) {
    const slide = images.find(tag => tag.includes(`src="${photo.src}"`));
    assert.ok(slide, 'Every full-size image must be discoverable before JavaScript or interaction');
    assert.ok(slide.includes(`alt="Example ad — picture ${index + 1}"`));
    assert.ok(slide.includes(`loading="${index === 0 ? 'eager' : 'lazy'}"`));
    assert.equal(/\bhidden=""/.test(slide), index > 0, 'Only the selected slide is visible');
  }
}
console.log('Gallery: all six full-size images in server HTML; first eager, remaining slides lazy.');

let ad;
const city = { name: 'Auburn', href: '/browse/us/alabama/auburn' };
const service = { name: 'Services', slug: 'automotive-services' };
const { generateMetadata } = loadTsx('src/app/browse/[[...location]]/page.tsx', name => {
  if (name.endsWith('/areas')) return { countries: [{ code: 'us', name: 'United States', href: '/browse/us', regions: [{ name: 'Alabama', href: '/browse/us/alabama', cities: [city] }] }] };
  if (name.endsWith('/service-groups')) return { serviceGroups: [{ services: [service] }] };
  if (name.endsWith('/public-data')) return { getAd: async () => ad };
  if (name.endsWith('/seo')) return { getSeo: async () => ({ settings: { indexing: { adMaxAgeDays: 0 } } }), excerpt: text => text, pageMetadata: input => input };
  if (name.startsWith('.')) return {};
  return resolveModule(name);
});

(async () => {
  const params = { params: Promise.resolve({ location: ['us', 'alabama', 'auburn', service.slug, '1001'] }) };
  ad = null;
  await assert.rejects(generateMetadata(params), /temporarily unavailable/, 'Temporary API failures must not produce noindex metadata');
  ad = 'missing';
  assert.equal((await generateMetadata(params)).robots.index, false, 'Removed ads remain excluded');
  ad = { post: { id: '1001', title: 'Example ad', description: 'Example description', created_at: new Date().toISOString(), category_slug: service.slug }, images: [{ variants: { full: { url: photos[0].src } } }] };
  const metadata = await generateMetadata(params);
  assert.equal(metadata.noindex, false);
  assert.equal(metadata.image, photos[0].src);
  console.log('Ad metadata: temporary API failure throws; missing ads excluded; available ads eligible.');
})().catch(error => { console.error(error); process.exitCode = 1; });
