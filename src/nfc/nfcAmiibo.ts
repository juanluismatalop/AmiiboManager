// Capa NFC: leer etiqueta y escribir un amiibo re-cifrado para su UID real.
//
// Usa react-native-nfc-manager (solo Android) con transceive crudo NfcA
// (comandos NTAG215: GET_VERSION 0x60, READ 0x30, WRITE 0xA2, PWD_AUTH 0x1B).
//
// Modos de escritura:
//  - 'rewritable': escribe solo páginas 3..129 (CC + datos). NO bloquea ni toca
//    la configuración -> la etiqueta se puede volver a escribir con otro amiibo.
//    Funciona en consolas modificadas (parche NFCheckRem) y para pruebas.
//  - 'locked': además escribe la configuración (130..134) y los lock-bytes
//    estáticos (página 2) para que la consola original la acepte. Es PERMANENTE:
//    una vez bloqueada, la etiqueta NO se puede reescribir (1 etiqueta = 1 amiibo).

import { Platform } from 'react-native';
import { KEY_RETAIL_B64 } from '../data/keys';
import { base64ToBytes } from './base64';
import {
  bcc1,
  loadMasterKeys,
  pwd215,
  rekeyForTag,
  type MasterKeys,
} from './amiiboCrypto';

const CMD_GET_VERSION = 0x60;
const CMD_READ = 0x30;
const CMD_WRITE = 0xa2;
const CMD_PWD_AUTH = 0x1b;
const ACK = 0x0a;

// Mapa de páginas de un NTAG215 (135 páginas = 540 bytes).
const PAGE_STATIC_LOCK = 2; // bytes 2..3 = lock-bytes estáticos (páginas 3..15)
const PAGE_CC = 3; // Capability Container (F1 10 FF EE para amiibo)
const USER_LAST_PAGE = 129; // última página de datos de usuario (504 bytes desde la 4)
const PAGE_DYNAMIC_LOCK = 130; // dynamic lock bytes (páginas 16..129)
const PAGE_CFG0 = 131; // CFG0 (AUTH0)
const PAGE_CFG1 = 132;
const PAGE_PWD = 133;
const PAGE_PACK = 134;

// Configuración de un amiibo bloqueado (idéntica a TagMo).
// El byte 3 de la página 130 es RFUI y debe escribirse a 0 (aunque al leer un
// amiibo original devuelva 0xBD). Si se escribe 0xBD algunas etiquetas fallan.
const LOCK_STATIC = [0x0f, 0xe0]; // lock-bytes estáticos (páginas 3..15)
const LOCK_DYNAMIC = [0x01, 0x00, 0x0f, 0x00]; // lock dinámico (páginas 16..129)
const CFG0 = [0x00, 0x00, 0x00, 0x04]; // AUTH0 = 4 (password desde la página 4)
const CFG1 = [0x5f, 0x00, 0x00, 0x00]; // strong modulation, config escribible
const PACK = [0x80, 0x80, 0x00, 0x00]; // PACK estándar 0x8080

let masterKeysCache: MasterKeys | null = null;
function getMasterKeys(): MasterKeys {
  if (!masterKeysCache) {
    masterKeysCache = loadMasterKeys(base64ToBytes(KEY_RETAIL_B64));
  }
  if (!masterKeysCache) throw new Error('Las claves amiibo (key_retail) no son válidas.');
  return masterKeysCache;
}

// ---------------------------------------------------------------------------
// Carga perezosa del módulo nativo (no rompe web/iOS; solo se usa en Android)
// ---------------------------------------------------------------------------

type Nfc = {
  manager: any;
  NfcTech: any;
};

let nfcModulePromise: Promise<Nfc> | null = null;

async function getNfc(): Promise<Nfc> {
  if (Platform.OS !== 'android') {
    throw new Error('La escritura NFC de amiibo solo está disponible en Android.');
  }
  if (!nfcModulePromise) {
    nfcModulePromise = (async () => {
      const mod: any = await import('react-native-nfc-manager');
      const manager = mod.default ?? mod;
      await manager.start();
      return { manager, NfcTech: mod.NfcTech };
    })().catch((error) => {
      nfcModulePromise = null;
      throw error;
    });
  }
  return nfcModulePromise;
}

export type NfcStatus = {
  supported: boolean;
  enabled: boolean;
};

/** Estado del adaptador NFC. No lanza: devuelve todo a false si no hay soporte. */
export async function getNfcStatus(): Promise<NfcStatus> {
  try {
    const { manager } = await getNfc();
    const supported = await manager.isSupported();
    const enabled = supported ? await manager.isEnabled() : false;
    return { supported, enabled };
  } catch {
    return { supported: false, enabled: false };
  }
}

/** Abre los ajustes NFC del sistema (Android). */
export async function openNfcSettings(): Promise<void> {
  try {
    const { manager } = await getNfc();
    await manager.goToNfcSetting();
  } catch {
    // sin soporte o cancelado por el usuario
  }
}

// ---------------------------------------------------------------------------
// Primitivas NTAG215
// ---------------------------------------------------------------------------

function bytesToHex(bytes: ArrayLike<number>): string {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += (bytes[i] & 0xff).toString(16).padStart(2, '0');
  return s;
}

async function transceive(manager: any, bytes: number[]): Promise<number[]> {
  const res: number[] | null | undefined = await manager.nfcAHandler.transceive(bytes);
  return Array.isArray(res) ? res : [];
}

async function readPages(manager: any, startPage: number): Promise<number[]> {
  const res = await transceive(manager, [CMD_READ, startPage]);
  if (!res || res.length < 16) {
    throw new Error('No se pudo leer la etiqueta (respuesta incompleta).');
  }
  return res.slice(0, 16);
}

async function getVersion(manager: any): Promise<number[] | null> {
  try {
    const res = await transceive(manager, [CMD_GET_VERSION]);
    if (res && res.length >= 8) return res.slice(0, 8);
    return null;
  } catch {
    return null;
  }
}

async function writePage(manager: any, page: number, data: number[]): Promise<void> {
  const res = await transceive(manager, [
    CMD_WRITE,
    page,
    data[0] & 0xff,
    data[1] & 0xff,
    data[2] & 0xff,
    data[3] & 0xff,
  ]);
  if (!res || res[0] !== ACK) {
    throw new Error(
      `Fallo al escribir la página ${page}${res && res.length ? ` (respuesta 0x${(res[0] & 0xff).toString(16)})` : ''}.`
    );
  }
}

/** PWD_AUTH: devuelve la respuesta (PACK, 2 bytes) o null si la password no es válida. */
async function tryPwdAuth(manager: any, pwd: number[]): Promise<number[] | null> {
  try {
    const res = await transceive(manager, [
      CMD_PWD_AUTH,
      pwd[0] & 0xff,
      pwd[1] & 0xff,
      pwd[2] & 0xff,
      pwd[3] & 0xff,
    ]);
    return res.length >= 2 ? res.slice(0, 2) : null;
  } catch {
    return null;
  }
}

function describeVersion(version: number[] | null): { model: string; isNtag215: boolean } {
  if (!version || version.length < 7) return { model: 'NTAG (modelo desconocido)', isNtag215: false };
  const storage = version[6];
  if (storage === 0x0f) return { model: 'NTAG213 (no compatible)', isNtag215: false };
  if (storage === 0x11) return { model: 'NTAG215', isNtag215: true };
  if (storage === 0x13) return { model: 'NTAG216 (no compatible)', isNtag215: false };
  return { model: `NTAG (capacidad 0x${storage.toString(16)}, no compatible)`, isNtag215: false };
}

async function withTag<T>(manager: any, alertMessage: string, fn: () => Promise<T>): Promise<T> {
  const { NfcTech } = await getNfc();
  await manager.requestTechnology(NfcTech.NfcA, { alertMessage });
  try {
    return await fn();
  } finally {
    try {
      await manager.cancelTechnologyRequest();
    } catch {
      // ignorar
    }
  }
}

// ---------------------------------------------------------------------------
// Lectura de información
// ---------------------------------------------------------------------------

function parsePage0(page0: number[]) {
  const uid = [
    page0[0] & 0xff,
    page0[1] & 0xff,
    page0[2] & 0xff,
    page0[4] & 0xff,
    page0[5] & 0xff,
    page0[6] & 0xff,
    page0[7] & 0xff,
  ];
  const lock0 = page0[10] & 0xff;
  const lock1 = page0[11] & 0xff;
  return {
    uid,
    internalByte: page0[9] & 0xff,
    locked: lock0 !== 0 || lock1 !== 0,
    cc: [page0[12] & 0xff, page0[13] & 0xff, page0[14] & 0xff, page0[15] & 0xff],
  };
}

function sameBytes(a: number[], b: number[], length: number, offsetA = 0, offsetB = 0): boolean {
  for (let i = 0; i < length; i++) {
    if (((a[offsetA + i] ?? -1) & 0xff) !== ((b[offsetB + i] ?? -2) & 0xff)) return false;
  }
  return true;
}

async function readPagesSafe(manager: any, page: number): Promise<number[] | null> {
  try {
    return await readPages(manager, page);
  } catch {
    return null;
  }
}

export type TagInfo = {
  uidHex: string;
  uid: number[];
  model: string;
  isNtag215: boolean;
  /** true si los lock-bytes/bloqueos ya impiden reescribir la etiqueta. */
  locked: boolean;
  /** true si la CC es la de amiibo (F1 10 FF EE). */
  isAmiibo: boolean;
  versionHex: string | null;
  /** true si el lock dinámico ya está aplicado (01 00 0F). null si no se pudo leer. */
  dynamicLocked: boolean | null;
  /** true si CFG0/CFG1 son los de un amiibo (AUTH0=4, 5F). null si no se pudo leer. */
  configOk: boolean | null;
};

/** Lee e identifica una etiqueta NTAG215 (UID, modelo, estado de bloqueo). */
export async function readTagInfo(): Promise<TagInfo> {
  const { manager } = await getNfc();
  return withTag(manager, 'Acerca una etiqueta NFC', async () => {
    const page0 = await readPages(manager, 0); // páginas 0..3
    const { uid, locked, cc } = parsePage0(page0);
    const version = await getVersion(manager);
    const { model, isNtag215 } = describeVersion(version);
    const isAmiibo = sameBytes(cc, [0xf1, 0x10, 0xff, 0xee], 4);

    // Configuración (130..133). Si la etiqueta ya está protegida hay que
    // autenticarse con la password derivada del UID antes de poder leerla.
    let cfg = await readPagesSafe(manager, 130);
    if (!cfg) {
      const ok = await tryPwdAuth(manager, pwd215(uid));
      if (ok) cfg = await readPagesSafe(manager, 130);
    }

    let dynamicLocked: boolean | null = null;
    let configOk: boolean | null = null;
    if (cfg) {
      dynamicLocked =
        (cfg[0] & 0xff) === 0x01 && (cfg[1] & 0xff) === 0x00 && (cfg[2] & 0xff) === 0x0f;
      configOk = sameBytes(cfg, CFG0, 4, 4, 0) && sameBytes(cfg, CFG1, 4, 8, 0);
    }

    return {
      uidHex: bytesToHex(uid),
      uid,
      model,
      isNtag215,
      locked,
      isAmiibo,
      versionHex: version ? bytesToHex(version) : null,
      dynamicLocked,
      configOk,
    };
  });
}

// ---------------------------------------------------------------------------
// Escritura
// ---------------------------------------------------------------------------

export type WriteMode = 'rewritable' | 'locked';

export type WriteChecks = {
  /** Los datos (páginas 3..6) coinciden con el dump re-cifrado. */
  data: boolean;
  /** La CC es la de amiibo (F1 10 FF EE). */
  cc: boolean;
  /** Lock dinámico aplicado (01 00 0F). null en modo reescribible. */
  lock: boolean | null;
  /** CFG0/CFG1 de amiibo (AUTH0=4, 5F). null en modo reescribible. */
  config: boolean | null;
  /** La password derivada del UID fue aceptada (PACK 8080). null en reescribible. */
  password: boolean | null;
};

export type WriteResult = {
  uidHex: string;
  /** true si todo lo que debía quedar escrito se ha leído de vuelta correctamente. */
  verified: boolean;
  mode: WriteMode;
  checks: WriteChecks;
};

/**
 * Escribe un amiibo (dump base64) en la etiqueta que se acerque.
 * Re-cifra el dump para el UID real de la etiqueta, por lo que el HMAC es válido.
 *
 * En modo 'locked' la secuencia es idéntica a TagMo:
 *   datos 3..129 -> PACK/PWD -> lock estático (pág. 2) -> lock dinámico (130)
 *   -> CFG0 (AUTH0=4) -> CFG1 (5F)
 * Las consolas originales SOLO reconocen etiquetas bloqueadas así.
 */
export async function writeAmiibo(opts: {
  dataBase64: string;
  mode: WriteMode;
  onProgress?: (message: string, percent: number) => void;
}): Promise<WriteResult> {
  const { dataBase64, mode, onProgress } = opts;
  const { manager } = await getNfc();

  const report = (message: string, percent: number) => onProgress?.(message, percent);

  return withTag(manager, 'Acerca la etiqueta NTAG215 para escribir', async () => {
    report('Leyendo etiqueta…', 2);
    const page0 = await readPages(manager, 0);
    const { uid, internalByte, locked } = parsePage0(page0);
    const uidHex = bytesToHex(uid);

    if (locked) {
      throw new Error(
        'La etiqueta ya está bloqueada (es de un solo uso) y no se puede reescribir. Usa otra NTAG215.'
      );
    }

    const version = await getVersion(manager);
    const { isNtag215, model } = describeVersion(version);
    if (version && !isNtag215) {
      throw new Error(`Esta etiqueta es ${model}. Necesitas una NTAG215.`);
    }

    report('Cifrando para esta etiqueta…', 8);
    const sourceDump = Array.from(base64ToBytes(dataBase64));
    if (sourceDump.length < 540) {
      throw new Error('El dump de este amiibo está incompleto.');
    }
    const { packed, valid } = rekeyForTag(getMasterKeys(), sourceDump, uid);
    if (!valid) {
      throw new Error('No se pudo generar un amiibo válido para esta etiqueta (HMAC incorrecto).');
    }

    const pwd = pwd215(uid);

    // Si la etiqueta ya tuviera AUTH0 configurado, autenticamos antes de escribir.
    let configRead = await readPagesSafe(manager, 130); // 130..133
    if (!configRead) {
      await tryPwdAuth(manager, pwd);
      configRead = await readPagesSafe(manager, 130);
    }
    if (configRead && (configRead[7] & 0xff) <= 0x83) {
      await tryPwdAuth(manager, pwd);
    }

    // 1) Datos de usuario: páginas 3 (CC) .. 129, igual que TagMo/amiitool.
    const totalPages = USER_LAST_PAGE - PAGE_CC + 1;
    for (let page = PAGE_CC; page <= USER_LAST_PAGE; page++) {
      await writePage(manager, page, packed.slice(page * 4, page * 4 + 4));
      if (page % 8 === 0 || page === USER_LAST_PAGE) {
        const done = page - PAGE_CC + 1;
        report('Escribiendo datos…', 8 + Math.round((done / totalPages) * 76));
      }
    }

    // 2) Verificación de datos ANTES de bloquear (abortamos si algo falló).
    report('Verificando datos…', 88);
    const expected = packed.slice(PAGE_CC * 4, PAGE_CC * 4 + 16); // páginas 3..6
    const actual = await readPagesSafe(manager, PAGE_CC);
    const dataOk = !!actual && sameBytes(actual, expected, 16);
    const ccOk = !!actual && sameBytes(actual, [0xf1, 0x10, 0xff, 0xee], 4);
    if (!dataOk) {
      throw new Error(
        'La etiqueta no guardó bien los datos (verificación fallida). Prueba con otra NTAG215.'
      );
    }

    const checks: WriteChecks = {
      data: dataOk,
      cc: ccOk,
      lock: mode === 'locked' ? false : null,
      config: mode === 'locked' ? false : null,
      password: mode === 'locked' ? false : null,
    };

    if (mode === 'locked') {
      report('Aplicando bloqueo permanente…', 92);
      // 3) Password + PACK derivados del UID real (config, todavía sin bloquear).
      await writePage(manager, PAGE_PACK, PACK);
      await writePage(manager, PAGE_PWD, pwd);
      // 4) Lock-bytes estáticos (página 2): fijan las páginas 3..15.
      await writePage(
        manager,
        PAGE_STATIC_LOCK,
        [bcc1(uid), internalByte, LOCK_STATIC[0], LOCK_STATIC[1]]
      );
      // 5) Lock dinámico (página 130): fijan las páginas 16..129.
      await writePage(manager, PAGE_DYNAMIC_LOCK, LOCK_DYNAMIC);
      // 6) Configuración: AUTH0 = 4 y CFG1 (password obligatoria desde la página 4).
      await writePage(manager, PAGE_CFG0, CFG0);
      await writePage(manager, PAGE_CFG1, CFG1);

      // 7) Verificación final con autenticación (ya no se lee sin password).
      report('Comprobando etiqueta bloqueada…', 96);
      const packResponse = await tryPwdAuth(manager, pwd);
      const vData = packResponse ? await readPagesSafe(manager, PAGE_CC) : null;
      const vCfg = packResponse ? await readPagesSafe(manager, 130) : null;

      checks.lock =
        !!vCfg &&
        (vCfg[0] & 0xff) === 0x01 &&
        (vCfg[1] & 0xff) === 0x00 &&
        (vCfg[2] & 0xff) === 0x0f;
      checks.config =
        !!vCfg && sameBytes(vCfg, CFG0, 4, 4) && sameBytes(vCfg, CFG1, 4, 8);
      checks.password =
        !!packResponse && (packResponse[0] & 0xff) === 0x80 && (packResponse[1] & 0xff) === 0x80;
      checks.data = !!vData && sameBytes(vData, expected, 16);
      checks.cc = !!vData && sameBytes(vData, [0xf1, 0x10, 0xff, 0xee], 4);
    }

    const verified =
      checks.data &&
      checks.cc &&
      (mode === 'rewritable' || (!!checks.lock && !!checks.config && !!checks.password));

    report('¡Listo!', 100);
    return { uidHex, verified, mode, checks };
  });
}
