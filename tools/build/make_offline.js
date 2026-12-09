// KalıpStüdyo Pro — çevrimdışı derleme
// Kullanım:  cd tools/build && npm install && node make_offline.js [../../kalip_studyosu.html]
// Yaptığı: HTML'deki Tailwind CDN, Lucide CDN ve Google Fonts bağlantılarını kaldırır; yerine
//   - yalnızca dosyada kullanılan Tailwind sınıflarını içeren derlenmiş CSS,
//   - gömülü (base64) Inter ve JetBrains Mono yazı tipleri (latin + latin-ext: Türkçe karakterler dahil),
//   - gömülü Lucide ikon kütüphanesi
// koyar. Betik tekrar çalıştırılabilir (işaretçiler arasındaki bloğu yeniler). HTML'e yeni Tailwind sınıfı
// eklediğinizde yeniden çalıştırın.
const fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os');
const htmlPath = path.resolve(process.argv[2] || path.join(__dirname, '../../kalip_studyosu.html'));
const nm = path.join(__dirname, 'node_modules');
let html = fs.readFileSync(htmlPath, 'utf8');

const CSS_RE = /<!--VENDOR-CSS-->[\s\S]*?<!--\/VENDOR-CSS-->/;
const JS_RE = /<!--VENDOR-JS-->[\s\S]*?<!--\/VENDOR-JS-->/;
const ORIG = [
  /[ \t]*<script src="https:\/\/cdn\.tailwindcss\.com[^"]*"><\/script>\r?\n?/,
  /[ \t]*<script src="https:\/\/unpkg\.com\/lucide[^"]*"><\/script>\r?\n?/,
  /[ \t]*<link rel="preconnect" href="https:\/\/fonts\.[a-z.]+"[^>]*>\r?\n?/g,
  /[ \t]*<link href="https:\/\/fonts\.googleapis\.com[^"]*"[^>]*>\r?\n?/
];

// 1) Tailwind taraması için eski gömülü blokları ve CDN etiketlerini atılmış kopya
let scan = html.replace(CSS_RE, '').replace(JS_RE, '');
ORIG.forEach(r => { scan = scan.replace(r, ''); });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kalip-'));
fs.writeFileSync(path.join(tmp, 'scan.html'), scan);
fs.writeFileSync(path.join(tmp, 'in.css'), '@tailwind base;\n@tailwind components;\n@tailwind utilities;\n');
cp.execFileSync(process.execPath, [path.join(nm, 'tailwindcss/lib/cli.js'), '-i', path.join(tmp, 'in.css'), '-o', path.join(tmp, 'out.css'), '--content', path.join(tmp, 'scan.html'), '--minify'], { stdio: 'inherit', cwd: __dirname });
const twCss = fs.readFileSync(path.join(tmp, 'out.css'), 'utf8');

// 2) Yazı tipleri (base64)
const RANGES = {
  latin: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
  'latin-ext': 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF'
};
const faces = [];
[['Inter', 'inter', [400, 500, 600, 700]], ['JetBrains Mono', 'jetbrains-mono', [400, 500]]].forEach(([fam, pkg, weights]) => {
  weights.forEach(w => ['latin-ext', 'latin'].forEach(sub => {
    const f = path.join(nm, '@fontsource', pkg, 'files', `${pkg}-${sub}-${w}-normal.woff2`);
    const b64 = fs.readFileSync(f).toString('base64');
    faces.push(`@font-face{font-family:'${fam}';font-style:normal;font-display:swap;font-weight:${w};src:url(data:font/woff2;base64,${b64}) format('woff2');unicode-range:${RANGES[sub]}}`);
  }));
});

// 3) Lucide
const lucide = fs.readFileSync(path.join(nm, 'lucide/dist/umd/lucide.min.js'), 'utf8').replace(/\/\/# sourceMappingURL=.*$/m, '');
if (/<\/script/i.test(lucide)) throw new Error('lucide içinde </script> var');

const cssBlock = `<!--VENDOR-CSS-->\n  <style id="vendor-css">${faces.join('')}\n${twCss}</style>\n  <!--/VENDOR-CSS-->`;
const jsBlock = `<!--VENDOR-JS-->\n  <script id="vendor-lucide">${lucide}</script>\n  <!--/VENDOR-JS-->`;

// 4) Yerleştir
if (CSS_RE.test(html)) html = html.replace(CSS_RE, () => cssBlock);
else { ORIG.forEach(r => { html = html.replace(r, ''); }); html = html.replace(/<style>/, () => cssBlock + '\n  <style>'); }
if (JS_RE.test(html)) html = html.replace(JS_RE, () => jsBlock);
else html = html.replace(/(<script>\s*\n\s*\/\/ =+\s*\n\s*\/\/ FABRIC TYPES)/, (m) => jsBlock + '\n  ' + m);
if (!JS_RE.test(html) || !CSS_RE.test(html)) throw new Error('Gömme işaretçileri yerleştirilemedi');

fs.writeFileSync(htmlPath, html);
const ext = (html.match(/(?:src|href)="https?:\/\/[^"]+"/g) || []);
console.log(`Tamam: ${(html.length / 1024).toFixed(0)} KB. Dış bağlantı kalan: ${ext.length ? ext.join(', ') : 'yok'}`);
