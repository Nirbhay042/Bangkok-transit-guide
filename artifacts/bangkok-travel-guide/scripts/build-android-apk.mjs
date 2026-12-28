import { accessSync, copyFileSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const artifactDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workspaceDirectory = path.resolve(artifactDirectory, '../..');
const androidDirectory = path.join(artifactDirectory, 'android');
const sdkDirectory = path.resolve(
  process.env.ANDROID_SDK_ROOT || path.join(workspaceDirectory, 'generated-artifacts/android-sdk'),
);
const offlineManifestPath = path.join(artifactDirectory, 'dist/public/offline-assets.json');
const expectedSdkFiles = [
  path.join(sdkDirectory, 'platforms/android-36/android.jar'),
  path.join(sdkDirectory, 'build-tools/36.0.0/zipalign'),
];
const androidVersionCode = process.env.ANDROID_APP_VERSION_CODE
  ? Number(process.env.ANDROID_APP_VERSION_CODE)
  : Math.floor(Date.now() / 1_000);
if (!Number.isSafeInteger(androidVersionCode) || androidVersionCode < 2 || androidVersionCode > 2_100_000_000) {
  throw new Error('ANDROID_APP_VERSION_CODE must be an integer from 2 to 2100000000.');
}
const javaStoreDirectory = '/nix/store';
const javaCandidates = [
  process.env.JAVA_HOME,
  ...readdirSync(javaStoreDirectory)
    .filter((name) => /-openjdk-21(?:[.-]|$)/.test(name) && !name.includes('-debug'))
    .sort()
    .reverse()
    .map((name) => path.join(javaStoreDirectory, name)),
].filter(Boolean);
const javaHome = javaCandidates.find((candidate) => existsSync(path.join(candidate, 'bin/java')));
if (!javaHome) {
  throw new Error('A Java 21 runtime is required to build the Android APK.');
}

for (const name of ['ANDROID_KEYSTORE_BASE64', 'ANDROID_KEYSTORE_PASSWORD', 'ANDROID_KEY_PASSWORD']) {
  if (!process.env[name]) {
    throw new Error(`Missing ${name}; the Android APK must be signed before it can be installed.`);
  }
}

try {
  accessSync(offlineManifestPath);
} catch {
  throw new Error('Build the website first so the offline asset pack can be included in the Android APK.');
}

for (const sdkFile of expectedSdkFiles) {
  try {
    accessSync(sdkFile);
  } catch {
    throw new Error(`Android SDK file is missing: ${path.relative(workspaceDirectory, sdkFile)}.`);
  }
}

const propertiesPath = path.join(androidDirectory, 'local.properties');
const escapedSdkDirectory = sdkDirectory.replaceAll('\\', '\\\\').replaceAll(':', '\\:');
writeFileSync(propertiesPath, `sdk.dir=${escapedSdkDirectory}\n`);

const gradle = spawnSync('./gradlew', [
  ':app:assembleRelease',
  '--no-daemon',
  `-PandroidVersionCode=${androidVersionCode}`,
], {
  cwd: androidDirectory,
  env: {
    ...process.env,
    JAVA_HOME: javaHome,
    PATH: `${path.join(javaHome, 'bin')}:${process.env.PATH || ''}`,
    ANDROID_HOME: sdkDirectory,
    ANDROID_SDK_ROOT: sdkDirectory,
  },
  stdio: 'inherit',
});

if (gradle.error) throw gradle.error;
if (gradle.status !== 0) throw new Error(`Android release build failed with exit code ${gradle.status}.`);

const apkPath = path.join(androidDirectory, 'app/build/outputs/apk/release/app-release.apk');
const apkSize = statSync(apkPath).size;
if (apkSize < 1_000_000) throw new Error('The generated Android APK is unexpectedly small.');

for (const publicDirectory of [
  path.join(artifactDirectory, 'dist/public/downloads'),
  path.join(artifactDirectory, 'public/downloads'),
]) {
  mkdirSync(publicDirectory, { recursive: true });
  copyFileSync(apkPath, path.join(publicDirectory, 'bangkok-transit-guide.apk'));
}

console.log(`Created signed Android APK v${androidVersionCode} (${(apkSize / 1_000_000).toFixed(1)} MB) at /downloads/bangkok-transit-guide.apk.`);
