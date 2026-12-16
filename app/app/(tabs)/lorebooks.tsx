import React from 'react';
import { Switch, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { useStore } from '../../src/state/store';
import { Btn, Card, Empty, FadeIn, IconBtn, Row, Screen, T, useTheme } from '../../src/ui/kit';
import { pickFile, shareFile } from '../../src/ui/files';
import { exportLorebookST, importLorebook, newLorebook } from '../../src/core/lorebook';
import { LorebookAvatar } from '../../src/ui/LorebookAvatar';
import { alert } from '../../src/ui/Dialog';

export async function importLorebookFile() {
  const f = await pickFile(['application/json', '*/*']);
  if (!f) return;
  try {
    const b = importLorebook(JSON.parse(f.text()), f.name.replace(/\.json$/i, ''));
    useStore.getState().upsert('lorebooks', b);
    router.push(`/lorebook/${b.id}`);
  } catch (e: any) { alert('Ошибка импорта', e.message); }
}

export default function Lorebooks() {
  const { c } = useTheme();
  const books = useStore((s) => s.lorebooks);
  const upsert = useStore((s) => s.upsert);
  const create = () => { const b = newLorebook(); upsert('lorebooks', b); router.push(`/lorebook/edit/${b.id}`); };
  return (
    <Screen>
      <Stack.Screen options={{ headerRight: () => <Row><IconBtn icon="download-outline" onPress={importLorebookFile} /><IconBtn icon="add" onPress={create} /></Row> }} />
      {books.length === 0 && <Empty icon="book-outline" title="Нет лорбуков" text="Создайте лорбук или импортируйте JSON SillyTavern / character_book." action={<Row><Btn title="Создать" icon="add" onPress={create} /><Btn kind="ghost" title="Импорт" icon="download-outline" onPress={importLorebookFile} /></Row>} />}
      {books.map((b, i) => (
        <FadeIn key={b.id} index={i}><Card onPress={() => router.push(`/lorebook/${b.id}`)}>
          <Row>
            <LorebookAvatar book={b} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <T bold numberOfLines={2}>{b.name?.trim() || 'Лорбук без названия'}</T>
              <T color={c.sub} size={13}>{b.entries.length} записей · {b.global ? 'глобальный' : 'локальный'}</T>
            </View>
            <IconBtn icon="share-outline" size={20} onPress={() => shareFile(`${b.name || 'lorebook'}.json`, JSON.stringify(exportLorebookST(b), null, 2), 'application/json').catch((e) => alert('Ошибка экспорта', String(e.message ?? e)))} />
            <Switch accessibilityLabel="Лорбук включён" value={b.enabled} onValueChange={(v) => upsert('lorebooks', { ...b, enabled: v })} trackColor={{ true: c.accent, false: c.border }} thumbColor={b.enabled ? c.onAccent : c.sub} />
          </Row>
        </Card></FadeIn>
      ))}
    </Screen>
  );
}
