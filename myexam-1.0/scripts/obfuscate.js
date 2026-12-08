// npm run build:protected  ->  menghasilkan folder dist/ yang ter-obfuscate
const fs = require('fs');
const path = require('path');
let JavaScriptObfuscator;
try {
  JavaScriptObfuscator = require('javascript-obfuscator');
} catch {
  console.error('Install dulu: npm install');
  process.exit(1);
}

const SRC = path.join(__dirname, '..', 'src');
const OUT = path.join(__dirname, '..', 'dist');

const OPTIONS = {
  target: 'node',
  compact: true,
  identifierNamesGenerator: 'hexadecimal',
  stringArray: true,
  stringArrayEncoding: ['base64'],
  splitStrings: true,
  splitStringsChunkLength: 8,
  controlFlowFlattening: false,
  deadCodeInjection: false,
  reservedStrings: ['^myexam', '^LICENSE', '^©'], // watermark tetap terbaca sebagai bukti
};

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]
  );
}

fs.rmSync(OUT, { recursive: true, force: true });
for (const file of walk(SRC)) {
  const rel = path.relative(SRC, file);
  const dest = path.join(OUT, 'src', rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const code = fs.readFileSync(file, 'utf8');
  fs.writeFileSync(dest, JavaScriptObfuscator.obfuscate(code, OPTIONS).getObfuscatedCode());
  console.log('obfuscated:', rel);
}
fs.cpSync(path.join(__dirname, '..', 'public'), path.join(OUT, 'public'), { recursive: true });
fs.copyFileSync(path.join(__dirname, '..', 'package.json'), path.join(OUT, 'package.json'));
console.log('\nSelesai -> folder dist/. Uji dulu (cd dist && npm ci --omit=dev && npm start) sebelum dikirim.');
