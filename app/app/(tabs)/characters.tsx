import React, { useMemo, useState } from 'react';
import { Alert, FlatList, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { useStore } from '../../src/state/store';
import { Avatar, Btn, Card, Chip, Empty, FadeIn, Field, IconBtn, Row, T, animateLayout, useTheme, STAR } from '../../src/ui/kit';
import { ActionSheet } from '../../src/ui/ActionSheet';
import { DyingRow, ShatterImage } from '../../src/ui/Shatter';
import { confirmDelete, duplicateCharacter, exportCharacter } from '../../src/state/characterActions';
import { createChat } from '../../src/state/engine';
import type { Character } from '../../src/core/types';
import { pickFile } from '../../src/ui/files';
import { autoTranslateCharacter } from '../../src/state/autoTranslate';
import { cardToCharacter, characterFromPng, isPng } from '../../src/core/cards';

export async function importCharacterFile() {
  const f = await pickFile(['image/png', 'application/json', 'application/octet-stream', '*/*']);
  if (!f) return;
  try {
    const ch = isPng(f.bytes) ? characterFromPng(f.bytes) : cardToCharacter(JSON.parse(f.text()));
    const s = useStore.getState();
    s.upsert('characters', ch);
    autoTranslateCharacter(ch.id);
    if (ch.lorebook && ch.lorebook.entries.length) Alert.alert('Импортировано', `${ch.name}: встроенный лорбук (${ch.lorebook.entries.length} записей) подключён к персонажу.`);
    router.push(`/character/${ch.id}`);
  } catch (e: any) {
    Alert.alert('Ошибка импорта', e.message ?? String(e));
  }
}

export default function Characters() {
  const { c } = useTheme();
  const chars = useStore((s) => s.characters);
  const [q, setQ] = useState('');
  const [tag, setTag] = useState<string | null>(null);
  const [folder, setFolder] = useState<string | null>(null);
  const [favOnly, setFavOnly] = useState(false);
  const [menu, setMenu] = useState<Character | null>(null);
  const tags = useMemo(() => Array.from(new Set(chars.flatMap((x) => x.tags))).slice(0, 30), [chars]);
  const folders = useMemo(() => Array.from(new Set(chars.map((x) => x.folder).filter(Boolean))) as string[], [chars]);
  const list = chars.filter((x) => (!favOnly || x.favorite) && (!tag || x.tags.includes(tag)) && (!folder || x.folder === folder) && (!q || (x.name + ' ' + x.shortDescription + ' ' + x.tags.join(' ')).toLowerCase().includes(q.toLowerCase())));
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Stack.Screen options={{ headerRight: () => <Row><IconBtn icon="download-outline" onPress={importCharacterFile} /><IconBtn icon="add" onPress={() => router.push('/character/edit/new')} /></Row> }} />
      <FlatList
        data={list}
        keyExtractor={(x) => x.id}
        contentContainerStyle={{ padding: 16, paddingBottom: 140 }}
        ListHeaderComponent={<>
          <Field placeholder="Поиск" value={q} onChangeText={setQ} />
          <Row style={{ flexWrap: 'wrap', gap: 0 }}>
            <Chip star label="Избранное" active={favOnly} onPress={() => setFavOnly(!favOnly)} />
            {folders.map((f) => <Chip key={f} label={`📁 ${f}`} active={folder === f} onPress={() => setFolder(folder === f ? null : f)} />)}
            {tags.map((t) => <Chip key={t} label={t} active={tag === t} onPress={() => setTag(tag === t ? null : t)} />)}
          </Row>
        </>}
        ListEmptyComponent={<Empty icon="people-outline" title="Нет персонажей" action={<Row><Btn title="Создать" icon="add" onPress={() => router.push('/character/edit/new')} /><Btn kind="ghost" title="Импорт" icon="download-outline" onPress={importCharacterFile} /></Row>} />}
        renderItem={({ item, index }) => <CharRow item={item} index={index} onMenu={() => setMenu(item)} />}
      />
      <ActionSheet visible={!!menu} title={menu?.name} onClose={() => setMenu(null)} actions={menu ? [
        { icon: 'person-outline', label: 'Открыть', onPress: () => router.push(`/character/${menu.id}`) },
        { icon: 'chatbubble-outline', label: 'Начать чат', onPress: () => { const nc = createChat([menu.id]); router.push(`/chat/${nc.id}`); } },
        { icon: 'create-outline', label: 'Редактировать', onPress: () => router.push(`/character/edit/${menu.id}`) },
        { icon: menu.favorite ? 'star' : 'star-outline', label: menu.favorite ? 'Убрать из избранного' : 'В избранное', color: STAR, onPress: () => useStore.getState().upsert('characters', { ...menu, favorite: !menu.favorite }) },
        { icon: 'copy-outline', label: 'Дублировать', onPress: () => { animateLayout(); duplicateCharacter(menu); } },
        { icon: 'image-outline', label: 'Экспорт PNG', onPress: () => exportCharacter(menu, 'png') },
        { icon: 'document-text-outline', label: 'Экспорт JSON V2', onPress: () => exportCharacter(menu, 'v2') },
        { icon: 'document-text-outline', label: 'Экспорт JSON V3', onPress: () => exportCharacter(menu, 'v3') },
      ] : []} />
    </View>
  );
}

function CharRow({ item, index, onMenu }: { item: Character; index: number; onMenu: () => void }) {
  const { c } = useTheme();
  const [dying, setDying] = useState(false);
  const kill = () => confirmDelete('Удалить персонажа?', item.name, () => setDying(true));
  return (
    <FadeIn index={index}><DyingRow dying={dying} onDone={() => { animateLayout(); useStore.getState().del('characters', item.id); }}>
      <Card onPress={dying ? undefined : () => router.push(`/character/${item.id}`)}>
        <Row>
          {dying ? <ShatterImage uri={item.avatar} size={52} /> : <Avatar uri={item.avatar} name={item.name} size={52} />}
          <View style={{ flex: 1, opacity: dying ? 0.4 : 1 }}>
            <T bold numberOfLines={1}>{item.favorite ? <T color={STAR}>★ </T> : null}{item.name}</T>
            <T color={c.sub} size={13} numberOfLines={2}>{item.shortDescription || item.description}</T>
            {item.tags.length > 0 && <T color={c.dim} size={11} numberOfLines={1}>{item.tags.join(' · ')}</T>}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <IconBtn icon="ellipsis-horizontal" onPress={onMenu} disabled={dying} />
            <IconBtn icon="trash-outline" color={c.danger} size={20} onPress={kill} disabled={dying} />
          </View>
        </Row>
      </Card>
    </DyingRow></FadeIn>
  );
}
