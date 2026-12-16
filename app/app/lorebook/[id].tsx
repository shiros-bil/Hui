import React, { useState } from 'react';
import { View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useStore } from '../../src/state/store';
import { Card, Chip, FadeIn, Field, IconBtn, Pill, Row, Screen, T, Toggle, animateLayout, useTheme } from '../../src/ui/kit';

import { LorebookAvatar } from '../../src/ui/LorebookAvatar';
import { exportLorebookST } from '../../src/core/lorebook';
import { shareFile } from '../../src/ui/files';
import { alert } from '../../src/ui/Dialog';

/** Read-only lorebook page; editing behind the pencil. */
export default function LorebookView() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const st = useStore();
  const isChar = id!.startsWith('char:');
  const owner = isChar ? st.characters.find((x) => x.id === id!.slice(5)) : undefined;
  const book = isChar ? owner?.lorebook : st.lorebooks.find((x) => x.id === id);
  const [open, setOpen] = useState<string | null>(null);
  const [q, setQ] = useState('');
  if (!book) return <Screen><Stack.Screen options={{ title: '' }} /></Screen>;
  const list = book.entries.filter((e) => !q || (e.title + e.keys.join(' ') + e.content).toLowerCase().includes(q.toLowerCase()));
  return (
    <Screen>
      <Stack.Screen options={{ title: book.name, headerRight: () => <Row><IconBtn icon="share-outline" onPress={() => shareFile(`${book.name || 'lorebook'}.json`, JSON.stringify(exportLorebookST(book), null, 2), 'application/json').catch(e => alert('Ошибка экспорта', String(e.message ?? e)))} /><IconBtn icon="create-outline" onPress={() => router.push(`/lorebook/edit/${id}`)} /></Row> }} />
      <FadeIn>
        <View style={{ marginBottom: 12 }}><LorebookAvatar book={book} size={80} /></View>
        {book.description ? <T color={c.sub} style={{ marginBottom: 12 }}>{book.description}</T> : null}
        <Row style={{ gap: 6, marginBottom: 12 }}>
          <Pill label={`${book.entries.length} записей`} />
          {book.global ? <Pill label="глобальный" tone="accent" /> : null}
          {!book.enabled ? <Pill label="выключен" tone="danger" /> : null}
        </Row>
        {!isChar && <Toggle label="Включён" value={book.enabled} onChange={(v) => st.upsert('lorebooks', { ...book, enabled: v })} />}
        {book.entries.length > 6 && <Field placeholder="Поиск" value={q} onChangeText={setQ} />}
      </FadeIn>
      {list.map((e, i) => (
        <FadeIn key={e.id} index={i}>
          <Card onPress={() => { animateLayout(); setOpen(open === e.id ? null : e.id); }} style={!e.enabled ? { opacity: 0.45 } : undefined}>
            <T bold numberOfLines={1}>{e.constant ? '● ' : ''}{e.title || e.keys[0] || '—'}</T>
            {e.keys.length > 0 && <Row style={{ flexWrap: 'wrap', gap: 0, marginTop: 6 }}>{e.keys.slice(0, open === e.id ? 50 : 4).map((k) => <Chip key={k} label={k} />)}</Row>}
            <View>{open === e.id ? <T color={c.sub} selectable style={{ marginTop: 6 }}>{e.content}</T> : <T color={c.dim} size={13} numberOfLines={2}>{e.content}</T>}</View>
          </Card>
        </FadeIn>
      ))}
    </Screen>
  );
}
