// npm run generate-license -- ujian.sekolah.sch.id
const crypto = require('crypto');
const fs = require('fs');

const domain = process.argv[2];
if (!domain) {
  console.error('Usage: npm run generate-license -- <domain>');
  process.exit(1);
}
const privPem = process.env.LICENSE_PRIVATE_KEY || (fs.existsSync('./license-private.pem') ? fs.readFileSync('./license-private.pem', 'utf8') : null);
if (!privPem) {
  console.error('Private key tidak ditemukan. Jalankan npm run generate-keypair dulu.');
  process.exit(1);
}
const sig = crypto.sign(null, Buffer.from(domain.toLowerCase().trim()), privPem);
console.log('\nBerikan env berikut ke deployment klien:\n');
console.log(`LICENSE_ENFORCE=true`);
console.log(`LICENSE_DOMAIN=${domain.toLowerCase().trim()}`);
console.log(`LICENSE_KEY=${sig.toString('base64')}`);
