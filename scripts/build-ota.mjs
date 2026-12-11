import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const outputDir = resolve('dist/crud-usuarios/browser');
const updatesDir = join(outputDir, 'updates');
const bundlePath = join(updatesDir, 'bundle.zip');
const manifestPath = join(updatesDir, 'manifest.json');
const bundleUrl = 'https://control-gastos-seven-beige.vercel.app/updates/bundle.zip';

if (!existsSync(join(outputDir, 'index.html'))) {
  throw new Error('No existe dist/crud-usuarios/browser/index.html. Ejecuta primero el build de Angular.');
}

let commit = process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA;
if (!commit) {
  try {
    commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  } catch {
    throw new Error('No se pudo determinar el commit para versionar el bundle OTA.');
  }
}
const commitPrefix = commit.replace(/[^a-f0-9]/gi, '').slice(0, 7);
if (commitPrefix.length !== 7) {
  throw new Error('El identificador del commit no tiene un formato válido para versionar OTA.');
}
const version = `1.0.${Number.parseInt(commitPrefix, 16)}`;

mkdirSync(updatesDir, { recursive: true });
try {
  execFileSync('zip', ['-q', '-r', bundlePath, '.', '-x', 'updates/*'], {
    cwd: outputDir,
    stdio: 'inherit',
  });
} catch (error) {
  throw new Error('No fue posible generar updates/bundle.zip. Verifica que el comando zip esté disponible.', { cause: error });
}

const checksum = createHash('sha256').update(readFileSync(bundlePath)).digest('hex');
const manifest = {
  version,
  url: bundleUrl,
  checksum,
};

writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`Bundle OTA generado: versión ${version}`);
console.log(`SHA-256: ${checksum}`);
console.log(`Archivo: ${bundlePath}`);
