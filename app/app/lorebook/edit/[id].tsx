import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useStore } from '../../../src/state/store';
import { exportLorebookST, newEntry } from '../../../src/core/lorebook';
import type { LoreEntry, Lorebook, LoreLogic, LorePosition } from '../../../src/core/types';
import { Avatar, Btn, Card, Field, H, IconBtn, NumField, Row, Screen, Segmented, T, Toggle, animateLayout, useTheme } from '../../../src/ui/kit';
import { confirm, pickImageDataUri, shareFile } from '../../../src/ui/files';

const POS: { value: LorePosition; label: string }[] = [
  { value: 'before_char', label: 'До персонажа' }, { value: 'after_char', label: 'После персонажа' },
  { value: 'before_an', label: 'До A/N' }, { value: 'after_an', label: 'После A/N' }, { value: 'at_depth', label: 'На глубине' },
];
const LOGIC: { value: LoreLogic; label: string }[] = [
  { value: 'AND_ANY', label: 'И любой' }, { value: 'AND_ALL', label: 'И все' }, { value: 'NOT_ANY', label: 'НЕ любой' }, { value: 'NOT_ALL', label: 'НЕ все' },
];
const splitKeys = (v: string) => v.split(',').map((x) => x.trim()).filter(Boolean);

export default function LorebookEdit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const isChar = id!.startsWith('char:');
  const charId = isChar ? id!.slice(5) : '';
  const st = useStore();
  const owner = isChar ? st.characters.find((x) => x.id === charId) : undefined;
  const book = isChar ? owner?.lorebook : st.lorebooks.find((x) => x.id === id);
  const [open, setOpen] = useState<string | null>(null);
  const [q, setQ] = useState('');
  if (!book) return <Screen><T>Лорбук не найден</T></Screen>;

  const save = (b: Lorebook) => { if (isChar && owner) st.upsert('characters', { ...owner, lorebook: b }); else st.upsert('lorebooks', b); };
  const set = (p: Partial<Lorebook>) => save({ ...book, ...p });
  const setE = (eid: string, p: Partial<LoreEntry>) => set({ entries: book.entries.map((e) => (e.id === eid ? { ...e, ...p } : e)) });
  const entries = book.entries.filter((e) => !q || (e.title + e.keys.join(' ') + e.content).toLowerCase().includes(q.toLowerCase()));

  return (
    <Screen>
      <Stack.Screen options={{ title: book.name, headerRight: () => <IconBtn icon="share-outline" onPress={() => shareFile(`${book.name}.json`, JSON.stringify(exportLorebookST(book), null, 2), 'application/json')} /> }} />
      <Pressable accessibilityLabel="Выбрать обложку лорбука" onPress={async () => { const uri = await pickImageDataUri(); if (uri) set({ cover: uri }); }} style={{ alignSelf: 'flex-start', marginBottom: 12 }}>
        <Avatar uri={book.cover} name={book.name} size={96} />
        <T size={12} color={c.sub}>Обложка</T>
      </Pressable>
      <Field label="URL обложки" value={book.cover?.startsWith('data:') ? '' : book.cover ?? ''} onChangeText={(v) => set({ cover: v || undefined })} autoCapitalize="none" />
      <Field label="Название"  value={book.name} onChangeText={(v) => set({ name: v })} />
      <Field label="Описание" multiline value={book.description} onChangeText={(v) => set({ description: v })} />
      <Toggle label="Включён" value={book.enabled} onChange={(v) => set({ enabled: v })} />
      {!isChar && <Toggle label="Глобальный (World Info во всех чатах)" value={book.global} onChange={(v) => set({ global: v })} />}
      <Toggle label="Рекурсивное сканирование" hint="Сработавшие записи могут активировать другие" value={book.recursive} onChange={(v) => set({ recursive: v })} />
      <NumField label="Глубина сканирования (сообщений)" value={book.scanDepth} min={1} max={100} onChange={(v) => set({ scanDepth: v })} />
      <NumField label="Бюджет токенов" value={book.tokenBudget} step={128} min={0} max={100000} onChange={(v) => set({ tokenBudget: v })} />

      <H right={<IconBtn icon="add" onPress={() => { const e = newEntry({ title: 'Новая запись' }); set({ entries: [...book.entries, e] }); setOpen(e.id); }} />}>Записи ({book.entries.length})</H>
      <Field placeholder="Поиск по записям" value={q} onChangeText={setQ} />
      {entries.map((e) => (
        <Card key={e.id} onPress={() => { animateLayout(); setOpen(open === e.id ? null : e.id); }} style={!e.enabled ? { opacity: 0.5 } : undefined}>
          <Row>
            <View style={{ flex: 1 }}>
              <T bold numberOfLines={1}>{e.constant ? '● ' : ''}{e.title || e.keys[0] || 'Без названия'}</T>
              <T size={12} color={c.sub} numberOfLines={1}>{e.keys.join(', ') || (e.constant ? 'постоянная' : 'нет ключей')}</T>
            </View>
            <T size={11} color={c.dim}>prio {e.priority}</T>
          </Row>
          {open === e.id && <View style={{ marginTop: 12 }} onStartShouldSetResponder={() => true}>
            <Field label="Название записи" value={e.title} onChangeText={(v) => setE(e.id, { title: v })} />
            <Field label="Текст" multiline value={e.content} onChangeText={(v) => setE(e.id, { content: v })} />
            <Field label="Ключевые слова (через запятую; /regex/flags для regex)" value={e.keys.join(', ')} onChangeText={(v) => setE(e.id, { keys: splitKeys(v) })} autoCapitalize="none" />
            <Toggle label="Вторичные ключи (selective)" value={e.selective} onChange={(v) => setE(e.id, { selective: v })} />
            {e.selective && <>
              <Field label="Вторичные ключи" value={e.secondaryKeys.join(', ')} onChangeText={(v) => setE(e.id, { secondaryKeys: splitKeys(v) })} autoCapitalize="none" />
              <Segmented value={e.selectiveLogic} onChange={(v) => setE(e.id, { selectiveLogic: v })} options={LOGIC} />
            </>}
            <Toggle label="Включена" value={e.enabled} onChange={(v) => setE(e.id, { enabled: v })} />
            <Toggle label="Постоянная (всегда активна)" value={e.constant} onChange={(v) => setE(e.id, { constant: v })} />
            <Toggle label="Учитывать регистр" value={e.caseSensitive} onChange={(v) => setE(e.id, { caseSensitive: v })} />
            <Toggle label="Только целые слова" value={e.matchWholeWords} onChange={(v) => setE(e.id, { matchWholeWords: v })} />
            <NumField label="Приоритет (порядок вставки)" value={e.priority} min={0} max={10000} onChange={(v) => setE(e.id, { priority: v })} />
            <NumField label="Вероятность активации, %" value={e.probability} min={0} max={100} step={5} onChange={(v) => setE(e.id, { probability: v })} />
            <NumField label="Своя глубина сканирования (0 = как у лорбука)" value={e.scanDepth ?? 0} min={0} max={100} onChange={(v) => setE(e.id, { scanDepth: v || undefined })} />
            <T size={13} color={c.sub}>Позиция вставки</T>
            <Segmented value={e.position} onChange={(v) => setE(e.id, { position: v })} options={POS} />
            {e.position === 'at_depth' && <NumField label="Глубина вставки" value={e.depth} min={0} max={100} onChange={(v) => setE(e.id, { depth: v })} />}
            <Btn small kind="danger" title="Удалить запись" onPress={() => confirm('Удалить запись?', e.title, () => set({ entries: book.entries.filter((x) => x.id !== e.id) }))} />
          </View>}
        </Card>
      ))}
      <Btn kind="danger" icon="trash-outline" title="Удалить лорбук" style={{ marginTop: 24 }} onPress={() => confirm('Удалить лорбук?', book.name, () => { if (isChar && owner) st.upsert('characters', { ...owner, lorebook: undefined }); else st.del('lorebooks', book.id); router.dismissTo('/lorebooks'); })} />
    </Screen>
  );
}
