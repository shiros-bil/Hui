import React, { useMemo, useState } from 'react';
import { Alert, FlatList, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { useStore } from '../../src/state/store';
import { Avatar, Btn, Card, Chip, Empty, FadeIn, Field, IconBtn, Row, T, useTheme } from '../../src/ui/kit';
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
  const tags = useMemo(() => Array.from(new Set(chars.flatMap((x) => x.tags))).slice(0, 30), [chars]);
  const folders = useMemo(() => Array.from(new Set(chars.map((x) => x.folder).filter(Boolean))) as string[], [chars]);
  const list = chars.filter((x) => (!favOnly || x.favorite) && (!tag || x.tags.includes(tag)) && (!folder || x.folder === folder) && (!q || (x.name + ' ' + x.shortDescription + ' ' + x.tags.join(' ')).toLowerCase().includes(q.toLowerCase())));
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Stack.Screen options={{ headerRight: () => <Row><IconBtn icon="download-outline" onPress={importCharacterFile} /><IconBtn icon="add" onPress={() => router.push('/character/new')} /></Row> }} />
      <FlatList
        data={list}
        keyExtractor={(x) => x.id}
        contentContainerStyle={{ padding: 16 }}
        ListHeaderComponent={<>
          <Field placeholder="Поиск по имени, описанию, тегам" value={q} onChangeText={setQ} />
          <Row style={{ flexWrap: 'wrap', gap: 0 }}>
            <Chip label="★ Избранное" active={favOnly} onPress={() => setFavOnly(!favOnly)} />
            {folders.map((f) => <Chip key={f} label={`📁 ${f}`} active={folder === f} onPress={() => setFolder(folder === f ? null : f)} />)}
            {tags.map((t) => <Chip key={t} label={t} active={tag === t} onPress={() => setTag(tag === t ? null : t)} />)}
          </Row>
        </>}
        ListEmptyComponent={<Empty icon="people-outline" title="Нет персонажей" text="Создайте нового, импортируйте PNG/JSON карточку (V1/V2/V3) или найдите в каталоге Chub." action={<Row><Btn title="Создать" icon="add" onPress={() => router.push('/character/new')} /><Btn kind="ghost" title="Импорт" icon="download-outline" onPress={importCharacterFile} /></Row>} />}
        renderItem={({ item, index }) => (
          <FadeIn index={index}><Card onPress={() => router.push(`/character/${item.id}`)}>
            <Row>
              <Avatar uri={item.avatar} name={item.name} size={52} />
              <View style={{ flex: 1 }}>
                <T bold numberOfLines={1}>{item.favorite ? '★ ' : ''}{item.name}</T>
                <T color={c.sub} size={13} numberOfLines={2}>{item.shortDescription || item.description}</T>
                {item.tags.length > 0 && <T color={c.dim} size={11} numberOfLines={1}>{item.tags.join(' · ')}</T>}
              </View>
            </Row>
          </Card></FadeIn>
        )}
      />
    </View>
  );
}
