import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AMIIBOS, AMIIBO_COUNT, type Amiibo } from '../data/catalog';
import { COLORS, colorForSeries } from '../theme';
import { AmiiboArt } from '../components/AmiiboArt';

type Props = {
  collectionCount: number;
  onExplore: () => void;
  onOpenNfc: () => void;
  onSelect: (amiibo: Amiibo) => void;
};

const POPULAR = ['Mario', 'Link', 'Pikachu', 'Kirby'];

export function HomeScreen({ collectionCount, onExplore, onOpenNfc, onSelect }: Props) {
  const popular = POPULAR.map((name) => AMIIBOS.find((a) => a.name === name)).filter(
    (a): a is Amiibo => Boolean(a)
  );
  const featured = (popular.length === 4 ? popular : AMIIBOS.filter((a) => a.thumb).slice(0, 4));

  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.hero}>
        <Text style={styles.heroLabel}>BIENVENIDO A</Text>
        <Text style={styles.heroTitle}>Tu universo amiibo.</Text>
        <Text style={styles.heroText}>
          Explora el catálogo completo, guarda tus favoritos y escribe amiibo reales en
          etiquetas NFC NTAG215.
        </Text>

        <TouchableOpacity style={styles.primary} onPress={onExplore} activeOpacity={0.85}>
          <Text style={styles.primaryText}>Explorar biblioteca</Text>
          <Ionicons name="arrow-forward" size={18} color="#15101f" />
        </TouchableOpacity>
      </View>

      <Text style={styles.sectionTitle}>TU ACTIVIDAD</Text>
      <View style={styles.stats}>
        <Stat icon="albums-outline" value={String(collectionCount)} label="Colección" />
        <Stat icon="grid-outline" value={String(AMIIBO_COUNT)} label="Amiibo" />
        <Stat icon="radio-outline" value="NTAG215" label="Etiquetas" />
      </View>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>DESTACADOS</Text>
        <TouchableOpacity onPress={onExplore}>
          <Text style={styles.seeAll}>Ver todos →</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.featuredGrid}>
        {featured.map((amiibo) => (
          <TouchableOpacity
            key={amiibo.id}
            style={styles.featuredCard}
            onPress={() => onSelect(amiibo)}
            activeOpacity={0.85}
          >
            <AmiiboArt
              thumb={amiibo.thumb}
              name={amiibo.name}
              series={amiibo.series}
              height={96}
              radius={11}
              iconSize={30}
            />
            <Text style={styles.featuredName} numberOfLines={1}>
              {amiibo.name}
            </Text>
            <Text
              style={[styles.featuredSeries, { color: colorForSeries(amiibo.series) }]}
              numberOfLines={1}
            >
              {amiibo.series}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <TouchableOpacity style={styles.nfcBanner} onPress={onOpenNfc} activeOpacity={0.85}>
        <View style={styles.nfcIcon}>
          <Ionicons name="radio-outline" size={26} color={COLORS.gold} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.nfcTitle}>GESTOR NFC</Text>
          <Text style={styles.nfcText}>
            Lee una etiqueta o escribe el amiibo que hayas elegido.
          </Text>
        </View>
        <Ionicons name="arrow-forward-circle" size={30} color={COLORS.gold} />
      </TouchableOpacity>

      <Text style={styles.footnote}>
        La escritura NFC requiere una compilación nativa de Android (no funciona en Expo Go)
        y una etiqueta NTAG215.
      </Text>
    </ScrollView>
  );
}

function Stat({
  icon,
  value,
  label,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  value: string;
  label: string;
}) {
  return (
    <View style={styles.statCard}>
      <Ionicons name={icon} size={20} color={COLORS.gold} />
      <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 20,
    paddingBottom: 40,
    maxWidth: 1200,
    width: '100%',
    alignSelf: 'center',
  },
  hero: {
    backgroundColor: COLORS.surface,
    padding: 26,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  heroLabel: {
    color: COLORS.gold,
    fontSize: 10,
    fontWeight: 'bold',
    letterSpacing: 2.6,
  },
  heroTitle: {
    fontSize: 30,
    color: COLORS.text,
    fontWeight: '900',
    marginTop: 10,
  },
  heroText: {
    color: COLORS.muted,
    lineHeight: 21,
    fontSize: 13,
    marginTop: 10,
    maxWidth: 560,
  },
  primary: {
    backgroundColor: COLORS.gold,
    paddingHorizontal: 20,
    paddingVertical: 13,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    marginTop: 20,
    alignSelf: 'flex-start',
  },
  primaryText: {
    color: '#15101f',
    fontWeight: '900',
    fontSize: 13,
  },
  sectionTitle: {
    color: COLORS.muted,
    fontSize: 10,
    letterSpacing: 2,
    fontWeight: '800',
    marginTop: 28,
    marginBottom: 14,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  seeAll: {
    color: COLORS.gold,
    fontSize: 11,
    fontWeight: '700',
    marginTop: 14,
  },
  stats: {
    flexDirection: 'row',
    gap: 10,
  },
  statCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  statValue: {
    color: COLORS.text,
    fontSize: 19,
    fontWeight: '900',
    marginTop: 10,
  },
  statLabel: {
    color: COLORS.muted,
    fontSize: 9,
    marginTop: 4,
  },
  featuredGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  featuredCard: {
    flexGrow: 1,
    flexBasis: 140,
    maxWidth: '50%',
    backgroundColor: COLORS.surface,
    borderRadius: 15,
    padding: 9,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  featuredName: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '800',
    marginTop: 9,
  },
  featuredSeries: {
    fontSize: 9,
    fontWeight: '700',
    marginTop: 3,
  },
  nfcBanner: {
    backgroundColor: COLORS.surfaceLight,
    borderRadius: 16,
    padding: 16,
    marginTop: 26,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  nfcIcon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: '#171321',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nfcTitle: {
    color: COLORS.text,
    fontWeight: '900',
    fontSize: 12,
    letterSpacing: 1,
  },
  nfcText: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 4,
    lineHeight: 16,
  },
  footnote: {
    color: COLORS.muted,
    fontSize: 10,
    lineHeight: 16,
    marginTop: 22,
  },
});
