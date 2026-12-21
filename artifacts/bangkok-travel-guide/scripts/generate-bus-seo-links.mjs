import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createServer } from 'vite';

process.env.NODE_ENV = 'production';
process.env.PORT ||= '25833';
process.env.BASE_PATH ||= '/';

const projectRoot = process.cwd();
const routesPath = path.join(projectRoot, 'src/data/bangkok-bus-routes.json');
const linksPath = path.join(projectRoot, 'public/bus-seo-links.json');
const routeData = JSON.parse(await readFile(routesPath, 'utf8'));
const vite = await createServer({
  configFile: path.join(projectRoot, 'vite.config.ts'),
  server: { middlewareMode: true },
  appType: 'custom',
  optimizeDeps: { noDiscovery: true, include: [] },
});

try {
  const { buildBusSeoIndex } = await vite.ssrLoadModule('/src/lib/bus-seo.ts');
  const index = buildBusSeoIndex(routeData);
  await writeFile(linksPath, `${JSON.stringify(index.featuredLinks, null, 2)}\n`);
  console.log(`Generated homepage links for ${index.routePages.length} routes, ${index.stopPages.length} stops, and ${index.journeyPages.length} source-supported journeys.`);
} finally {
  await vite.close();
}
