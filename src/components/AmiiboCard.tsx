import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Amiibo } from '../data/catalog';
import { COLORS, colorForSeries } from '../theme';
import { AmiiboArt } from './AmiiboArt';

type Props = {
  amiibo: Amiibo;
  collected: boolean;
  onPress: () => void;
  onToggleCollect: () => void;
};

export function AmiiboCard({ amiibo, collected, onPress, onToggleCollect }: Props) {
  const tint = colorForSeries(amiibo.series);

  return (
    <TouchableOpacity style={styles.card} activeOpacity={0.85} onPress={onPress}>
      <AmiiboArt
        thumb={amiibo.thumb}
        name={amiibo.name}
        series={amiibo.series}
        height={118}
        radius={11}
      >
        {!amiibo.writable ? (
          <View style={styles.badgeTop}>
            <Ionicons name="alert-circle" size={12} color={COLORS.amber} />
            <Text style={styles.badgeTopText}>No escribible</Text>
          </View>
        ) : null}
      </AmiiboArt>

      <Text style={styles.name} numberOfLines={1}>
        {amiibo.name}
      </Text>
      <Text style={[styles.series, { color: tint }]} numberOfLines={1}>
        {amiibo.series}
      </Text>

      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.collect, collected && styles.collected]}
          onPress={onToggleCollect}
          hitSlop={6}
        >
          <Ionicons
            name={collected ? 'checkmark' : 'add'}
            size={15}
            color={collected ? COLORS.green : COLORS.gold}
          />
          <Text style={[styles.collectText, collected && { color: COLORS.green }]}>
            {collected ? 'En colección' : 'Añadir'}
          </Text>
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 12,
  },
  badgeTop: {
    position: 'absolute',
    top: 6,
    right: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#171321ee',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  badgeTopText: {
    color: COLORS.amber,
    fontSize: 8,
    fontWeight: '700',
  },
  name: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '800',
    marginTop: 10,
  },
  series: {
    fontSize: 10,
    marginTop: 3,
    fontWeight: '600',
  },
  footer: {
    marginTop: 10,
  },
  collect: {
    backgroundColor: '#352b24',
    borderRadius: 8,
    paddingVertical: 8,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 4,
  },
  collected: {
    backgroundColor: '#16372c',
  },
  collectText: {
    color: COLORS.gold,
    fontSize: 10,
    fontWeight: 'bold',
  },
});
