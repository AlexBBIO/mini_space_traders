// Puts the files in src/ together into one self-contained page. src/page.html lists every file, in order.
//   node build.js            dist/index.html, the web page, and dist/game.html, the same without the outer <html> wrapper (the form the Claude artifact publisher takes)
//   node build.js --desktop  dist/desktop/index.html, for the desktop app: the same page without the test hook and with its fonts inside, so it plays offline
const fs = require('fs'), path = require('path'), vm = require('vm');
const WEB_ONLY = ['js/test-hook.js'];
const HEAD = '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n' +
  '<style>:root{color-scheme:dark;padding:env(safe-area-inset-top,0px) 0 env(safe-area-inset-bottom,0px)}html{box-sizing:border-box}' +
  'body{margin:0;font:14px system-ui,-apple-system,"Segoe UI",sans-serif}img{max-width:100%}[hidden]{display:none!important}</style>\n</head>\n<body>\n';
const FONT_LINK = /<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com[^>]*>\n/;
const fonts = () => '<style>\n' + [['Figtree', 'figtree', '300 900'], ['Unbounded', 'unbounded', '200 900']].map(([family, file, weights]) =>
  `@font-face { font-family: "${family}"; font-weight: ${weights}; src: url(data:font/woff2;base64,${fs.readFileSync(path.join(__dirname, 'src/fonts', file + '.woff2'), 'base64')}) format("woff2"); }\n`).join('') + '</style>\n';
const read = file => fs.readFileSync(path.join(__dirname, 'src', file), 'utf8').replace(/\r\n/g, '\n');

function body(desktop) {
  const listed = new Set(), functions = new Map();
  let html = read('page.html').replace(/^\{\{(.+)\}\}\n/gm, (_, file) => {
    listed.add(file); const text = read(file);
    if (file.endsWith('.js')) {
      new vm.Script(text, { filename: 'src/' + file }); // a syntax error is reported against the source file
      // The scripts share one scope. A repeated const or let is an error in itself, but a repeated function would silently replace the first.
      for (const [, name] of text.matchAll(/^(?:async )?function\*? (\w+)/gm)) {
        if (functions.has(name)) throw new Error(`function ${name} is defined in both ${functions.get(name)} and ${file}`);
        functions.set(name, file);
      }
    }
    return desktop && WEB_ONLY.includes(file) ? '' : text;
  });
  for (const dir of ['css', 'html', 'js']) for (const name of fs.readdirSync(path.join(__dirname, 'src', dir)))
    if (!listed.has(dir + '/' + name)) throw new Error(`src/${dir}/${name} is not listed in src/page.html`);
  new vm.Script(html.match(/<script>([\s\S]*?)<\/script>/)[1], { filename: 'the scripts put together' });
  if (desktop) {
    if (!FONT_LINK.test(html)) throw new Error('src/page.html no longer has the Google Fonts link that the desktop build replaces');
    html = html.replace(FONT_LINK, fonts);
  }
  return html;
}
function write(file, text) {
  const to = path.join(__dirname, 'dist', file); fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, text); console.log('dist/' + file + ' written (' + Buffer.byteLength(text) + ' bytes)');
}
const page = html => HEAD + html + '\n</body>\n</html>\n';
if (process.argv.includes('--desktop')) write('desktop/index.html', page(body(true)));
else { const html = body(false); write('game.html', html); write('index.html', page(html)); }
