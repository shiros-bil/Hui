import React from 'react';
import { Alert, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { useStore } from '../../src/state/store';
import { Btn, Card, Empty, FadeIn, IconBtn, Row, Screen, T, Toggle, useTheme } from '../../src/ui/kit';
import { pickFile } from '../../src/ui/files';
import { importLorebook, newLorebook } from '../../src/core/lorebook';

export async function importLorebookFile() {
  const f = await pickFile(['application/json', '*/*']);
  if (!f) return;
  try {
    const b = importLorebook(JSON.parse(f.text()), f.name.replace(/\.json$/i, ''));
    useStore.getState().upsert('lorebooks', b);
    router.push(`/lorebook/${b.id}`);
  } catch (e: any) { Alert.alert('Ошибка импорта', e.message); }
}

export default function Lorebooks() {
  const { c } = useTheme();
  const books = useStore((s) => s.lorebooks);
  const upsert = useStore((s) => s.upsert);
  const create = () => { const b = newLorebook(); upsert('lorebooks', b); router.push(`/lorebook/${b.id}`); };
  return (
    <Screen>
      <Stack.Screen options={{ headerRight: () => <Row><IconBtn icon="download-outline" onPress={importLorebookFile} /><IconBtn icon="add" onPress={create} /></Row> }} />
      <T color={c.sub} size={13}>Глобальные лорбуки активны во всех чатах. Локальные подключаются в настройках конкретного чата. Встроенные лорбуки персонажей подключаются автоматически.</T>
      <View style={{ height: 12 }} />
      {books.length === 0 && <Empty icon="book-outline" title="Нет лорбуков" text="Создайте лорбук или импортируйте JSON SillyTavern / character_book." action={<Row><Btn title="Создать" icon="add" onPress={create} /><Btn kind="ghost" title="Импорт" icon="download-outline" onPress={importLorebookFile} /></Row>} />}
      {books.map((b, i) => (
        <FadeIn key={b.id} index={i}><Card onPress={() => router.push(`/lorebook/${b.id}`)}>
          <Row>
            <View style={{ flex: 1 }}>
              <T bold>{b.name}</T>
              <T color={c.sub} size={13}>{b.entries.length} записей · {b.global ? 'глобальный' : 'локальный'} · глубина {b.scanDepth}</T>
            </View>
            <Toggle label="" value={b.enabled} onChange={(v) => upsert('lorebooks', { ...b, enabled: v })} />
          </Row>
        </Card></FadeIn>
      ))}
    </Screen>
  );
}
