import { build } from 'esbuild';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = resolve(root, 'Birdistic.html');
const options = { bundle: true, write: false, minify: true, target: 'es2022', legalComments: 'inline' };
const workers = [
  resolve(root, 'src/audio/syrinx-worklet.js'),
  resolve(root, 'src/driver/song-transcription-worker.js'),
];

// A data URL lets the worklet load from an offline file origin.
const workerCode = await Promise.all(workers.map(async entry => {
  const result = await build({ ...options, entryPoints: [entry], format: 'esm' });
  return result.outputFiles[0].text;
}));
const inlineWorkers = {
  name: 'inline-web-audio-and-analysis',
  setup(bundler) {
    bundler.onLoad({ filter: /(?:audio-engine|song-transcription)\.js$/ }, async ({ path }) => {
      const source = await readFile(path, 'utf8');
      const url = /new URL\(\s*(['"])([^'"]+)\1\s*,\s*import\.meta\.url\s*\)(?:\.href)?/g;
      const contents = source.replace(url, (expression, _quote, relative) => {
        const index = workers.indexOf(resolve(dirname(path), relative));
        if (index < 0) throw new Error('Unknown standalone asset: ' + relative);
        return '__embeddedSongbirdScript(' + index + ')';
      });
      return { contents, loader: 'js', resolveDir: dirname(path) };
    });
  },
};
const bundle = await build({
  ...options,
  entryPoints: [resolve(root, 'src/main.js')],
  format: 'iife',
  plugins: [inlineWorkers],
});
const bootstrap = [
  'const __embeddedSongbirdScript = (() => {',
  '  const sources = ' + JSON.stringify(workerCode) + ';',
  '  const urls = [];',
  '  return i => urls[i] ??= i === 0 ? "data:text/javascript;charset=utf-8," + encodeURIComponent(sources[i]) : URL.createObjectURL(new Blob([sources[i]], {type:"text/javascript"}));',
  '})();',
].join('\n');
let html = await readFile(resolve(root, 'index.html'), 'utf8');
const js = (bootstrap + '\n' + bundle.outputFiles[0].text).replace(/<\/script/gi, '<\\/script');
const scriptTag = /<script type="module" src="\.\/src\/main\.js"><\/script>/;
if (!scriptTag.test(html)) throw new Error('The main module is missing from index.html');
html = html.replace(scriptTag, () => '<script>' + js + '</script>');

for (const [link, href] of html.matchAll(/<link rel="stylesheet" href="([^"]+)"\s*\/?>/g)) {
  const sheet = await build({
    ...options, entryPoints: [resolve(root, href)],
    loader: { '.woff2': 'dataurl', '.webp': 'dataurl', '.png': 'dataurl', '.svg': 'dataurl' },
  });
  html = html.replace(link, () => '<style>' + sheet.outputFiles[0].text + '</style>');
}

// The public directory accompanies a hosted release. A single-file release
// carries those same notices even when it is copied away from its folder.
const noticesDir = resolve(root, 'public/licenses');
const names = (await readdir(noticesDir)).filter(name => name.endsWith('.txt')).sort();
const licenses = await Promise.all(names.map(name => readFile(resolve(noticesDir, name), 'utf8')));
const notices = licenses.join('\n\n').replace(/<\/script/gi, '<\\/script');
html = html.replace('</body>', () => '<script type="text/plain" id="third-party-notices">\n' + notices + '\n</script>\n</body>');
await writeFile(output, html);
console.log('Built Birdistic.html (' + Math.round(Buffer.byteLength(html) / 1024) + ' KiB)');
