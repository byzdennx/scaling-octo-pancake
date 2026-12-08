// npm run generate-keypair
const crypto = require('crypto');
const fs = require('fs');

const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
const pubPem = publicKey.export({ type: 'spki', format: 'pem' });
const privPem = privateKey.export({ type: 'pkcs8', format: 'pem' });

fs.writeFileSync('license-private.pem', privPem, { mode: 0o600 });
console.log('PUBLIC KEY (tempel ke EMBEDDED_PUBLIC_KEY di src/utils/license.js atau env LICENSE_PUBLIC_KEY):\n');
console.log(pubPem);
console.log('PRIVATE KEY disimpan ke license-private.pem — RAHASIAKAN! Jangan pernah commit/dikirim ke siapapun.');
