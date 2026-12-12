import {cp, mkdir, writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const dest = resolve(root, 'dist');
const files = [
  'index.html', 'styles.css', 'app.js', 'auth.js', 'auth-model.mjs', 'model.mjs', 'icons.mjs',
  'weekly-scene.js', 'weekly-scene-fallback.js', 'scene-data.mjs', 'assets', 'vendor'
];
await mkdir(dest, {recursive: true});
for (const path of files) await cp(resolve(root, path), resolve(dest, path), {recursive: true});
const commit = process.env.GITHUB_SHA || execFileSync('git', ['rev-parse', 'HEAD'], {cwd: root, encoding: 'utf8'}).trim();
await writeFile(resolve(dest, 'version.json'), JSON.stringify({commit}) + '\n');
console.log('Готово: dist · ' + commit);
