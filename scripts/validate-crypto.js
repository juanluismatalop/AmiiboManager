/* Valida el port de crypto de src/nfc/amiiboCrypto.ts contra los dumps de data/.
 *
 * 1) Descifra (unpack) cada .bin y comprueba los HMAC.
 * 2) Re-cifra (rekeyForTag) cada dump válido con un UID aleatorio y verifica el
 *    round-trip completo (esto es lo que hace la app antes de escribir).
 *
 * Uso: powershell -ExecutionPolicy Bypass -File scripts/validate-crypto.ps1
 */
const fs = require('fs');
const path = require('path');
const { loadMasterKeys, unpack, rekeyForTag } = require('./amiiboCrypto.js');

const root = path.resolve(__dirname, '..');
const keysBytes = [
  ...fs.readFileSync(path.join(root, 'data', '!Essential Files', 'key_retail.bin')),
];
const keys = loadMasterKeys(keysBytes);
if (!keys) {
  console.error('No se pudieron cargar las claves de key_retail.bin');
  process.exit(1);
}
console.log(
  'Claves cargadas. magicBytesSize data/tag =',
  keys.data.magicBytesSize,
  keys.tag.magicBytesSize
);

function walk(dir, acc) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '!Essential Files') continue;
      walk(p, acc);
    } else if (entry.name.toLowerCase().endsWith('.bin')) {
      acc.push(p);
    }
  }
  return acc;
}

const files = walk(path.join(root, 'data'), []);
let total540 = 0;
let valid540 = 0;
let other = 0;
let validOther = 0;
let rekeyOk = 0;
let rekeyBad = 0;
const invalid = [];

function randomUid() {
  return [
    0x04,
    1 + Math.floor(Math.random() * 254),
    Math.floor(Math.random() * 256),
    Math.floor(Math.random() * 256),
    Math.floor(Math.random() * 256),
    Math.floor(Math.random() * 256),
    Math.floor(Math.random() * 256),
  ];
}

for (const file of files) {
  const raw = fs.readFileSync(file);
  const dump = [...raw.slice(0, 540)];
  let res;
  try {
    res = unpack(keys, dump);
  } catch {
    res = { result: false };
  }

  if (raw.length === 540) {
    total540++;
    if (res.result) valid540++;
  } else {
    other++;
    if (res.result) validOther++;
  }

  if (!res.result) {
    invalid.push(`${path.relative(root, file)} (${raw.length} bytes)`);
    continue;
  }

  const rekey = rekeyForTag(keys, dump, randomUid());
  if (rekey.valid) rekeyOk++;
  else rekeyBad++;
}

console.log('\n=== RESULTADOS ===');
console.log(
  `Dumps de 540 bytes : ${total540} | válidos: ${valid540} (${Math.round(
    (valid540 / total540) * 100
  )}%)`
);
console.log(`Dumps de otro tamaño: ${other} | primeros 540 válidos: ${validOther}`);
console.log(`Re-cifrado con UID aleatorio: ${rekeyOk} OK | ${rekeyBad} fallos`);
if (invalid.length) {
  console.log(`\nDumps no válidos (no escribibles): ${invalid.length}`);
  for (const item of invalid.slice(0, 40)) console.log('  - ' + item);
}

const ok = rekeyBad === 0;
console.log(
  '\n' +
    (ok
      ? 'OK: todos los dumps válidos se descifran y se re-cifran correctamente.'
      : 'ATENCIÓN: hay dumps válidos que no se pudieron re-cifrar.')
);
process.exit(ok ? 0 : 2);
