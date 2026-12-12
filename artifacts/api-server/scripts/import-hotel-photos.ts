import { spawn } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ObjectStorageService, objectStorageClient } from '../src/lib/objectStorage.ts';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const workspaceRoot = resolve(scriptDir, '../../..');
const webRoot = join(workspaceRoot, 'artifacts/bangkok-travel-guide');
const sourceVideoDirectory = join(webRoot, 'public/hotel-video-snapshots');
const uploadedAgodaIds = new Set(
  JSON.parse(readFileSync(join(webRoot, 'src/data/uploaded-agoda-hotel-photo-ids.json'), 'utf8')) as string[],
);
const fallbackVideoSlugByAgodaId = new Map([
  ['agoda-goldenfoyersuvarnabhumiairporthotel', 'golden-foyer-suvarnabhumi-airport-hotel'],
]);
const publicPaths = new ObjectStorageService().getPublicObjectSearchPaths();
const archiveArguments = process.argv.slice(2);
const dryRun = archiveArguments.includes('--dry-run');
const limitArgument = archiveArguments.find((argument) => argument.startsWith('--limit='));
const limit = limitArgument ? Number(limitArgument.slice('--limit='.length)) : undefined;
const archives = archiveArguments.filter((argument) => !argument.startsWith('--')).map((path) => resolve(path));

function parsePublicSearchPath(path: string): { bucketName: string; prefix: string } {
  if (path.startsWith('gs://')) {
    const url = new URL(path);
    return {
      bucketName: url.hostname,
      prefix: url.pathname.replace(/^\/+|\/+$/g, ''),
    };
  }
  const [bucketName, ...prefixParts] = path.replace(/^\/+|\/+$/g, '').split('/');
  if (!bucketName) throw new Error('The public App Storage path does not include a bucket.');
  return { bucketName, prefix: prefixParts.join('/') };
}

function collectProcessOutput(command: string, args: string[], input?: Buffer): Promise<Buffer> {
  return new Promise((resolveOutput, rejectOutput) => {
    const child = spawn(command, args, { stdio: ['pipe', 'pipe', 'pipe'] });
    const output: Buffer[] = [];
    const errors: Buffer[] = [];
    let outputBytes = 0;
    child.stdout.on('data', (chunk: Buffer) => {
      outputBytes += chunk.length;
      if (outputBytes > 20 * 1024 * 1024) {
        child.kill('SIGKILL');
        rejectOutput(new Error(`${command} output exceeded the per-image limit.`));
        return;
      }
      output.push(chunk);
    });
    child.stderr.on('data', (chunk: Buffer) => {
      if (Buffer.concat(errors).length < 16 * 1024) errors.push(chunk);
    });
    child.on('error', rejectOutput);
    child.on('close', (code) => {
      if (code === 0) resolveOutput(Buffer.concat(output));
      else rejectOutput(new Error(`${command} failed: ${Buffer.concat(errors).toString('utf8').slice(0, 2000)}`));
    });
    if (input) child.stdin.end(input);
    else child.stdin.end();
  });
}

function parseArchive(zipPath: string): Promise<string[]> {
  return collectProcessOutput('unzip', ['-Z', '-1', zipPath]).then((result) => (
    result.toString('utf8').split(/\r?\n/).filter(Boolean)
  ));
}

type ImportTask = { archive: string; entry: string; target: string; group: 'video' | 'agoda' };

async function makeWebp(task: ImportTask, videoTasksBySlug: Map<string, ImportTask>): Promise<Buffer> {
  let png = await collectProcessOutput('unzip', ['-p', task.archive, task.entry]);
  if (png.length === 0) {
    const agodaId = task.entry.slice(0, -'.png'.length);
    const fallbackSlug = fallbackVideoSlugByAgodaId.get(agodaId);
    const fallbackTask = fallbackSlug ? videoTasksBySlug.get(fallbackSlug) : undefined;
    if (!fallbackTask) throw new Error(`Archive entry ${task.entry} is empty and has no exact hotel-photo match.`);
    png = await collectProcessOutput('unzip', ['-p', fallbackTask.archive, fallbackTask.entry]);
  }
  if (png.length < 8 || png.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') {
    throw new Error(`Archive entry ${task.entry} is not a valid PNG.`);
  }
  return collectProcessOutput('magick', [
    'png:-',
    '-strip',
    '-resize',
    '1600x1600>',
    '-quality',
    '88',
    'webp:-',
  ], png);
}

async function uploadCleanedPhotos(cleanedDirectory: string): Promise<void> {
  const tasks: { path: string; filename: string; group: 'video' | 'agoda' }[] = [];
  for (const group of ['video', 'agoda'] as const) {
    const groupDirectory = join(cleanedDirectory, group);
    const filenames = readdirSync(groupDirectory).filter((name) => name.endsWith('.webp'));
    for (const filename of filenames) {
      if (!/^[a-z0-9-]+\.webp$/.test(filename)) {
        throw new Error(`Unexpected cleaned image name: ${filename}`);
      }
      const path = join(groupDirectory, filename);
      const image = readFileSync(path);
      if (image.length < 12 || image.toString('ascii', 0, 4) !== 'RIFF' || image.toString('ascii', 8, 12) !== 'WEBP') {
        throw new Error(`Cleaned image is not a valid WebP: ${path}`);
      }
      tasks.push({ path, filename, group });
    }
  }

  const videoCount = tasks.filter((task) => task.group === 'video').length;
  const agodaCount = tasks.length - videoCount;
  if (videoCount !== 615 || agodaCount !== uploadedAgodaIds.size || tasks.length !== 752) {
    throw new Error(`Expected 615 hotel images and ${uploadedAgodaIds.size} Agoda images; found ${videoCount} and ${agodaCount}.`);
  }
  console.log(`Validated ${tasks.length} cleaned WebP files: ${videoCount} hotel cards and ${agodaCount} Agoda records.`);
  if (dryRun) return;

  if (!publicPaths[0]) {
    throw new Error('No public App Storage path is configured for this environment.');
  }
  const { bucketName, prefix } = parsePublicSearchPath(publicPaths[0]);
  const bucket = objectStorageClient.bucket(bucketName);
  let nextTask = 0;
  let uploaded = 0;
  let failure: unknown;
  const workers = Array.from({ length: 4 }, async () => {
    while (failure === undefined) {
      const index = nextTask++;
      if (index >= tasks.length) return;
      const task = tasks[index];
      try {
        const objectName = [prefix, 'hotel-photos/cleaned', task.group, task.filename].filter(Boolean).join('/');
        await bucket.file(objectName).save(readFileSync(task.path), {
          resumable: false,
          metadata: {
            contentType: 'image/webp',
            cacheControl: 'public, max-age=3600',
          },
        });
        uploaded += 1;
        if (uploaded % 25 === 0 || uploaded === tasks.length) {
          console.log(`Uploaded ${uploaded}/${tasks.length} cleaned images.`);
        }
      } catch (error) {
        failure = error;
      }
    }
  });
  await Promise.all(workers);
  if (failure !== undefined) throw failure;
  console.log(`Finished uploading ${uploaded} cleaned images to App Storage.`);
}

async function main(): Promise<void> {
  const cleanedDirectoryArgument = archiveArguments.find((argument) => argument.startsWith('--cleaned-dir='));
  if (cleanedDirectoryArgument) {
    if (archives.length > 0) throw new Error('Do not pass ZIP paths with --cleaned-dir.');
    await uploadCleanedPhotos(resolve(cleanedDirectoryArgument.slice('--cleaned-dir='.length)));
    return;
  }
  if (archives.length === 0) {
    throw new Error('Pass one or more ZIP paths; use --dry-run to validate without uploading.');
  }
  if (limit !== undefined && (!Number.isInteger(limit) || limit < 1)) {
    throw new Error('--limit must be a positive whole number.');
  }

  const videoSlugs = new Set(
    readdirSync(sourceVideoDirectory)
      .filter((name) => name.endsWith('.webp'))
      .map((name) => name.slice(0, -'.webp'.length)),
  );
  const tasks: ImportTask[] = [];
  const seenNames = new Set<string>();

  for (const archive of archives) {
    for (const entry of await parseArchive(archive)) {
      if (!entry.toLowerCase().endsWith('.png')) {
        throw new Error(`Unexpected non-PNG archive entry: ${entry}`);
      }
      if (entry.includes('/') || entry.includes('\\') || entry === '.' || entry === '..') {
        throw new Error(`Unsafe archive path: ${entry}`);
      }
      const stem = entry.slice(0, -'.png'.length);
      if (!/^[a-z0-9-]+$/.test(stem)) throw new Error(`Unexpected image name: ${entry}`);
      if (seenNames.has(stem)) throw new Error(`Duplicate image filename across archives: ${stem}`);
      seenNames.add(stem);

      if (videoSlugs.has(stem)) {
        tasks.push({
          archive,
          entry,
          target: `hotel-photos/video/${stem}.webp`,
          group: 'video',
        });
      } else if (uploadedAgodaIds.has(stem)) {
        tasks.push({
          archive,
          entry,
          target: `hotel-photos/agoda/${stem}.webp`,
          group: 'agoda',
        });
      } else {
        throw new Error(`No hotel record matches image ${entry}`);
      }
    }
  }

  const videoCount = tasks.filter((task) => task.group === 'video').length;
  const agodaCount = tasks.length - videoCount;
  if (videoCount !== 615 || agodaCount !== uploadedAgodaIds.size || tasks.length !== 752) {
    throw new Error(`Expected 615 hotel images and ${uploadedAgodaIds.size} Agoda images; found ${videoCount} and ${agodaCount}.`);
  }
  const selectedTasks = limit === undefined ? tasks : tasks.slice(0, limit);
  const videoTasksBySlug = new Map(
    tasks.filter((task) => task.group === 'video').map((task) => [task.entry.slice(0, -'.png'.length), task]),
  );
  const fallbackTasks = tasks.filter((task) => fallbackVideoSlugByAgodaId.has(task.entry.slice(0, -'.png'.length)));
  if (fallbackTasks.length !== 1) {
    throw new Error(`Expected one empty Agoda image with an exact hotel-photo match; found ${fallbackTasks.length}.`);
  }
  const sample = await makeWebp(selectedTasks[0], videoTasksBySlug);
  if (sample.length === 0) throw new Error('Image conversion returned an empty file.');
  const fallbackSample = await makeWebp(fallbackTasks[0], videoTasksBySlug);
  if (fallbackSample.length === 0) throw new Error('The matched hotel-photo fallback converted to an empty file.');
  console.log(`Validated ${tasks.length} PNGs: ${videoCount} hotel cards and ${agodaCount} Agoda records.`);
  console.log(`ImageMagick converted a sample to ${sample.length} WebP bytes.`);
  console.log('One empty Agoda archive entry will use the same hotel’s supplied hotel-card photo.');
  if (dryRun) return;

  if (!publicPaths[0]) {
    throw new Error('No public App Storage path is configured for this environment.');
  }
  const { bucketName, prefix } = parsePublicSearchPath(publicPaths[0]);
  const bucket = objectStorageClient.bucket(bucketName);
  let nextTask = 0;
  let uploaded = 0;
  let failure: unknown;
  const concurrency = 4;
  const workers = Array.from({ length: concurrency }, async () => {
    while (failure === undefined) {
      const index = nextTask++;
      if (index >= selectedTasks.length) return;
      const task = selectedTasks[index];
      try {
        const webp = await makeWebp(task, videoTasksBySlug);
        const objectName = [prefix, task.target].filter(Boolean).join('/');
        await bucket.file(objectName).save(webp, {
          resumable: false,
          metadata: {
            contentType: 'image/webp',
            cacheControl: 'public, max-age=3600',
          },
        });
        uploaded += 1;
        if (uploaded % 25 === 0 || uploaded === selectedTasks.length) {
          console.log(`Uploaded ${uploaded}/${selectedTasks.length} images.`);
        }
      } catch (error) {
        failure = error;
      }
    }
  });
  await Promise.all(workers);
  if (failure !== undefined) throw failure;
  console.log(`Finished uploading ${uploaded} optimized images to App Storage.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'Hotel photo import failed.');
  process.exitCode = 1;
});
