// Crypto de amiibo (NTAG215) portado a TypeScript puro.
//
// Basado en `maboii` (https://github.com/Entrivax/maboii.js, MIT) que a su vez
// es un port de `amiitool` de socram8888 (MIT). Se ha substituido el módulo
// `crypto` de Node por `crypto-js` para que funcione en React Native/Hermes.
//
// Permite descifrar un dump (unpack), volver a cifrarlo (pack) y, lo importante
// para esta app, "re-cifrar" un amiibo para el UID real de la etiqueta destino
// (rekeyForTag). Sin este paso, un dump sólo es válido para la etiqueta
// original: el HMAC de la etiqueta se calcula sobre el UID.

import CryptoJS from 'crypto-js';

const HMAC_POS_DATA = 0x008;
const HMAC_POS_TAG = 0x1b4;
const NFC3D_AMIIBO_SIZE = 540;

export type MasterKey = {
  hmacKey: number[];
  typeString: number[];
  rfu: number;
  magicBytesSize: number;
  magicBytes: number[];
  xorPad: number[];
};

export type MasterKeys = {
  data: MasterKey;
  tag: MasterKey;
};

export type UnpackResult = {
  unpacked: number[];
  result: boolean;
};

// ---------------------------------------------------------------------------
// Helpers cripto (crypto-js <-> number[])
// ---------------------------------------------------------------------------

function toHex(bytes: ArrayLike<number>): string {
  let s = '';
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i] & 0xff; // replica la coerción de Uint8Array
    s += b.toString(16).padStart(2, '0');
  }
  return s;
}

function fromHex(hex: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < hex.length; i += 2) out.push(parseInt(hex.substr(i, 2), 16));
  return out;
}

function toWA(bytes: ArrayLike<number>): CryptoJS.lib.WordArray {
  return CryptoJS.enc.Hex.parse(toHex(bytes));
}

function hmacSha256(key: ArrayLike<number>, data: ArrayLike<number>): number[] {
  return fromHex(CryptoJS.HmacSHA256(toWA(data), toWA(key)).toString(CryptoJS.enc.Hex));
}

function aes128EcbBlock(key: ArrayLike<number>, block: ArrayLike<number>): number[] {
  const enc = CryptoJS.AES.encrypt(toWA(block), toWA(key), {
    mode: CryptoJS.mode.ECB,
    padding: CryptoJS.pad.NoPadding,
  });
  return fromHex(enc.ciphertext.toString(CryptoJS.enc.Hex));
}

// AES-128-CTR con contador de 128 bits big-endian, idéntico a Node `aes-128-ctr`.
function aes128Ctr(
  key: ArrayLike<number>,
  iv: ArrayLike<number>,
  data: number[]
): number[] {
  const out = new Array<number>(data.length);
  const counter = new Array<number>(16);
  for (let i = 0; i < 16; i++) counter[i] = iv[i] & 0xff;

  for (let off = 0; off < data.length; off += 16) {
    const keystream = aes128EcbBlock(key, counter);
    const n = Math.min(16, data.length - off);
    for (let j = 0; j < n; j++) out[off + j] = (data[off + j] & 0xff) ^ keystream[j];

    for (let j = 15; j >= 0; j--) {
      counter[j] = (counter[j] + 1) & 0xff;
      if (counter[j] !== 0) break;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Primitivas con arrays (port fiel de maboii)
// ---------------------------------------------------------------------------

function memcmp(
  s1: number[],
  s1Offset: number,
  s2: number[],
  s2Offset: number,
  size: number
): number {
  for (let i = 0; i < size; i++) {
    if (s1[s1Offset + i] !== s2[s2Offset + i]) {
      return s1[s1Offset + i] - s2[s2Offset + i];
    }
  }
  return 0;
}

function memcpy(
  destination: number[] | DerivedKeys,
  destinationOffset: number,
  source: number[] | DerivedKeys,
  sourceOffset: number,
  length: number
): void {
  const isArrDest = Array.isArray(destination);
  const isArrSrc = Array.isArray(source);
  for (let i = 0; i < length; i++) {
    let value: number;
    if (isArrSrc) value = (source as number[])[sourceOffset + i];
    else value = (source as DerivedKeys).getByte(sourceOffset + i);

    if (isArrDest) (destination as number[])[destinationOffset + i] = value;
    else (destination as DerivedKeys).setByte(destinationOffset + i, value);
  }
}

function memccpy(
  destination: number[],
  destinationOffset: number,
  source: number[],
  sourceOffset: number,
  character: number,
  length: number
): number | null {
  for (let i = 0; i < length; i++) {
    destination[destinationOffset + i] = source[sourceOffset + i];
    if (source[sourceOffset + i] === character) return destinationOffset + i + 1;
  }
  return null;
}

function memset(destination: number[], destinationOffset: number, data: number, length: number): void {
  for (let i = 0; i < length; i++) destination[destinationOffset + i] = data;
}

class DerivedKeys {
  aesKey: number[] = [];
  aesIV: number[] = [];
  hmacKey: number[] = [];

  getByte(i: number): number {
    if (i < 16) return this.aesKey[i];
    if (i < 32) return this.aesIV[i - 16];
    return this.hmacKey[i - 32];
  }

  setByte(i: number, val: number): void {
    if (i < 16) this.aesKey[i] = val;
    else if (i < 32) this.aesIV[i - 16] = val;
    else this.hmacKey[i - 32] = val;
  }
}

// ---------------------------------------------------------------------------
// Carga de claves maestras (key_retail.bin = 160 bytes = 2 bloques de 80)
// ---------------------------------------------------------------------------

function readMasterKey(buffer: ArrayLike<number>, offset: number): MasterKey {
  const u8 = new Uint8Array(buffer);
  const i8 = new Int8Array(buffer);

  const hmacKey: number[] = [];
  const typeString: number[] = [];
  const magicBytes: number[] = [];
  const xorPad: number[] = [];

  for (let i = 0; i < 16; i++) hmacKey[i] = u8[offset + i];
  for (let i = 0; i < 14; i++) typeString[i] = i8[offset + i + 16];
  const rfu = u8[offset + 16 + 14];
  const magicBytesSize = u8[offset + 16 + 14 + 1];
  for (let i = 0; i < 16; i++) magicBytes[i] = u8[offset + i + 16 + 14 + 1 + 1];
  for (let i = 0; i < 32; i++) xorPad[i] = u8[offset + i + 16 + 14 + 1 + 1 + 16];

  return { hmacKey, typeString, rfu, magicBytesSize, magicBytes, xorPad };
}

export function loadMasterKeys(key: ArrayLike<number>): MasterKeys | null {
  const dataKey = readMasterKey(key, 0);
  const tagKey = readMasterKey(key, 80);
  if (dataKey.magicBytesSize > 16 || tagKey.magicBytesSize > 16) return null;
  return { data: dataKey, tag: tagKey };
}

// ---------------------------------------------------------------------------
// Keygen / DRBG
// ---------------------------------------------------------------------------

function keygenPrepareSeed(baseKey: MasterKey, baseSeed: number[], output: number[]): number {
  let outputOffset = memccpy(output, 0, baseKey.typeString, 0, 0, 14) as number;
  const leadingSeedBytes = 16 - baseKey.magicBytesSize;
  memcpy(output, outputOffset, baseSeed, 0, leadingSeedBytes);
  outputOffset += leadingSeedBytes;
  memcpy(output, outputOffset, baseKey.magicBytes, 0, baseKey.magicBytesSize);
  outputOffset += baseKey.magicBytesSize;
  memcpy(output, outputOffset, baseSeed, 0x10, 16);
  outputOffset += 16;
  for (let i = 0; i < 32; i++) output[outputOffset + i] = baseSeed[i + 32] ^ baseKey.xorPad[i];
  outputOffset += 32;
  return outputOffset;
}

function drbgGenerateBytes(hmacKey: number[], seed: number[], output: DerivedKeys): void {
  const DRBG_OUTPUT_SIZE = 32;
  let outputSize = 48;
  let outputOffset = 0;
  let iteration = 0;
  while (outputSize > 0) {
    const data = [((iteration >> 8) & 0x0f), (iteration >> 0) & 0x0f].concat(seed);
    const digest = hmacSha256(hmacKey, data);
    iteration++;
    const n = Math.min(DRBG_OUTPUT_SIZE, outputSize);
    memcpy(output, outputOffset, digest, 0, n);
    outputOffset += DRBG_OUTPUT_SIZE;
    outputSize -= n;
  }
}

function keygen(baseKey: MasterKey, baseSeed: number[], derivedKeys: DerivedKeys): void {
  const preparedSeed: number[] = [];
  keygenPrepareSeed(baseKey, baseSeed, preparedSeed);
  drbgGenerateBytes(baseKey.hmacKey, preparedSeed, derivedKeys);
}

function amiiboCalcSeed(internalDump: number[], seed: number[]): void {
  memcpy(seed, 0x00, internalDump, 0x029, 0x02);
  memset(seed, 0x02, 0x00, 0x0e);
  memcpy(seed, 0x10, internalDump, 0x1d4, 0x08);
  memcpy(seed, 0x18, internalDump, 0x1d4, 0x08);
  memcpy(seed, 0x20, internalDump, 0x1e8, 0x20);
}

function amiiboKeygen(masterKey: MasterKey, internalDump: number[], derivedKeys: DerivedKeys): void {
  const seed: number[] = [];
  amiiboCalcSeed(internalDump, seed);
  keygen(masterKey, seed, derivedKeys);
}

// ---------------------------------------------------------------------------
// Reordenado hardware <-> interno
// ---------------------------------------------------------------------------

function tagToInternal(tag: number[], internal: number[]): void {
  memcpy(internal, 0x000, tag, 0x008, 0x008);
  memcpy(internal, 0x008, tag, 0x080, 0x020);
  memcpy(internal, 0x028, tag, 0x010, 0x024);
  memcpy(internal, 0x04c, tag, 0x0a0, 0x168);
  memcpy(internal, 0x1b4, tag, 0x034, 0x020);
  memcpy(internal, 0x1d4, tag, 0x000, 0x008);
  memcpy(internal, 0x1dc, tag, 0x054, 0x02c);
}

function internalToTag(internal: number[], tag: number[]): void {
  memcpy(tag, 0x008, internal, 0x000, 0x008);
  memcpy(tag, 0x080, internal, 0x008, 0x020);
  memcpy(tag, 0x010, internal, 0x028, 0x024);
  memcpy(tag, 0x0a0, internal, 0x04c, 0x168);
  memcpy(tag, 0x034, internal, 0x1b4, 0x020);
  memcpy(tag, 0x000, internal, 0x1d4, 0x008);
  memcpy(tag, 0x054, internal, 0x1dc, 0x02c);
}

function amiiboCipher(keys: DerivedKeys, input: number[], output: number[]): void {
  const buf = aes128Ctr(keys.aesKey, keys.aesIV, input.slice(0x02c, 0x02c + 0x188));
  memcpy(output, 0x02c, buf, 0, 0x188);
  memcpy(output, 0, input, 0, 0x008);
  memcpy(output, 0x028, input, 0x028, 0x004);
  memcpy(output, 0x1d4, input, 0x1d4, 0x034);
}

function computeHmac(
  hmacKey: number[],
  input: number[],
  inputOffset: number,
  inputLength: number,
  output: number[],
  outputOffset: number
): void {
  const result = hmacSha256(hmacKey, input.slice(inputOffset, inputOffset + inputLength));
  memcpy(output, outputOffset, result, 0, result.length);
}

// ---------------------------------------------------------------------------
// API pública
// ---------------------------------------------------------------------------

export function unpack(amiiboKeys: MasterKeys, tag: number[]): UnpackResult {
  const unpacked = new Array<number>(NFC3D_AMIIBO_SIZE).fill(0);
  const internal = new Array<number>(NFC3D_AMIIBO_SIZE).fill(0);
  const dataKeys = new DerivedKeys();
  const tagKeys = new DerivedKeys();

  tagToInternal(tag, internal);
  amiiboKeygen(amiiboKeys.data, internal, dataKeys);
  amiiboKeygen(amiiboKeys.tag, internal, tagKeys);
  amiiboCipher(dataKeys, internal, unpacked);

  computeHmac(tagKeys.hmacKey, unpacked, 0x1d4, 0x34, unpacked, HMAC_POS_TAG);
  computeHmac(dataKeys.hmacKey, unpacked, 0x029, 0x1df, unpacked, HMAC_POS_DATA);
  memcpy(unpacked, 0x208, tag, 0x208, 0x14);

  const result =
    memcmp(unpacked, HMAC_POS_DATA, internal, HMAC_POS_DATA, 32) === 0 &&
    memcmp(unpacked, HMAC_POS_TAG, internal, HMAC_POS_TAG, 32) === 0;

  return { unpacked, result };
}

export function pack(amiiboKeys: MasterKeys, plain: number[]): number[] {
  const packed = new Array<number>(NFC3D_AMIIBO_SIZE).fill(0);
  const cipher = new Array<number>(NFC3D_AMIIBO_SIZE).fill(0);
  const dataKeys = new DerivedKeys();
  const tagKeys = new DerivedKeys();

  amiiboKeygen(amiiboKeys.tag, plain, tagKeys);
  amiiboKeygen(amiiboKeys.data, plain, dataKeys);

  computeHmac(tagKeys.hmacKey, plain, 0x1d4, 0x34, cipher, HMAC_POS_TAG);

  const hmacBuffer = ([] as number[]).concat(
    plain.slice(0x029, 0x029 + 0x18b),
    cipher.slice(HMAC_POS_TAG, HMAC_POS_TAG + 0x20),
    plain.slice(0x1d4, 0x1d4 + 0x34)
  );
  computeHmac(dataKeys.hmacKey, hmacBuffer, 0, hmacBuffer.length, cipher, HMAC_POS_DATA);

  amiiboCipher(dataKeys, plain, cipher);
  internalToTag(cipher, packed);
  memcpy(packed, 0x208, plain, 0x208, 0x14);

  return packed;
}

// ---------------------------------------------------------------------------
// Utilidades de UID / password
// ---------------------------------------------------------------------------

/** UID de 7 bytes -> password NTAG215 de 4 bytes derivada del UID. */
export function pwd215(uid: number[]): number[] {
  const u = (i: number) => uid[i] & 0xff;
  return [
    (0xaa ^ (u(1) ^ u(3))) & 0xff,
    (0x55 ^ (u(2) ^ u(4))) & 0xff,
    (0xaa ^ (u(3) ^ u(5))) & 0xff,
    (0x55 ^ (u(4) ^ u(6))) & 0xff,
  ];
}

/** BCC0 = 0x88 ^ UID0 ^ UID1 ^ UID2 (check byte de la página 0). */
export function bcc0(uid: number[]): number {
  return (0x88 ^ (uid[0] & 0xff) ^ (uid[1] & 0xff) ^ (uid[2] & 0xff)) & 0xff;
}

/** BCC1 = UID3 ^ UID4 ^ UID5 ^ UID6 (check byte de la página 2). */
export function bcc1(uid: number[]): number {
  return ((uid[3] & 0xff) ^ (uid[4] & 0xff) ^ (uid[5] & 0xff) ^ (uid[6] & 0xff)) & 0xff;
}

/**
 * Coge un dump de 540 bytes (cualquier amiibo) y lo re-cifra para el UID real de
 * la etiqueta destino. Devuelve el dump listo para escribir y si el resultado
 * supera la verificación de HMAC (round-trip unpack).
 *
 * No escribe las páginas 0-2 (UID/lock del fabricante); la etiqueta conserva su
 * UID. Los datos quedan criptográficamente ligados a ESE UID.
 */
export function rekeyForTag(
  keys: MasterKeys,
  sourceDump: number[],
  uidIn: number[]
): { packed: number[]; valid: boolean; plain: number[] } {
  const uid = uidIn.map((b) => b & 0xff);
  const { unpacked: plain } = unpack(keys, sourceDump.slice(0, 540));

  const uidPage = [uid[0], uid[1], uid[2], bcc0(uid), uid[3], uid[4], uid[5], uid[6]];

  // Registro de UID dentro del bloque cifrado (offset 0x1D4).
  for (let i = 0; i < 8; i++) plain[0x1d4 + i] = uidPage[i];
  // Conviene fijar el check byte BCC1 en la cabecera interna.
  plain[0] = bcc1(uid);
  plain[2] = 0;
  plain[3] = 0;

  // Password derivada del UID + PACK y limpieza de dynamic-lock.
  const pw = pwd215(uid);
  for (let i = 0; i < 4; i++) plain[0x214 + i] = pw[i];
  plain[0x218] = 0x80;
  plain[0x219] = 0x80;
  plain[0x208] = 0;
  plain[0x209] = 0;
  plain[0x20a] = 0;

  const packed = pack(keys, plain);
  const check = unpack(keys, packed);
  return { packed, valid: check.result, plain };
}
