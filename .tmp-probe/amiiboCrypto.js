"use strict";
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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadMasterKeys = loadMasterKeys;
exports.unpack = unpack;
exports.pack = pack;
exports.pwd215 = pwd215;
exports.bcc0 = bcc0;
exports.bcc1 = bcc1;
exports.rekeyForTag = rekeyForTag;
const crypto_js_1 = __importDefault(require("crypto-js"));
const HMAC_POS_DATA = 0x008;
const HMAC_POS_TAG = 0x1b4;
const NFC3D_AMIIBO_SIZE = 540;
// ---------------------------------------------------------------------------
// Helpers cripto (crypto-js <-> number[])
// ---------------------------------------------------------------------------
function toHex(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i++) {
        const b = bytes[i] & 0xff; // replica la coerción de Uint8Array
        s += b.toString(16).padStart(2, '0');
    }
    return s;
}
function fromHex(hex) {
    const out = [];
    for (let i = 0; i < hex.length; i += 2)
        out.push(parseInt(hex.substr(i, 2), 16));
    return out;
}
function toWA(bytes) {
    return crypto_js_1.default.enc.Hex.parse(toHex(bytes));
}
function hmacSha256(key, data) {
    return fromHex(crypto_js_1.default.HmacSHA256(toWA(data), toWA(key)).toString(crypto_js_1.default.enc.Hex));
}
function aes128EcbBlock(key, block) {
    const enc = crypto_js_1.default.AES.encrypt(toWA(block), toWA(key), {
        mode: crypto_js_1.default.mode.ECB,
        padding: crypto_js_1.default.pad.NoPadding,
    });
    return fromHex(enc.ciphertext.toString(crypto_js_1.default.enc.Hex));
}
// AES-128-CTR con contador de 128 bits big-endian, idéntico a Node `aes-128-ctr`.
function aes128Ctr(key, iv, data) {
    const out = new Array(data.length);
    const counter = new Array(16);
    for (let i = 0; i < 16; i++)
        counter[i] = iv[i] & 0xff;
    for (let off = 0; off < data.length; off += 16) {
        const keystream = aes128EcbBlock(key, counter);
        const n = Math.min(16, data.length - off);
        for (let j = 0; j < n; j++)
            out[off + j] = (data[off + j] & 0xff) ^ keystream[j];
        for (let j = 15; j >= 0; j--) {
            counter[j] = (counter[j] + 1) & 0xff;
            if (counter[j] !== 0)
                break;
        }
    }
    return out;
}
// ---------------------------------------------------------------------------
// Primitivas con arrays (port fiel de maboii)
// ---------------------------------------------------------------------------
function memcmp(s1, s1Offset, s2, s2Offset, size) {
    for (let i = 0; i < size; i++) {
        if (s1[s1Offset + i] !== s2[s2Offset + i]) {
            return s1[s1Offset + i] - s2[s2Offset + i];
        }
    }
    return 0;
}
function memcpy(destination, destinationOffset, source, sourceOffset, length) {
    const isArrDest = Array.isArray(destination);
    const isArrSrc = Array.isArray(source);
    for (let i = 0; i < length; i++) {
        let value;
        if (isArrSrc)
            value = source[sourceOffset + i];
        else
            value = source.getByte(sourceOffset + i);
        if (isArrDest)
            destination[destinationOffset + i] = value;
        else
            destination.setByte(destinationOffset + i, value);
    }
}
function memccpy(destination, destinationOffset, source, sourceOffset, character, length) {
    for (let i = 0; i < length; i++) {
        destination[destinationOffset + i] = source[sourceOffset + i];
        if (source[sourceOffset + i] === character)
            return destinationOffset + i + 1;
    }
    return null;
}
function memset(destination, destinationOffset, data, length) {
    for (let i = 0; i < length; i++)
        destination[destinationOffset + i] = data;
}
class DerivedKeys {
    constructor() {
        this.aesKey = [];
        this.aesIV = [];
        this.hmacKey = [];
    }
    getByte(i) {
        if (i < 16)
            return this.aesKey[i];
        if (i < 32)
            return this.aesIV[i - 16];
        return this.hmacKey[i - 32];
    }
    setByte(i, val) {
        if (i < 16)
            this.aesKey[i] = val;
        else if (i < 32)
            this.aesIV[i - 16] = val;
        else
            this.hmacKey[i - 32] = val;
    }
}
// ---------------------------------------------------------------------------
// Carga de claves maestras (key_retail.bin = 160 bytes = 2 bloques de 80)
// ---------------------------------------------------------------------------
function readMasterKey(buffer, offset) {
    const u8 = new Uint8Array(buffer);
    const i8 = new Int8Array(buffer);
    const hmacKey = [];
    const typeString = [];
    const magicBytes = [];
    const xorPad = [];
    for (let i = 0; i < 16; i++)
        hmacKey[i] = u8[offset + i];
    for (let i = 0; i < 14; i++)
        typeString[i] = i8[offset + i + 16];
    const rfu = u8[offset + 16 + 14];
    const magicBytesSize = u8[offset + 16 + 14 + 1];
    for (let i = 0; i < 16; i++)
        magicBytes[i] = u8[offset + i + 16 + 14 + 1 + 1];
    for (let i = 0; i < 32; i++)
        xorPad[i] = u8[offset + i + 16 + 14 + 1 + 1 + 16];
    return { hmacKey, typeString, rfu, magicBytesSize, magicBytes, xorPad };
}
function loadMasterKeys(key) {
    const dataKey = readMasterKey(key, 0);
    const tagKey = readMasterKey(key, 80);
    if (dataKey.magicBytesSize > 16 || tagKey.magicBytesSize > 16)
        return null;
    return { data: dataKey, tag: tagKey };
}
// ---------------------------------------------------------------------------
// Keygen / DRBG
// ---------------------------------------------------------------------------
function keygenPrepareSeed(baseKey, baseSeed, output) {
    let outputOffset = memccpy(output, 0, baseKey.typeString, 0, 0, 14);
    const leadingSeedBytes = 16 - baseKey.magicBytesSize;
    memcpy(output, outputOffset, baseSeed, 0, leadingSeedBytes);
    outputOffset += leadingSeedBytes;
    memcpy(output, outputOffset, baseKey.magicBytes, 0, baseKey.magicBytesSize);
    outputOffset += baseKey.magicBytesSize;
    memcpy(output, outputOffset, baseSeed, 0x10, 16);
    outputOffset += 16;
    for (let i = 0; i < 32; i++)
        output[outputOffset + i] = baseSeed[i + 32] ^ baseKey.xorPad[i];
    outputOffset += 32;
    return outputOffset;
}
function drbgGenerateBytes(hmacKey, seed, output) {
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
function keygen(baseKey, baseSeed, derivedKeys) {
    const preparedSeed = [];
    keygenPrepareSeed(baseKey, baseSeed, preparedSeed);
    drbgGenerateBytes(baseKey.hmacKey, preparedSeed, derivedKeys);
}
function amiiboCalcSeed(internalDump, seed) {
    memcpy(seed, 0x00, internalDump, 0x029, 0x02);
    memset(seed, 0x02, 0x00, 0x0e);
    memcpy(seed, 0x10, internalDump, 0x1d4, 0x08);
    memcpy(seed, 0x18, internalDump, 0x1d4, 0x08);
    memcpy(seed, 0x20, internalDump, 0x1e8, 0x20);
}
function amiiboKeygen(masterKey, internalDump, derivedKeys) {
    const seed = [];
    amiiboCalcSeed(internalDump, seed);
    keygen(masterKey, seed, derivedKeys);
}
// ---------------------------------------------------------------------------
// Reordenado hardware <-> interno
// ---------------------------------------------------------------------------
function tagToInternal(tag, internal) {
    memcpy(internal, 0x000, tag, 0x008, 0x008);
    memcpy(internal, 0x008, tag, 0x080, 0x020);
    memcpy(internal, 0x028, tag, 0x010, 0x024);
    memcpy(internal, 0x04c, tag, 0x0a0, 0x168);
    memcpy(internal, 0x1b4, tag, 0x034, 0x020);
    memcpy(internal, 0x1d4, tag, 0x000, 0x008);
    memcpy(internal, 0x1dc, tag, 0x054, 0x02c);
}
function internalToTag(internal, tag) {
    memcpy(tag, 0x008, internal, 0x000, 0x008);
    memcpy(tag, 0x080, internal, 0x008, 0x020);
    memcpy(tag, 0x010, internal, 0x028, 0x024);
    memcpy(tag, 0x0a0, internal, 0x04c, 0x168);
    memcpy(tag, 0x034, internal, 0x1b4, 0x020);
    memcpy(tag, 0x000, internal, 0x1d4, 0x008);
    memcpy(tag, 0x054, internal, 0x1dc, 0x02c);
}
function amiiboCipher(keys, input, output) {
    const buf = aes128Ctr(keys.aesKey, keys.aesIV, input.slice(0x02c, 0x02c + 0x188));
    memcpy(output, 0x02c, buf, 0, 0x188);
    memcpy(output, 0, input, 0, 0x008);
    memcpy(output, 0x028, input, 0x028, 0x004);
    memcpy(output, 0x1d4, input, 0x1d4, 0x034);
}
function computeHmac(hmacKey, input, inputOffset, inputLength, output, outputOffset) {
    const result = hmacSha256(hmacKey, input.slice(inputOffset, inputOffset + inputLength));
    memcpy(output, outputOffset, result, 0, result.length);
}
// ---------------------------------------------------------------------------
// API pública
// ---------------------------------------------------------------------------
function unpack(amiiboKeys, tag) {
    const unpacked = new Array(NFC3D_AMIIBO_SIZE).fill(0);
    const internal = new Array(NFC3D_AMIIBO_SIZE).fill(0);
    const dataKeys = new DerivedKeys();
    const tagKeys = new DerivedKeys();
    tagToInternal(tag, internal);
    amiiboKeygen(amiiboKeys.data, internal, dataKeys);
    amiiboKeygen(amiiboKeys.tag, internal, tagKeys);
    amiiboCipher(dataKeys, internal, unpacked);
    computeHmac(tagKeys.hmacKey, unpacked, 0x1d4, 0x34, unpacked, HMAC_POS_TAG);
    computeHmac(dataKeys.hmacKey, unpacked, 0x029, 0x1df, unpacked, HMAC_POS_DATA);
    memcpy(unpacked, 0x208, tag, 0x208, 0x14);
    const result = memcmp(unpacked, HMAC_POS_DATA, internal, HMAC_POS_DATA, 32) === 0 &&
        memcmp(unpacked, HMAC_POS_TAG, internal, HMAC_POS_TAG, 32) === 0;
    return { unpacked, result };
}
function pack(amiiboKeys, plain) {
    const packed = new Array(NFC3D_AMIIBO_SIZE).fill(0);
    const cipher = new Array(NFC3D_AMIIBO_SIZE).fill(0);
    const dataKeys = new DerivedKeys();
    const tagKeys = new DerivedKeys();
    amiiboKeygen(amiiboKeys.tag, plain, tagKeys);
    amiiboKeygen(amiiboKeys.data, plain, dataKeys);
    computeHmac(tagKeys.hmacKey, plain, 0x1d4, 0x34, cipher, HMAC_POS_TAG);
    const hmacBuffer = [].concat(plain.slice(0x029, 0x029 + 0x18b), cipher.slice(HMAC_POS_TAG, HMAC_POS_TAG + 0x20), plain.slice(0x1d4, 0x1d4 + 0x34));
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
function pwd215(uid) {
    return [
        0xaa ^ (uid[1] ^ uid[3]),
        0x55 ^ (uid[2] ^ uid[4]),
        0xaa ^ (uid[3] ^ uid[5]),
        0x55 ^ (uid[4] ^ uid[6]),
    ];
}
/** BCC0 = 0x88 ^ UID0 ^ UID1 ^ UID2 (check byte de la página 0). */
function bcc0(uid) {
    return 0x88 ^ uid[0] ^ uid[1] ^ uid[2];
}
/** BCC1 = UID3 ^ UID4 ^ UID5 ^ UID6 (check byte de la página 2). */
function bcc1(uid) {
    return uid[3] ^ uid[4] ^ uid[5] ^ uid[6];
}
/**
 * Coge un dump de 540 bytes (cualquier amiibo) y lo re-cifra para el UID real de
 * la etiqueta destino. Devuelve el dump listo para escribir y si el resultado
 * supera la verificación de HMAC (round-trip unpack).
 *
 * No escribe las páginas 0-2 (UID/lock del fabricante); la etiqueta conserva su
 * UID. Los datos quedan criptográficamente ligados a ESE UID.
 */
function rekeyForTag(keys, sourceDump, uid) {
    const { unpacked: plain } = unpack(keys, sourceDump.slice(0, 540));
    const uidPage = [uid[0], uid[1], uid[2], bcc0(uid), uid[3], uid[4], uid[5], uid[6]];
    // Registro de UID dentro del bloque cifrado (offset 0x1D4).
    for (let i = 0; i < 8; i++)
        plain[0x1d4 + i] = uidPage[i];
    // Conviene fijar el check byte BCC1 en la cabecera interna.
    plain[0] = bcc1(uid);
    plain[2] = 0;
    plain[3] = 0;
    // Password derivada del UID + PACK y limpieza de dynamic-lock.
    const pw = pwd215(uid);
    for (let i = 0; i < 4; i++)
        plain[0x214 + i] = pw[i];
    plain[0x218] = 0x80;
    plain[0x219] = 0x80;
    plain[0x208] = 0;
    plain[0x209] = 0;
    plain[0x20a] = 0;
    const packed = pack(keys, plain);
    const check = unpack(keys, packed);
    return { packed, valid: check.result, plain };
}
