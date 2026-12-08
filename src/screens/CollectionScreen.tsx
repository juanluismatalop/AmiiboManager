import React from 'react';
import { FlatList, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AMIIBOS, type Amiibo } from '../data/catalog';
import { COLORS } from '../theme';
import { AmiiboCard } from '../components/AmiiboCard';

type Props = {
  collection: string[];
  onSelect: (amiibo: Amiibo) => void;
  onToggleCollect: (id: string) => void;
  onExplore: () => void;
};

export function CollectionScreen({ collection, onSelect, onToggleCollect, onExplore }: Props) {
  const byId = new Map(AMIIBOS.map((a) => [a.id, a]));
  const items = collection
    .map((id) => byId.get(id))
    .filter((a): a is Amiibo => Boolean(a))
    .reverse();

  return (
    <FlatList
      data={items}
      keyExtractor={(item) => item.id}
      numColumns={2}
      columnWrapperStyle={styles.row}
      contentContainerStyle={styles.content}
      ListHeaderComponent={
        <View>
          <Text style={styles.pageTitle}>Mi colección</Text>
          <Text style={styles.pageDescription}>
            Los amiibo que has guardado en esta sesión.
          </Text>

          <View style={styles.summary}>
            <Ionicons name="trophy-outline" size={28} color={COLORS.gold} />
            <View>
              <Text style={styles.total}>{items.length}</Text>
              <Text style={styles.totalLabel}>AMIIBO GUARDADOS</Text>
            </View>
          </View>
        </View>
      }
      ListEmptyComponent={
        <View style={styles.empty}>
          <Ionicons name="albums-outline" size={48} color={COLORS.muted} />
          <Text style={styles.emptyTitle}>Tu colección está vacía</Text>
          <Text style={styles.emptyText}>Añade amiibo desde la biblioteca.</Text>
          <TouchableOpacity style={styles.primary} onPress={onExplore} activeOpacity={0.85}>
            <Text style={styles.primaryText}>Ir a la biblioteca</Text>
            <Ionicons name="arrow-forward" size={17} color="#15101f" />
          </TouchableOpacity>
        </View>
      }
      renderItem={({ item }) => (
        <View style={styles.cell}>
          <AmiiboCard
            amiibo={item}
            collected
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
  },
  summary: {
    backgroundColor: COLORS.surface,
    padding: 18,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  total: {
    color: COLORS.gold,
    fontSize: 26,
    fontWeight: '900',
  },
  totalLabel: {
    color: COLORS.muted,
    fontSize: 9,
    letterSpacing: 1.4,
    fontWeight: '700',
  },
  empty: {
    alignItems: 'center',
    paddingVertical: 46,
    paddingHorizontal: 18,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyTitle: {
    color: COLORS.text,
    fontWeight: '800',
    fontSize: 17,
    marginTop: 14,
  },
  emptyText: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 6,
  },
  primary: {
    backgroundColor: COLORS.gold,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 18,
  },
  primaryText: {
    color: '#15101f',
    fontWeight: '900',
    fontSize: 12,
  },
});
