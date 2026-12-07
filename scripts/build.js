import { build } from 'esbuild';
import { cp, mkdir, readFile } from 'node:fs/promises';

await mkdir('dist', { recursive: true });
await build({
  entryPoints: ['src/app.js'],
  outfile: 'dist/app.js',
  bundle: true,
  minify: true,
  format: 'esm',
  target: 'es2022',
  legalComments: 'eof',
  footer: { js: '/* gl-matrix\n' + await readFile('node_modules/gl-matrix/LICENSE.md', 'utf8') + '\n*/' },
});
await cp('index.html', 'dist/index.html');
await cp('src/style.css', 'dist/style.css');
