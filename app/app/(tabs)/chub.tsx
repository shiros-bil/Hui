import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, Modal, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useStore } from '../../src/state/store';
import { appFetch } from '../../src/state/engine';
import { autoTranslateCharacter } from '../../src/state/autoTranslate';
import { translateCached } from '../../src/core/translate';
import { chubImportCharacter, chubImportLorebook, chubSearch, fetchAsDataUri, type ChubNode, type ChubSort } from '../../src/core/chub';
import { Btn, Card, Chip, Empty, Field, Row, Segmented, T, useTheme } from '../../src/ui/kit';
import { importCharacterFile } from './characters';
import { importLorebookFile } from './lorebooks';

const SORTS: { value: ChubSort; label: string }[] = [
  { value: 'download_count', label: 'Популярные' }, { value: 'star_count', label: 'Звёзды' }, { value: 'last_activity_at', label: 'Активные' }, { value: 'created_at', label: 'Новые' },
];

export default function Chub() {
  const { c, s } = useTheme();
  const [kind, setKind] = useState<'characters' | 'lorebooks'>('characters');
  const [search, setSearch] = useState('');
  const [tags, setTags] = useState('');
  const [sort, setSort] = useState<ChubSort>('download_count');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<ChubNode[]>([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [open, setOpen] = useState<ChubNode | null>(null);
  const [importing, setImporting] = useState(false);
  const [tr, setTr] = useState<Record<string, string>>({});
  const t = (s: string) => tr[s] ?? s;
  // Silently translate catalog names/taglines (and the opened card's description) to Russian.
  useEffect(() => {
    let alive = true;
    const texts = new Set<string>();
    for (const n of items) { if (n.name) texts.add(n.name); if (n.tagline) texts.add(n.tagline); }
    if (open?.description) texts.add(open.description);
    for (const x of texts) if (!(x in tr)) translateCached(x, appFetch).then((v) => { if (alive && v !== x) setTr((p) => ({ ...p, [x]: v })); });
    return () => { alive = false; };
  }, [items, open]); // eslint-disable-line

  const load = useCallback(async (p: number) => {
    setLoading(true); setErr('');
    try {
      const res = await chubSearch({ search, tags, excludeTags: '', sort, page: p, perPage: 24, nsfw: s.chubNsfw, kind }, appFetch);
      setItems((prev) => (p === 1 ? res : [...prev, ...res]));
      setPage(p);
    } catch (e: any) { setErr(e.message ?? String(e)); }
    setLoading(false);
  }, [search, tags, sort, kind, s.chubNsfw]);
  useEffect(() => { load(1); }, [sort, kind, s.chubNsfw]); // eslint-disable-line

  const doImport = async (n: ChubNode) => {
    setImporting(true);
    try {
      const st = useStore.getState();
      if (kind === 'characters') {
        const ch = await chubImportCharacter(n, appFetch);
        if (ch.avatar && !ch.avatar.startsWith('data:')) ch.avatar = (await fetchAsDataUri(ch.avatar, appFetch)) ?? ch.avatar;
        st.upsert('characters', ch);
        autoTranslateCharacter(ch.id);
        setOpen(null);
        router.push(`/character/${ch.id}`);
      } else {
        const b = await chubImportLorebook(n, appFetch);
        st.upsert('lorebooks', b);
        setOpen(null);
        router.push(`/lorebook/${b.id}`);
      }
    } catch (e: any) { Alert.alert('Импорт не удался', `${e.message}\n\nМожно скачать файл на сайте chub.ai и импортировать его вручную.`); }
    setImporting(false);
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <FlatList
        data={items}
        keyExtractor={(x) => String(x.id ?? x.fullPath)}
        numColumns={2}
        columnWrapperStyle={{ gap: 10 }}
        contentContainerStyle={{ padding: 16, paddingBottom: 140 }}
        onEndReached={() => !loading && items.length >= page * 24 && load(page + 1)}
        onEndReachedThreshold={0.5}
        ListHeaderComponent={<>
          <Segmented value={kind} onChange={setKind} options={[{ value: 'characters', label: 'Персонажи' }, { value: 'lorebooks', label: 'Лорбуки' }]} />
          <Field placeholder="Поиск в Chub" value={search} onChangeText={setSearch} onSubmitEditing={() => load(1)} returnKeyType="search" />
          <Field placeholder="Теги через запятую (fantasy, romance…)" value={tags} onChangeText={setTags} onSubmitEditing={() => load(1)} />
          <Row style={{ flexWrap: 'wrap', gap: 0 }}>{SORTS.map((o) => <Chip key={o.value} label={o.label} active={sort === o.value} onPress={() => setSort(o.value)} />)}<Chip label={s.chubNsfw ? 'NSFW: вкл' : 'NSFW: выкл'} active={s.chubNsfw} onPress={() => useStore.getState().setSettings({ chubNsfw: !s.chubNsfw })} /></Row>
          {err ? <Card style={{ borderColor: c.danger }}><T color={c.danger}>{err}</T><T size={13} color={c.sub}>Каталог недоступен. Импортируйте файл вручную:</T><Row style={{ marginTop: 8 }}><Btn small title="PNG/JSON персонажа" onPress={importCharacterFile} /><Btn small kind="ghost" title="Лорбук JSON" onPress={importLorebookFile} /></Row></Card> : null}
        </>}
        ListEmptyComponent={loading ? <ActivityIndicator color={c.text} style={{ marginTop: 40 }} /> : !err ? <Empty icon="compass-outline" title="Ничего не найдено" /> : undefined}
        ListFooterComponent={loading && items.length ? <ActivityIndicator color={c.text} /> : undefined}
        renderItem={({ item }) => (
          <Card onPress={() => setOpen(item)} style={{ flex: 1, padding: 0, overflow: 'hidden' }}>
            <Image source={{ uri: item.avatar }} style={{ width: '100%', aspectRatio: 0.8, backgroundColor: c.card2 }} />
            <View style={{ padding: 10 }}>
              <T bold numberOfLines={1}>{t(item.name)}</T>
              <T color={c.sub} size={12} numberOfLines={2}>{t(item.tagline)}</T>
              <T color={c.dim} size={11}>★ {item.starCount} · ⬇ {item.downloads}</T>
            </View>
          </Card>
        )}
      />
      <Modal visible={!!open} animationType="slide" onRequestClose={() => setOpen(null)} presentationStyle="pageSheet">
        {open && (
          <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={{ padding: 16, paddingBottom: 48 }}>
            <Image source={{ uri: open.avatar }} style={{ width: '100%', aspectRatio: 1, borderRadius: 16, backgroundColor: c.card2 }} />
            <T size={22} bold style={{ marginTop: 12 }}>{t(open.name)}</T>
            <Row style={{ flexWrap: 'wrap', gap: 0, marginTop: 8 }}>{open.topics.map((t) => <Chip key={t} label={t} />)}</Row>
            <T style={{ marginTop: 8 }}>{t(open.tagline)}</T>
            <T color={c.sub} size={13} style={{ marginTop: 8 }} selectable>{t(open.description)}</T>
            <Row style={{ marginTop: 16 }}>
              <Btn title={kind === 'characters' ? 'Импортировать персонажа' : 'Импортировать лорбук'} icon="download-outline" loading={importing} onPress={() => doImport(open)} style={{ flex: 1 }} />
              <Btn kind="ghost" title="Закрыть" onPress={() => setOpen(null)} />
            </Row>
          </ScrollView>
        )}
      </Modal>
    </View>
  );
}
