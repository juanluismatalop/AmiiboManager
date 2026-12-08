import React, { useCallback, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import type { Amiibo } from './src/data/catalog';
import { COLORS } from './src/theme';
import { DetailModal } from './src/components/DetailModal';
import { HomeScreen } from './src/screens/HomeScreen';
import { LibraryScreen } from './src/screens/LibraryScreen';
import { NfcScreen } from './src/screens/NfcScreen';
import { CollectionScreen } from './src/screens/CollectionScreen';

type Tab = 'Inicio' | 'Biblioteca' | 'NFC Manager' | 'Colección';

const TABS: { name: Tab; icon: keyof typeof Ionicons.glyphMap }[] = [
  { name: 'Inicio', icon: 'home-outline' },
  { name: 'Biblioteca', icon: 'grid-outline' },
  { name: 'NFC Manager', icon: 'radio-outline' },
  { name: 'Colección', icon: 'albums-outline' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>('Inicio');
  const [collection, setCollection] = useState<string[]>([]);
  const [selected, setSelected] = useState<Amiibo | null>(null);
  const [writeTarget, setWriteTarget] = useState<Amiibo | null>(null);

  const toggleCollect = useCallback((id: string) => {
    setCollection((previous) =>
      previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id]
    );
  }, []);

  const addToCollection = useCallback((amiibo: Amiibo) => {
    setCollection((previous) =>
      previous.includes(amiibo.id) ? previous : [...previous, amiibo.id]
    );
  }, []);

  const handleWrite = (amiibo: Amiibo) => {
    setWriteTarget(amiibo);
    setSelected(null);
    setActiveTab('NFC Manager');
  };

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      <View style={styles.header}>
        <View>
          <Text style={styles.logo}>
            AMIIBO<Text style={styles.logoGold}> MANAGER</Text>
          </Text>
          <Text style={styles.headerSubtitle}>NFC COLLECTION CENTER</Text>
        </View>
        <View style={styles.headerRight}>
          <View style={styles.collectionPill}>
            <Ionicons name="albums-outline" size={15} color={COLORS.gold} />
            <Text style={styles.collectionPillText}>{collection.length}</Text>
          </View>
          <View style={styles.profile}>
            <Ionicons name="game-controller" size={22} color={COLORS.gold} />
          </View>
        </View>
      </View>

      <View style={styles.content}>
        <View style={[styles.screen, activeTab !== 'Inicio' && styles.hidden]}>
          <HomeScreen
            collectionCount={collection.length}
            onExplore={() => setActiveTab('Biblioteca')}
            onOpenNfc={() => setActiveTab('NFC Manager')}
            onSelect={setSelected}
          />
        </View>
        <View style={[styles.screen, activeTab !== 'Biblioteca' && styles.hidden]}>
          <LibraryScreen
            collection={collection}
            onSelect={setSelected}
            onToggleCollect={toggleCollect}
          />
        </View>
        <View style={[styles.screen, activeTab !== 'NFC Manager' && styles.hidden]}>
          <NfcScreen
            target={writeTarget}
            onClearTarget={() => setWriteTarget(null)}
            onWritten={addToCollection}
            onExplore={() => setActiveTab('Biblioteca')}
          />
        </View>
        <View style={[styles.screen, activeTab !== 'Colección' && styles.hidden]}>
          <CollectionScreen
            collection={collection}
            onSelect={setSelected}
            onToggleCollect={toggleCollect}
            onExplore={() => setActiveTab('Biblioteca')}
          />
        </View>
      </View>

      <View style={styles.bottomBar}>
        {TABS.map((tab) => {
          const active = activeTab === tab.name;
          return (
            <TouchableOpacity
              key={tab.name}
              style={styles.tab}
              onPress={() => setActiveTab(tab.name)}
              activeOpacity={0.7}
            >
              <Ionicons
                name={tab.icon}
                size={21}
                color={active ? COLORS.gold : COLORS.muted}
              />
              <Text style={[styles.tabText, active && styles.activeTabText]} numberOfLines={1}>
                {tab.name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <DetailModal
        amiibo={selected}
        collected={selected ? collection.includes(selected.id) : false}
        onClose={() => setSelected(null)}
        onToggleCollect={() => selected && toggleCollect(selected.id)}
        onWrite={() => selected && handleWrite(selected)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    height: 72,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  logo: {
    color: COLORS.text,
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  logoGold: {
    color: COLORS.gold,
  },
  headerSubtitle: {
    color: COLORS.muted,
    fontSize: 8,
    letterSpacing: 2,
    marginTop: 4,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  collectionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  collectionPillText: {
    color: COLORS.gold,
    fontSize: 12,
    fontWeight: '900',
  },
  profile: {
    backgroundColor: COLORS.surfaceLight,
    width: 40,
    height: 40,
    borderRadius: 13,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    flex: 1,
  },
  screen: {
    flex: 1,
  },
  hidden: {
    display: 'none',
  },
  bottomBar: {
    minHeight: 68,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 8,
  },
  tabText: {
    color: COLORS.muted,
    fontSize: 8.5,
  },
  activeTabText: {
    color: COLORS.gold,
    fontWeight: 'bold',
  },
});
