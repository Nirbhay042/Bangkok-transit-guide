import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const artifactDirectory = path.resolve(scriptDirectory, '..');
const publicDirectory = path.join(artifactDirectory, 'dist', 'public');
const serviceWorkerPath = path.join(publicDirectory, 'service-worker.js');
const outputPath = path.join(publicDirectory, 'offline-assets.json');
const supportedExtensions = new Set([
  '.avif',
  '.css',
  '.gif',
  '.html',
  '.jpeg',
  '.jpg',
  '.js',
  '.json',
  '.mp4',
  '.png',
  '.svg',
  '.webmanifest',
  '.webm',
  '.webp',
  '.woff',
  '.woff2',
]);

const serviceWorker = readFileSync(serviceWorkerPath, 'utf8');
const cacheName = serviceWorker.match(/const CACHE_NAME = ['"]([^'"]+)['"]/u)?.[1];
if (!cacheName) throw new Error('Could not find CACHE_NAME in the built service worker.');

const assets = [];

function addDirectory(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolutePath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      addDirectory(absolutePath);
      continue;
    }

    const extension = path.extname(entry.name).toLowerCase();
    if (!supportedExtensions.has(extension)) continue;

    const relativePath = path.relative(publicDirectory, absolutePath).split(path.sep).join('/');
    if (relativePath === 'service-worker.js' || relativePath === 'offline-assets.json') continue;
    assets.push({ url: relativePath, bytes: statSync(absolutePath).size });
  }
}

addDirectory(publicDirectory);
assets.sort((left, right) => left.url.localeCompare(right.url));

const totalBytes = assets.reduce((total, asset) => total + asset.bytes, 0);
const revision = createHash('sha256').update(JSON.stringify(assets)).digest('hex');
writeFileSync(outputPath, `${JSON.stringify({ cacheName, revision, totalBytes, assets }, null, 2)}\n`);
console.log(`Generated offline asset pack: ${assets.length} files, ${(totalBytes / 1_048_576).toFixed(1)} MiB.`);
