import React from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Amiibo } from '../data/catalog';
import { COLORS, colorForSeries } from '../theme';
import { AmiiboArt } from './AmiiboArt';

type Props = {
  amiibo: Amiibo | null;
  collected: boolean;
  onClose: () => void;
  onToggleCollect: () => void;
  onWrite: () => void;
};

export function DetailModal({ amiibo, collected, onClose, onToggleCollect, onWrite }: Props) {
  if (!amiibo) return null;
  const tint = colorForSeries(amiibo.series);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <TouchableOpacity style={styles.close} onPress={onClose} hitSlop={10}>
            <Ionicons name="close" size={24} color={COLORS.text} />
          </TouchableOpacity>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
            <AmiiboArt
              thumb={amiibo.thumb}
              name={amiibo.name}
              series={amiibo.series}
              height={180}
              radius={16}
              iconSize={56}
            />

            <Text style={styles.title}>{amiibo.name}</Text>
            <Text style={[styles.series, { color: tint }]}>{amiibo.series}</Text>
            {amiibo.sub ? <Text style={styles.sub}>{amiibo.sub}</Text> : null}

            <View style={styles.badges}>
              <View style={[styles.badge, amiibo.writable ? styles.badgeOk : styles.badgeWarn]}>
                <Ionicons
                  name={amiibo.writable ? 'checkmark-circle' : 'alert-circle'}
                  size={13}
                  color={amiibo.writable ? COLORS.green : COLORS.amber}
                />
                <Text
                  style={[
                    styles.badgeText,
                    { color: amiibo.writable ? COLORS.green : COLORS.amber },
                  ]}
                >
                  {amiibo.writable ? 'Compatible NTAG215' : 'Dump no escribible'}
                </Text>
              </View>
              <Text style={styles.id} numberOfLines={1}>
                {amiibo.id}
              </Text>
            </View>

            <TouchableOpacity
              style={[styles.primary, !amiibo.writable && styles.primaryDisabled]}
              onPress={onWrite}
              disabled={!amiibo.writable}
              activeOpacity={0.85}
            >
              <Ionicons name="radio" size={18} color="#15101f" />
              <Text style={styles.primaryText}>Escribir en etiqueta NFC</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.secondary} onPress={onToggleCollect} activeOpacity={0.85}>
              <Ionicons
                name={collected ? 'remove-circle-outline' : 'add-circle-outline'}
                size={18}
                color={collected ? COLORS.red : COLORS.gold}
              />
              <Text style={[styles.secondaryText, collected && { color: COLORS.red }]}>
                {collected ? 'Quitar de la colección' : 'Añadir a la colección'}
              </Text>
            </TouchableOpacity>

            {!amiibo.writable ? (
              <Text style={styles.note}>
                Este dump no tiene el formato estándar de un NTAG215, así que no se puede
                escribir en una etiqueta.
              </Text>
            ) : (
              <Text style={styles.note}>
                Podrás elegir entre escritura reescribible (solo consolas modificadas) o
                bloqueo permanente (consolas originales).
              </Text>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: '#000000c8',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 22,
    width: '100%',
    maxWidth: 420,
    maxHeight: '92%',
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingTop: 14,
  },
  close: {
    alignSelf: 'flex-end',
    paddingHorizontal: 16,
    paddingBottom: 4,
  },
  content: {
    paddingHorizontal: 22,
    paddingBottom: 24,
  },
  title: {
    color: COLORS.text,
    fontSize: 24,
    fontWeight: '900',
    marginTop: 16,
    textAlign: 'center',
  },
  series: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: 4,
    textAlign: 'center',
  },
  sub: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 3,
    textAlign: 'center',
  },
  badges: {
    marginTop: 16,
    marginBottom: 18,
    alignItems: 'center',
    gap: 8,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
  },
  badgeOk: {
    backgroundColor: '#16372c',
    borderColor: '#1f5c47',
  },
  badgeWarn: {
    backgroundColor: '#3a2d17',
    borderColor: '#5c4720',
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  id: {
    color: COLORS.muted,
    fontSize: 9,
  },
  primary: {
    backgroundColor: COLORS.gold,
    paddingVertical: 14,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },
  primaryDisabled: {
    opacity: 0.4,
  },
  primaryText: {
    color: '#15101f',
    fontWeight: '900',
    fontSize: 13,
  },
  secondary: {
    marginTop: 10,
    paddingVertical: 13,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceLight,
  },
  secondaryText: {
    color: COLORS.gold,
    fontWeight: '800',
    fontSize: 12,
  },
  note: {
    color: COLORS.muted,
    fontSize: 10,
    lineHeight: 16,
    textAlign: 'center',
    marginTop: 16,
  },
});
