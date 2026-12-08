import React, { useMemo, useState } from 'react';
import {
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AMIIBOS, SERIES, type Amiibo } from '../data/catalog';
import { COLORS } from '../theme';
import { AmiiboCard } from '../components/AmiiboCard';

type Props = {
  collection: string[];
  onSelect: (amiibo: Amiibo) => void;
  onToggleCollect: (id: string) => void;
};

export function LibraryScreen({ collection, onSelect, onToggleCollect }: Props) {
  const [search, setSearch] = useState('');
  const [series, setSeries] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return AMIIBOS.filter((amiibo) => {
      if (series && amiibo.series !== series) return false;
      if (!needle) return true;
      return `${amiibo.name} ${amiibo.series} ${amiibo.sub} ${amiibo.id}`
        .toLowerCase()
        .includes(needle);
    });
  }, [search, series]);

  return (
    <FlatList
      data={filtered}
      keyExtractor={(item) => item.id}
      numColumns={2}
      columnWrapperStyle={styles.row}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      initialNumToRender={8}
      maxToRenderPerBatch={10}
      windowSize={7}
      removeClippedSubviews
      ListHeaderComponent={
        <View>
          <Text style={styles.pageTitle}>Biblioteca</Text>
          <Text style={styles.pageDescription}>
            {AMIIBOS.length} amiibo disponibles. Elige uno para escribirlo en una etiqueta.
          </Text>

          <View style={styles.searchBox}>
            <Ionicons name="search" size={19} color={COLORS.muted} />
            <TextInput
              style={styles.searchInput}
              placeholder="Buscar amiibo, serie o juego…"
              placeholderTextColor={COLORS.muted}
              value={search}
              onChangeText={setSearch}
              autoCorrect={false}
            />
            {search.length > 0 && (
              <TouchableOpacity onPress={() => setSearch('')} hitSlop={8}>
                <Ionicons name="close-circle" size={19} color={COLORS.muted} />
              </TouchableOpacity>
            )}
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chips}
          >
            <TouchableOpacity
              style={[styles.chip, series === null && styles.chipActive]}
              onPress={() => setSeries(null)}
            >
              <Text style={[styles.chipText, series === null && styles.chipTextActive]}>
                Todas
              </Text>
            </TouchableOpacity>
            {SERIES.map((item) => {
              const active = series === item;
              return (
                <TouchableOpacity
                  key={item}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => setSeries(active ? null : item)}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{item}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <View style={styles.resultsRow}>
            <Text style={styles.resultsText}>{filtered.length} RESULTADOS</Text>
            {(search.length > 0 || series !== null) && (
              <TouchableOpacity
                onPress={() => {
                  setSearch('');
                  setSeries(null);
                }}
              >
                <Text style={styles.clearText}>Limpiar filtros</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      }
      ListEmptyComponent={
        <View style={styles.empty}>
          <Ionicons name="search-outline" size={42} color={COLORS.muted} />
          <Text style={styles.emptyTitle}>Sin resultados</Text>
          <Text style={styles.emptyText}>Prueba con otro nombre o quita los filtros.</Text>
        </View>
      }
      renderItem={({ item }) => (
        <View style={styles.cell}>
          <AmiiboCard
            amiibo={item}
            collected={collection.includes(item.id)}
            onPress={() => onSelect(item)}
            onToggleCollect={() => onToggleCollect(item.id)}
          />
        </View>
      )}
    />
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
  row: {
    gap: 12,
  },
  cell: {
    flex: 1,
    maxWidth: '50%',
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
  searchBox: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  searchInput: {
    flex: 1,
    color: COLORS.text,
    fontSize: 13,
    outlineStyle: 'none',
  } as any,
  chips: {
    gap: 8,
    paddingVertical: 14,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipActive: {
    backgroundColor: COLORS.gold,
    borderColor: COLORS.gold,
  },
  chipText: {
    color: COLORS.muted,
    fontSize: 11,
    fontWeight: '600',
  },
  chipTextActive: {
    color: '#15101f',
    fontWeight: '900',
  },
  resultsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  resultsText: {
    color: COLORS.muted,
    fontSize: 10,
    letterSpacing: 1.6,
    fontWeight: '700',
  },
  clearText: {
    color: COLORS.gold,
    fontSize: 11,
    fontWeight: '700',
  },
  empty: {
    alignItems: 'center',
    paddingVertical: 50,
  },
  emptyTitle: {
    color: COLORS.text,
    fontWeight: '800',
    fontSize: 16,
    marginTop: 12,
  },
  emptyText: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 6,
  },
});
