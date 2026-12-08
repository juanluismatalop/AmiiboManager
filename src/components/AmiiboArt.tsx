import React from 'react';
import { Image, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { THUMBS } from '../data/thumbs';
import { COLORS, colorForSeries, initialsOf } from '../theme';

type Props = {
  thumb: string | null;
  name: string;
  series: string;
  /** Altura del contenedor; el ancho lo decide el padre. */
  height: number;
  radius?: number;
  iconSize?: number;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
};

/** Arte de un amiibo: miniatura real si existe, o iniciales con color de serie. */
export function AmiiboArt({
  thumb,
  name,
  series,
  height,
  radius = 12,
  iconSize = 34,
  style,
  children,
}: Props) {
  const source = thumb ? THUMBS[thumb] : undefined;
  const tint = colorForSeries(series);

  return (
    <View
      style={[
        styles.wrap,
        { height, borderRadius: radius, backgroundColor: `${tint}22` },
        style,
      ]}
    >
      {source ? (
        <Image source={source} style={styles.image} resizeMode="contain" />
      ) : (
        <View style={styles.fallback}>
          <Text style={[styles.initials, { color: tint, fontSize: iconSize }]}>
            {initialsOf(name)}
          </Text>
          <Text style={styles.fallbackLabel} numberOfLines={1}>
            {series}
          </Text>
        </View>
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  initials: {
    fontWeight: '900',
    letterSpacing: 1,
  },
  fallbackLabel: {
    color: COLORS.muted,
    fontSize: 9,
    marginTop: 6,
    maxWidth: '90%',
  },
});
