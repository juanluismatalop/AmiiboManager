import React, { useEffect, useState } from 'react';
import {
  Alert,
  AppState,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Amiibo } from '../data/catalog';
import {
  getNfcStatus,
  openNfcSettings,
  readTagInfo,
  writeAmiibo,
  type NfcStatus,
  type TagInfo,
  type WriteMode,
  type WriteResult,
} from '../nfc/nfcAmiibo';
import { COLORS, colorForSeries } from '../theme';
import { AmiiboArt } from '../components/AmiiboArt';

type Props = {
  target: Amiibo | null;
  onClearTarget: () => void;
  onWritten: (amiibo: Amiibo) => void;
  onExplore: () => void;
};

type Busy = 'read' | 'write' | null;

/** Traduce los errores más habituales de la librería NFC a algo legible. */
function friendlyError(error: any): string {
  const message = typeof error?.message === 'string' ? error.message : '';
  if (/cancel/i.test(message)) return 'Operación cancelada.';
  if (/not supported|unsupported|no nfc/i.test(message)) {
    return 'Este dispositivo no soporta NFC.';
  }
  if (/disabled|not enabled|turned off/i.test(message)) {
    return 'El NFC está desactivado. Actívalo en los ajustes del sistema.';
  }
  return message || 'Ha ocurrido un error inesperado.';
}

function mark(value: boolean | null): string {
  if (value === null) return '—';
  return value ? '✓' : '✗';
}

export function NfcScreen({ target, onClearTarget, onWritten, onExplore }: Props) {
  const [nfc, setNfc] = useState<NfcStatus>({ supported: false, enabled: false });
  const [checked, setChecked] = useState(false);
  const [tag, setTag] = useState<TagInfo | null>(null);
  const [mode, setMode] = useState<WriteMode>('locked');
  const [busy, setBusy] = useState<Busy>(null);
  const [progress, setProgress] = useState({ message: '', percent: 0 });
  const [result, setResult] = useState<WriteResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = async () => {
    const status = await getNfcStatus();
    setNfc(status);
    setChecked(true);
  };

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      const status = await getNfcStatus();
      if (mounted) {
        setNfc(status);
        setChecked(true);
      }
    };
    void load();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);

  const handleRead = async () => {
    setError(null);
    setResult(null);
    setBusy('read');
    try {
      const info = await readTagInfo();
      setTag(info);
    } catch (e: any) {
      setError(friendlyError(e));
      setTag(null);
    } finally {
      setBusy(null);
      void refresh();
    }
  };

  const startWrite = () => {
    if (!target || !target.writable) return;
    const locked = mode === 'locked';
    Alert.alert(
      locked ? 'Bloquear etiqueta para siempre' : 'Escribir etiqueta reescribible',
      locked
        ? `Se escribirá "${target.name}" y la etiqueta quedará bloqueada de forma permanente. Es lo necesario para que una consola original lo detecte. ¿Continuar?`
        : `Se escribirá "${target.name}" sin bloquear. Una consola original NO lo detectará; solo funciona en consolas modificadas o para pruebas. ¿Continuar?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: locked ? 'Bloquear' : 'Escribir',
          style: locked ? 'destructive' : 'default',
          onPress: () => void doWrite(),
        },
      ]
    );
  };

  const doWrite = async () => {
    if (!target) return;
    setBusy('write');
    setError(null);
    setResult(null);
    setProgress({ message: 'Preparando…', percent: 0 });
    try {
      const res = await writeAmiibo({
        dataBase64: target.data,
        mode,
        onProgress: (message, percent) => setProgress({ message, percent }),
      });
      setResult(res);
      onWritten(target);
      setTag(null);
    } catch (e: any) {
      setError(friendlyError(e));
    } finally {
      setBusy(null);
      void refresh();
    }
  };

  const statusColor = nfc.supported && nfc.enabled ? COLORS.green : COLORS.amber;
  const statusText = !checked
    ? 'Comprobando…'
    : !nfc.supported
      ? 'Este dispositivo no tiene NFC o no está disponible'
      : nfc.enabled
        ? 'NFC disponible y activado'
        : 'NFC desactivado en el sistema';

  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <Text style={styles.pageTitle}>NFC Manager</Text>
      <Text style={styles.pageDescription}>
        Lee etiquetas NTAG215 y escribe el amiibo que elijas, re-cifrado para el UID real de
        cada etiqueta.
      </Text>

      <View style={styles.statusCard}>
        <View style={[styles.statusIcon, { backgroundColor: `${statusColor}22` }]}>
          <Ionicons name="radio-outline" size={26} color={statusColor} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.statusTitle}>Estado del lector</Text>
          <Text style={[styles.statusValue, { color: statusColor }]}>{statusText}</Text>
        </View>
        {nfc.supported && !nfc.enabled ? (
          <TouchableOpacity style={styles.smallButton} onPress={() => void openNfcSettings()}>
            <Text style={styles.smallButtonText}>Activar</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={styles.smallButton} onPress={() => void refresh()}>
            <Ionicons name="refresh" size={16} color={COLORS.gold} />
          </TouchableOpacity>
        )}
      </View>

      {/* Amiibo seleccionado */}
      <Text style={styles.sectionTitle}>AMIIBO A ESCRIBIR</Text>
      {target ? (
        <View style={styles.targetCard}>
          <View style={styles.targetArt}>
            <AmiiboArt
              thumb={target.thumb}
              name={target.name}
              series={target.series}
              height={86}
              radius={12}
              iconSize={26}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.targetName} numberOfLines={1}>
              {target.name}
            </Text>
            <Text
              style={[styles.targetSeries, { color: colorForSeries(target.series) }]}
              numberOfLines={1}
            >
              {target.series}
            </Text>
            <View style={styles.targetBadge}>
              <Ionicons
                name={target.writable ? 'checkmark-circle' : 'alert-circle'}
                size={12}
                color={target.writable ? COLORS.green : COLORS.amber}
              />
              <Text
                style={[
                  styles.targetBadgeText,
                  { color: target.writable ? COLORS.green : COLORS.amber },
                ]}
              >
                {target.writable ? 'Listo para escribir' : 'No escribible'}
              </Text>
            </View>
          </View>
          <TouchableOpacity onPress={onClearTarget} hitSlop={8}>
            <Ionicons name="close-circle" size={24} color={COLORS.muted} />
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity style={styles.chooseCard} onPress={onExplore} activeOpacity={0.85}>
          <Ionicons name="add-circle-outline" size={26} color={COLORS.gold} />
          <View style={{ flex: 1 }}>
            <Text style={styles.chooseTitle}>Elige un amiibo</Text>
            <Text style={styles.chooseText}>
              Ve a la biblioteca, abre un amiibo y pulsa “Escribir en etiqueta NFC”.
            </Text>
          </View>
          <Ionicons name="arrow-forward" size={18} color={COLORS.muted} />
        </TouchableOpacity>
      )}

      {/* Modo de escritura */}
      {target && target.writable ? (
        <>
          <Text style={styles.sectionTitle}>MODO DE ESCRITURA</Text>
          <View style={styles.modes}>
            <TouchableOpacity
              style={[styles.modeCard, mode === 'locked' && styles.modeCardLocked]}
              onPress={() => setMode('locked')}
              activeOpacity={0.85}
            >
              <View style={styles.modeHeader}>
                <Ionicons
                  name="lock-closed-outline"
                  size={20}
                  color={mode === 'locked' ? COLORS.red : COLORS.muted}
                />
                <View style={[styles.radio, mode === 'locked' && styles.radioLocked]} />
              </View>
              <Text style={styles.modeTitle}>Bloqueada</Text>
              <Text style={styles.modeText}>
                Consola original. El amiibo se queda fijo para siempre (1 etiqueta = 1 amiibo).
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.modeCard, mode === 'rewritable' && styles.modeCardActive]}
              onPress={() => setMode('rewritable')}
              activeOpacity={0.85}
            >
              <View style={styles.modeHeader}>
                <Ionicons
                  name="sync-outline"
                  size={20}
                  color={mode === 'rewritable' ? COLORS.gold : COLORS.muted}
                />
                <View
                  style={[styles.radio, mode === 'rewritable' && styles.radioActive]}
                />
              </View>
              <Text style={styles.modeTitle}>Reescribible</Text>
              <Text style={styles.modeText}>
                Podrás cambiar el amiibo, pero solo funciona en consolas modificadas o para
                pruebas.
              </Text>
            </TouchableOpacity>
          </View>

          <View
            style={[
              styles.warningBox,
              mode === 'locked' ? styles.warningDanger : styles.warningInfo,
            ]}
          >
            <Ionicons
              name={mode === 'locked' ? 'warning' : 'alert-circle'}
              size={18}
              color={mode === 'locked' ? COLORS.red : COLORS.amber}
            />
            <Text
              style={[
                styles.warningText,
                { color: mode === 'locked' ? COLORS.red : COLORS.amber },
              ]}
            >
              {mode === 'locked'
                ? 'Recomendado. Una consola original SOLO detecta el amiibo si la etiqueta queda bloqueada. Esta acción es irreversible.'
                : 'Aviso: una consola original NO detectará este amiibo. Usa este modo solo con consolas modificadas (NFCheckRem) o para pruebas.'}
            </Text>
          </View>

          <TouchableOpacity
            style={[styles.writeButton, busy !== null && styles.buttonDisabled]}
            onPress={startWrite}
            disabled={busy !== null}
            activeOpacity={0.85}
          >
            <Ionicons name="radio" size={19} color="#15101f" />
            <Text style={styles.writeButtonText}>
              {busy === 'write' ? 'Escribiendo…' : 'Acercar etiqueta y escribir'}
            </Text>
          </TouchableOpacity>
        </>
      ) : null}

      {/* Progreso */}
      {busy === 'write' ? (
        <View style={styles.progressCard}>
          <Text style={styles.progressMessage}>{progress.message}</Text>
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                { width: `${Math.max(2, Math.min(100, progress.percent))}%` as `${number}%` },
              ]}
            />
          </View>
          <Text style={styles.progressPercent}>{progress.percent}%</Text>
          <Text style={styles.progressHint}>No muevas la etiqueta del lector.</Text>
        </View>
      ) : null}

      {/* Resultado */}
      {result ? (
        <View style={[styles.resultCard, !result.verified && styles.resultWarn]}>
          <Ionicons
            name={result.verified ? 'checkmark-circle' : 'alert-circle'}
            size={24}
            color={result.verified ? COLORS.green : COLORS.amber}
          />
          <View style={{ flex: 1 }}>
            <Text style={styles.resultTitle}>
              {result.verified
                ? result.mode === 'locked'
                  ? 'Amiibo bloqueado y listo para la consola'
                  : 'Amiibo escrito (sin bloquear)'
                : 'Escrito, pero la verificación no coincide'}
            </Text>
            <Text style={styles.resultText}>
              UID {result.uidHex.toUpperCase()} ·{' '}
              {result.mode === 'locked' ? 'bloqueado' : 'reescribible'}
            </Text>
            <Text style={styles.resultText}>
              CC {mark(result.checks.cc)} · Datos {mark(result.checks.data)}
              {result.mode === 'locked'
                ? ` · Lock ${mark(result.checks.lock)} · Config ${mark(
                    result.checks.config
                  )} · Password ${mark(result.checks.password)}`
                : ''}
            </Text>
            <Text style={styles.resultText}>
              {result.mode === 'rewritable'
                ? 'Sin bloquear: solo una consola modificada lo detectará. Para consola original vuelve a escribir en modo Bloqueada (gastarás la etiqueta).'
                : result.verified
                  ? 'Ya puedes probarlo en la consola. Si no lo detecta, acerca la etiqueta al punto NFC y espera unos segundos.'
                  : 'No se pudo confirmar toda la configuración. Prueba a leer la etiqueta más abajo.'}
            </Text>
          </View>
        </View>
      ) : null}

      {error ? (
        <View style={styles.errorCard}>
          <Ionicons name="close-circle" size={22} color={COLORS.red} />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      {/* Leer etiqueta */}
      <Text style={styles.sectionTitle}>LEER ETIQUETA</Text>
      <TouchableOpacity
        style={[styles.readButton, busy !== null && styles.buttonDisabled]}
        onPress={() => void handleRead()}
        disabled={busy !== null}
        activeOpacity={0.85}
      >
        <Ionicons name="scan-outline" size={19} color={COLORS.gold} />
        <Text style={styles.readButtonText}>
          {busy === 'read' ? 'Leyendo…' : 'Acercar etiqueta para leerla'}
        </Text>
      </TouchableOpacity>

      {tag ? (
        <View style={styles.tagCard}>
          <TagRow label="UID" value={tag.uidHex.toUpperCase()} />
          <TagRow label="Modelo" value={tag.model} />
          <TagRow label="Tipo" value={tag.isAmiibo ? 'Amiibo (CC F1 10 FF EE)' : 'Vacía / NDEF'} />
          <TagRow
            label="Lock de datos"
            value={
              tag.dynamicLocked == null
                ? 'No legible (protegida)'
                : tag.dynamicLocked
                  ? 'Aplicado (01 00 0F)'
                  : 'No aplicado'
            }
            color={
              tag.dynamicLocked == null ? COLORS.muted : tag.dynamicLocked ? COLORS.green : COLORS.amber
            }
          />
          <TagRow
            label="Config amiibo"
            value={
              tag.configOk == null
                ? 'No legible'
                : tag.configOk
                  ? 'Correcta (AUTH0=4)'
                  : 'No configurada'
            }
            color={tag.configOk == null ? COLORS.muted : tag.configOk ? COLORS.green : COLORS.amber}
          />
          <TagRow
            label="Estado"
            value={
              tag.isAmiibo && tag.locked && tag.configOk
                ? 'Amiibo completo — listo para consola'
                : tag.isAmiibo && !tag.locked
                  ? 'Amiibo sin bloquear — solo consola modificada'
                  : tag.locked
                    ? 'Bloqueada (solo lectura)'
                    : 'Sin bloquear (escribible)'
            }
            color={tag.isAmiibo && tag.locked && tag.configOk ? COLORS.green : COLORS.amber}
          />
          {tag.versionHex ? <TagRow label="Versión" value={tag.versionHex.toUpperCase()} /> : null}
        </View>
      ) : null}

      <View style={styles.infoCard}>
        <Text style={styles.infoTitle}>Si la consola no lo detecta</Text>
        <Text style={styles.infoText}>
          • Las consolas originales solo reconocen etiquetas <Text style={styles.infoStrong}>bloqueadas</Text>.
          Si escribiste en modo reescribible, la etiqueta aún es reutilizable: vuelve a escribirla
          en modo Bloqueada.
        </Text>
        <Text style={styles.infoText}>
          • Comprueba que el NFC del móvil está activado y mantén la etiqueta quieta hasta que
          termine el 100%.
        </Text>
        <Text style={styles.infoText}>
          • Usa NTAG215 originales: algunas imitaciones baratas aceptan los datos pero no la
          configuración, y la consola las ignora.
        </Text>
      </View>

      <View style={styles.infoCard}>
        <Text style={styles.infoTitle}>Cómo funciona</Text>
        <Text style={styles.infoText}>
          • El amiibo se re-cifra para el UID de tu etiqueta, así que el HMAC es válido y no
          necesitas el dump original de esa etiqueta.
        </Text>
        <Text style={styles.infoText}>
          • Una NTAG215 tiene 504 bytes de datos útiles y su identidad queda ligada a la
          etiqueta. Con el modo reescribible puedes cambiar el amiibo; con el modo bloqueado,
          no.
        </Text>
        <Text style={styles.infoText}>
          • La app verifica al terminar que la CC, el lock, la configuración y la password
          quedaron escritos, y te lo muestra con ✓ / ✗.
        </Text>
      </View>
    </ScrollView>
  );
}

function TagRow({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={styles.tagRow}>
      <Text style={styles.tagLabel}>{label}</Text>
      <Text style={[styles.tagValue, color ? { color } : null]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 20,
    paddingBottom: 44,
    maxWidth: 760,
    width: '100%',
    alignSelf: 'center',
  },
  pageTitle: {
    color: COLORS.text,
    fontSize: 28,
    fontWeight: '900',
  },
  pageDescription: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 6,
    marginBottom: 20,
    lineHeight: 18,
  },
  statusCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
  },
  statusIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusTitle: {
    color: COLORS.muted,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
  },
  statusValue: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 4,
  },
  smallButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceLight,
  },
  smallButtonText: {
    color: COLORS.gold,
    fontSize: 11,
    fontWeight: '800',
  },
  sectionTitle: {
    color: COLORS.muted,
    fontSize: 10,
    letterSpacing: 2,
    fontWeight: '800',
    marginTop: 26,
    marginBottom: 12,
  },
  targetCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
  },
  targetArt: {
    width: 86,
  },
  targetName: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '900',
  },
  targetSeries: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 2,
  },
  targetBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 7,
  },
  targetBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  chooseCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.border,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
  },
  chooseTitle: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '800',
  },
  chooseText: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 3,
    lineHeight: 16,
  },
  modes: {
    flexDirection: 'row',
    gap: 10,
  },
  modeCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
  },
  modeCardActive: {
    borderColor: COLORS.gold,
    backgroundColor: '#2a2415',
  },
  modeCardLocked: {
    borderColor: COLORS.red,
    backgroundColor: '#2a1717',
  },
  modeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  radio: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: COLORS.muted,
  },
  radioActive: {
    borderColor: COLORS.gold,
    backgroundColor: COLORS.gold,
  },
  radioLocked: {
    borderColor: COLORS.red,
    backgroundColor: COLORS.red,
  },
  modeTitle: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '900',
  },
  modeText: {
    color: COLORS.muted,
    fontSize: 10,
    lineHeight: 15,
    marginTop: 5,
  },
  warningBox: {
    flexDirection: 'row',
    gap: 9,
    padding: 12,
    borderRadius: 12,
    marginTop: 12,
    borderWidth: 1,
  },
  warningInfo: {
    backgroundColor: '#2a2415',
    borderColor: '#4a3c1f',
  },
  warningDanger: {
    backgroundColor: '#2a1717',
    borderColor: '#5a2727',
  },
  warningText: {
    flex: 1,
    fontSize: 10,
    lineHeight: 16,
  },
  writeButton: {
    backgroundColor: COLORS.gold,
    borderRadius: 13,
    paddingVertical: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    marginTop: 16,
  },
  writeButtonText: {
    color: '#15101f',
    fontWeight: '900',
    fontSize: 13,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  progressCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    marginTop: 16,
  },
  progressMessage: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '700',
  },
  progressTrack: {
    height: 9,
    backgroundColor: COLORS.surfaceLight,
    borderRadius: 6,
    marginTop: 12,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: COLORS.gold,
    borderRadius: 6,
  },
  progressPercent: {
    color: COLORS.gold,
    fontSize: 11,
    fontWeight: '800',
    marginTop: 8,
  },
  progressHint: {
    color: COLORS.muted,
    fontSize: 10,
    marginTop: 4,
  },
  resultCard: {
    backgroundColor: '#16372c',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1f5c47',
    padding: 14,
    flexDirection: 'row',
    gap: 11,
    marginTop: 16,
  },
  resultWarn: {
    backgroundColor: '#3a2d17',
    borderColor: '#5c4720',
  },
  resultTitle: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '900',
  },
  resultText: {
    color: COLORS.muted,
    fontSize: 10,
    lineHeight: 16,
    marginTop: 3,
  },
  errorCard: {
    backgroundColor: '#2a1717',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#5a2727',
    padding: 14,
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  errorText: {
    flex: 1,
    color: COLORS.red,
    fontSize: 11,
    lineHeight: 17,
  },
  readButton: {
    backgroundColor: COLORS.surface,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },
  readButtonText: {
    color: COLORS.gold,
    fontWeight: '800',
    fontSize: 12,
  },
  tagCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 15,
    paddingVertical: 6,
    marginTop: 12,
  },
  tagRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
    gap: 12,
  },
  tagLabel: {
    color: COLORS.muted,
    fontSize: 11,
  },
  tagValue: {
    color: COLORS.text,
    fontSize: 11,
    fontWeight: '700',
    flexShrink: 1,
    textAlign: 'right',
  },
  infoCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    marginTop: 22,
  },
  infoTitle: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '900',
    marginBottom: 8,
  },
  infoText: {
    color: COLORS.muted,
    fontSize: 10,
    lineHeight: 17,
    marginTop: 6,
  },
  infoStrong: {
    color: COLORS.text,
    fontWeight: '900',
  },
});
