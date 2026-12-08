/* Descarga las imagenes que faltan de Animal Crossing desde AmiiboAPI.
 *
 * Como los .bin son cartas/figuras amiibo, el nombre del fichero no basta para
 * emparejarlos con la imagen (hay varios "Isabelle", "Tom Nook", etc.). Por eso:
 *   1) Descifra cada dump y lee su ID de 8 bytes (head+tail) en 0x1DC..0x1E3.
 *   2) Descarga images/icon_<head>-<tail>.png del repositorio de AmiiboAPI.
 *   3) Guarda un mapa ruta-relativa-del-bin -> imagen para generate-catalog.ps1.
 *
 * Uso: powershell -ExecutionPolicy Bypass -File scripts/fetch-ac-images.ps1
 */
const fs = require('fs');
const path = require('path');
const { loadMasterKeys, unpack } = require('./amiiboCrypto.js');

const root = path.resolve(__dirname, '..');
const dataDir = path.join(root, 'data');
const acDir = path.join(dataDir, 'Animal Crossing Amiibo');
const outDir = path.join(acDir, '_images');
const mapPath = path.join(dataDir, 'ac-image-map.json');
const RAW_BASE = 'https://raw.githubusercontent.com/N3evin/AmiiboAPI/master/';
const CONCURRENCY = 12;

const keys = loadMasterKeys([
  ...fs.readFileSync(path.join(dataDir, '!Essential Files', 'key_retail.bin')),
]);
if (!keys) {
  console.error('No se pudieron cargar las claves de key_retail.bin');
  process.exit(1);
}

function walk(dir, acc) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '_images') continue;
      walk(p, acc);
    } else if (entry.name.toLowerCase().endsWith('.bin')) {
      acc.push(p);
    }
  }
  return acc;
}

function toHex(bytes) {
  return bytes.map((b) => (b & 0xff).toString(16).padStart(2, '0')).join('');
}

// 1) Extraer el ID de cada dump.
const bins = walk(acDir, []);
console.log(`Dumps de Animal Crossing: ${bins.length}`);

const entries = [];
const invalid = [];
for (const file of bins) {
  const raw = fs.readFileSync(file).subarray(0, 540);
  let res;
  try {
    res = unpack(keys, [...raw]);
  } catch {
    res = { result: false };
  }
  if (!res.result) {
    invalid.push(path.relative(dataDir, file));
    continue;
  }
  const id = toHex(res.unpacked.slice(0x1dc, 0x1e4));
  entries.push({ file, rel: path.relative(dataDir, file).replace(/\\/g, '/'), id });
}
console.log(`  IDs leidos: ${entries.length} | dumps no validos: ${invalid.length}`);

// 2) Listado de imagenes disponibles en el repo (una sola peticion).
async function fetchImageIndex() {
  try {
    const r = await fetch('https://api.github.com/repos/N3evin/AmiiboAPI/git/trees/master?recursive=1', {
      headers: { 'User-Agent': 'AmiiboManager/1.0' },
    });
    const json = await r.json();
    if (!Array.isArray(json.tree)) throw new Error('respuesta sin tree');
    const set = new Set();
    for (const t of json.tree) {
      if (t.type === 'blob' && t.path.startsWith('images/')) {
        set.add(t.path.slice('images/'.length));
      }
    }
    return set;
  } catch (e) {
    console.warn('No se pudo listar el repo, se intentara descargar a ciegas:', e.message);
    return null;
  }
}

function imageName(id) {
  return `icon_${id.slice(0, 8)}-${id.slice(8, 16)}.png`;
}

async function download(url, dest) {
  if (fs.existsSync(dest) && fs.statSync(dest).size > 0) return 'cached';
  const r = await fetch(url, { headers: { 'User-Agent': 'AmiiboManager/1.0' } });
  if (!r.ok) return `http ${r.status}`;
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length < 100) return 'vacio';
  fs.writeFileSync(dest, buf);
  return 'ok';
}

async function main() {
  fs.mkdirSync(outDir, { recursive: true });
  const available = await fetchImageIndex();
  if (available) console.log(`Imagenes disponibles en AmiiboAPI: ${available.size}`);

  const map = {};
  const missing = [];
  const stats = { ok: 0, cached: 0, failed: 0 };

  let cursor = 0;
  async function worker() {
    while (cursor < entries.length) {
      const e = entries[cursor++];
      const name = imageName(e.id);
      const dest = path.join(outDir, name);
      if (available && !available.has(name)) {
        missing.push(`${e.rel}  (${e.id})`);
        continue;
      }
      const result = await download(RAW_BASE + 'images/' + name, dest);
      if (result === 'ok') stats.ok++;
      else if (result === 'cached') stats.cached++;
      else {
        stats.failed++;
        missing.push(`${e.rel}  (${e.id})  -> ${result}`);
        continue;
      }
      map[e.rel] = path.relative(dataDir, dest).replace(/\\/g, '/');
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  fs.writeFileSync(mapPath, JSON.stringify(map, null, 2));

  console.log('\n=== RESULTADOS ===');
  console.log(`Descargadas: ${stats.ok} | ya existian: ${stats.cached} | fallidas: ${stats.failed}`);
  console.log(`Entradas en el mapa: ${Object.keys(map).length}`);
  console.log(`Mapa: ${path.relative(root, mapPath)}`);
  if (invalid.length) {
    console.log(`\nDumps no validos (sin ID): ${invalid.length}`);
    for (const i of invalid.slice(0, 20)) console.log('  - ' + i);
  }
  if (missing.length) {
    console.log(`\nSin imagen en AmiiboAPI: ${missing.length}`);
    for (const i of missing.slice(0, 40)) console.log('  - ' + i);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
