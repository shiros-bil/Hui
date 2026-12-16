import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, FlatList, Modal, Pressable, ScrollView, Switch, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useStore } from '../../src/state/store';
import { appFetch } from '../../src/state/engine';
import { autoTranslateCharacter } from '../../src/state/autoTranslate';
import { deviceLang, translateCached } from '../../src/core/translate';
import { chubImportCharacter, chubImportLorebook, chubProfile, chubSearchPage, chubAuthorProjects, type ChubProfile, fetchAsDataUri, type ChubNode, type ChubSort } from '../../src/core/chub';
import { animateLayout, Avatar, Btn, Card, Chip, Empty, Row, STAR, T, useTheme } from '../../src/ui/kit';
import { SmartImage } from '../../src/ui/SmartImage';
import { Pagination } from '../../src/ui/Pagination';
import { HtmlBlock } from '../../src/ui/HtmlBlock';
import { importCharacterFile } from './characters';
import { importLorebookFile } from './lorebooks';
import { alert } from '../../src/ui/Dialog';

const SORTS: { value: ChubSort; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { value: 'download_count', label: 'Популярные', icon: 'trending-up' }, { value: 'star_count', label: 'Звёзды', icon: 'star' },
  { value: 'last_activity_at', label: 'Активные', icon: 'pulse' }, { value: 'created_at', label: 'Новые', icon: 'sparkles' },
];

const NSFW_RED = '#E5484D';
const PAGE_SIZE = 24; // cards per page

function Pill({ label, icon, active, onPress, tone }: { label: string; icon: keyof typeof Ionicons.glyphMap; active: boolean; onPress: () => void; tone?: string }) {
  const { c } = useTheme();
  const fg = active ? (tone ? '#fff' : c.onAccent) : c.sub;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, borderRadius: 18, marginRight: 8, backgroundColor: active ? (tone ?? c.accent) : c.card, borderWidth: 1, borderColor: active ? (tone ?? c.accent) : c.border, opacity: pressed ? 0.7 : 1, transform: [{ scale: pressed ? 0.96 : 1 }] })}>
      <Ionicons name={icon} size={15} color={fg} />
      <T size={13} bold color={fg}>{label}</T>
    </Pressable>
  );
}

export default function Chub({ authorUsername }: { authorUsername?: string } = {}) {
  const { c, s } = useTheme();
  const [profile, setProfile] = useState<ChubProfile | null>(null);
  const [profileError, setProfileError] = useState('');
  const [profileLoading, setProfileLoading] = useState(false);
  useEffect(() => {
    let alive = true;
    setProfile(null); setProfileError('');
    if (!authorUsername) return;
    setProfileLoading(true);
    chubProfile(authorUsername, appFetch)
      .then((value) => { if (alive) setProfile(value); })
      .catch((error) => { if (alive) setProfileError(String(error?.message ?? error)); })
      .finally(() => { if (alive) setProfileLoading(false); });
    return () => { alive = false; };
  }, [authorUsername]);
  const visitAuthor = (item: ChubNode) => {
    if (!item.author || item.anonymous) return;
    setOpen(null);
    router.push({ pathname: '/catalog-author/[username]', params: { username: item.author } });
  };
  const authorLink = (item: ChubNode) => <Pressable disabled={!item.author || item.anonymous} accessibilityRole="link" onPress={(event) => { event.stopPropagation(); visitAuthor(item); }} style={{ paddingVertical: 5 }}>
    <T size={13} color={item.author && !item.anonymous ? '#4D9FFF' : c.dim}>{item.author && !item.anonymous ? '@' + item.author : 'Аноним'}</T>
  </Pressable>;
  const [kind, setKind] = useState<'characters' | 'lorebooks'>('characters');
  const [search, setSearch] = useState('');
  const [tags, setTags] = useState('');
  const [sort, setSort] = useState<ChubSort>('download_count');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<ChubNode[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasNext, setHasNext] = useState(false);
  const [err, setErr] = useState('');
  const listRef = useRef<FlatList<ChubNode>>(null);
  const [open, setOpen] = useState<ChubNode | null>(null);
  const [reveal, setReveal] = useState(false);
  useEffect(() => setReveal(false), [open]);
  const blurred = (n: ChubNode) => n.nsfw && s.chubNsfw && s.blurNsfw;
  const [importing, setImporting] = useState(false);
  const [showTags, setShowTags] = useState(false);
  const [tr, setTr] = useState<Record<string, string>>({});
  const t = (x: string) => (s.autoTranslate ? tr[x] ?? x : x);
  // Silently translate catalog names/taglines (and the opened card's description) to Russian.
  useEffect(() => {
    if (!s.autoTranslate) return;
    const lang = deviceLang();
    let alive = true;
    const texts = new Set<string>();
    for (const n of items) { if (n.name) texts.add(n.name); if (n.tagline) texts.add(n.tagline); }
    if (open?.description) texts.add(open.description);
    for (const x of texts) if (!(x in tr)) translateCached(x, appFetch, lang).then((v) => { if (alive && v !== x) setTr((p) => ({ ...p, [x]: v })); });
    return () => { alive = false; };
  }, [items, open, s.autoTranslate]); // eslint-disable-line

  const reqId = useRef(0);
  const authorProjects = useRef(new Map<string, ChubNode[]>());
  const load = useCallback(async (p: number) => {
    const target = Math.max(1, p);
    const my = ++reqId.current;
    if (target === 1) { setItems([]); setHasNext(false); } // new query: show a spinner instead of the previous page
    setLoading(true); setErr('');
    try {
      let visible: ChubNode[];
      let more: boolean;
      if (authorUsername) {
        const authorKey = authorUsername + '|' + kind;
        let projects = authorProjects.current.get(authorKey);
        if (!projects) {
          projects = await chubAuthorProjects(authorUsername, kind, appFetch);
          authorProjects.current.set(authorKey, projects);
        }
        const query = search.trim().toLowerCase();
        const selectedTags = tags.split(',').map((value) => value.trim().toLowerCase()).filter(Boolean);
        const filtered = projects.filter((item) =>
          (!query || (item.name + ' ' + item.tagline).toLowerCase().includes(query)) &&
          selectedTags.every((tag) => item.topics.some((topic) => topic.toLowerCase() === tag)));
        if (sort === 'star_count') filtered.sort((a, b) => b.starCount - a.starCount);
        if (sort === 'download_count') filtered.sort((a, b) => b.downloads - a.downloads);
        visible = filtered.slice((target - 1) * PAGE_SIZE, target * PAGE_SIZE);
        more = target * PAGE_SIZE < filtered.length;
      } else {
        const res = await chubSearchPage({ search, tags, excludeTags: '', sort, page: target, perPage: PAGE_SIZE, nsfw: s.chubNsfw, kind }, appFetch);
        visible = res.nodes;
        more = res.hasNext;
      }
      if (my !== reqId.current) return; // a newer query started: drop this stale answer
      setItems(visible);
      setHasNext(more);
      setPage(target);
      listRef.current?.scrollToOffset({ offset: 0, animated: true });
    } catch (e: any) { if (my === reqId.current) setErr(e.message ?? String(e)); }
    if (my === reqId.current) setLoading(false);
  }, [search, tags, sort, kind, s.chubNsfw, authorUsername]); // eslint-disable-line
  useEffect(() => { load(1); }, [sort, kind, s.chubNsfw, authorUsername]); // eslint-disable-line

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
        if (b.cover && !b.cover.startsWith('data:')) b.cover = (await fetchAsDataUri(b.cover, appFetch)) ?? b.cover;
        st.upsert('lorebooks', b);
        setOpen(null);
        router.push(`/lorebook/${b.id}`);
      }
    } catch (e: any) { alert('Импорт не удался', `${e.message}\n\nМожно скачать файл на сайте chub.ai и импортировать его вручную.`); }
    setImporting(false);
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <FlatList
        ref={listRef}
        data={items}
        keyExtractor={(x) => String(x.id ?? x.fullPath)}
        numColumns={2}
        columnWrapperStyle={{ gap: 10 }}
        contentContainerStyle={{ padding: 16, paddingBottom: 140 }}
        ListHeaderComponent={<>
          {authorUsername && <Card>
            <Row>
              <Avatar uri={profile?.avatar} name={profile?.name || authorUsername} size={80} />
              <View style={{ flex: 1 }}>
                <T bold size={21}>{profile?.name || authorUsername}</T>
                <T color={c.sub}>@{profile?.username || authorUsername}</T>
              </View>
            </Row>
            {profileLoading && <ActivityIndicator color={c.text} />}
            {profile?.description ? <HtmlBlock style={{ marginTop: 10 }}>{profile.description}</HtmlBlock> : null}
            <Row style={{ marginVertical: 10, flexWrap: 'wrap' }}>
              {profile?.followers !== undefined && <T size={13} color={c.sub}>Подписчиков: {profile.followers}</T>}
              {profile?.following !== undefined && <T size={13} color={c.sub}>Подписок: {profile.following}</T>}
            </Row>
            {!!profileError && <T size={12} color={c.dim}>{profileError}</T>}
            <Btn kind="ghost" icon="open-outline" title="Профиль на Chub" onPress={() => { Linking.openURL('https://chub.ai/users/' + encodeURIComponent(profile?.username || authorUsername)).catch(() => alert('Не удалось открыть браузер')); }} />
          </Card>}

          <View style={{ flexDirection: 'row', backgroundColor: c.card, borderRadius: 16, padding: 4, borderWidth: 1, borderColor: c.border, marginBottom: 12 }}>
            {([['characters', 'Персонажи', 'people'], ['lorebooks', 'Лорбуки', 'book']] as const).map(([v, l, ic]) => (
              <Pressable key={v} onPress={() => { animateLayout(); setKind(v); }} style={{ flex: 1, flexDirection: 'row', gap: 6, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: kind === v ? c.accent : 'transparent' }}>
                <Ionicons name={ic} size={16} color={kind === v ? c.onAccent : c.sub} />
                <T bold size={14} color={kind === v ? c.onAccent : c.sub}>{l}</T>
              </Pressable>
            ))}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.card, borderRadius: 16, borderWidth: 1, borderColor: c.border, paddingLeft: 14, height: 48, marginBottom: 10 }}>
            <Ionicons name="search" size={18} color={c.dim} />
            <TextInput placeholder="Поиск в каталоге" placeholderTextColor={c.dim} value={search} onChangeText={setSearch} onSubmitEditing={() => load(1)} returnKeyType="search" style={{ flex: 1, color: c.text, fontSize: 15, paddingHorizontal: 10 }} />
            <Pressable onPress={() => { animateLayout(); setShowTags((v) => !v); }} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name={showTags || tags ? 'pricetags' : 'pricetags-outline'} size={18} color={tags ? c.text : c.sub} />
            </Pressable>
          </View>
          {showTags ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.card, borderRadius: 16, borderWidth: 1, borderColor: c.border, paddingLeft: 14, height: 44, marginBottom: 10 }}>
              <Ionicons name="pricetag-outline" size={16} color={c.dim} />
              <TextInput placeholder="fantasy, romance…" placeholderTextColor={c.dim} value={tags} onChangeText={setTags} onSubmitEditing={() => load(1)} returnKeyType="search" autoCapitalize="none" style={{ flex: 1, color: c.text, fontSize: 14, paddingHorizontal: 10 }} />
              {tags ? <Pressable onPress={() => setTags('')} style={{ padding: 12 }}><Ionicons name="close-circle" size={18} color={c.dim} /></Pressable> : null}
            </View>
          ) : null}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, marginBottom: 12 }} contentContainerStyle={{ paddingHorizontal: 16 }}>
            {!authorUsername && <Pressable onPress={() => useStore.getState().setSettings({ chubNsfw: !s.chubNsfw })} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: 36, paddingLeft: 14, paddingRight: 6, borderRadius: 18, marginRight: 8, backgroundColor: s.chubNsfw ? '#E5484D22' : c.card, borderWidth: 1, borderColor: s.chubNsfw ? NSFW_RED : c.border }}>
              <T size={13} bold color={s.chubNsfw ? NSFW_RED : c.sub}>NSFW</T>
              <Switch value={s.chubNsfw} onValueChange={(v) => useStore.getState().setSettings({ chubNsfw: v })} trackColor={{ false: c.border, true: NSFW_RED }} thumbColor={s.chubNsfw ? '#fff' : c.sub} ios_backgroundColor={c.border} style={{ transform: [{ scale: 0.85 }] }} />
            </Pressable>}
            <View style={{ width: 1, backgroundColor: c.border, marginRight: 8, marginVertical: 6 }} />
            {SORTS.map((o) => <Pill key={o.value} label={o.label} icon={o.icon} active={sort === o.value} onPress={() => setSort(o.value)} />)}
          </ScrollView>
          {err ? <Card style={{ borderColor: c.danger }}><T color={c.danger}>{err}</T><T size={13} color={c.sub}>Каталог недоступен. Импортируйте файл вручную:</T><Row style={{ marginTop: 8 }}><Btn small title="PNG/JSON персонажа" onPress={importCharacterFile} /><Btn small kind="ghost" title="Лорбук JSON" onPress={importLorebookFile} /></Row></Card> : null}
        </>}
        ListEmptyComponent={loading ? <ActivityIndicator color={c.text} style={{ marginTop: 40 }} /> : !err ? <Empty icon="compass-outline" title="Ничего не найдено" /> : undefined}
        ListFooterComponent={items.length ? (
          <Pagination page={page} hasNext={hasNext} loading={loading} onChange={load} />
        ) : undefined}
        renderItem={({ item }) => (
          <Card onPress={() => setOpen(item)} style={{ flex: 1, padding: 0, overflow: 'hidden' }}>
            <View>
              <SmartImage uri={item.avatar} size={200} blur={blurred(item) ? 40 : undefined} style={{ width: '100%', aspectRatio: 0.8, backgroundColor: c.card2 }} />
              {blurred(item) && <View style={{ position: 'absolute', top: 8, left: 8, backgroundColor: NSFW_RED, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2 }}><T size={11} bold color="#fff">18+</T></View>}
            </View>
            <View style={{ padding: 10 }}>
              <T bold numberOfLines={1}>{t(item.name)}</T>
              {authorLink(item)}
              <T color={c.sub} size={12} numberOfLines={2}>{t(item.tagline)}</T>
              <T color={c.dim} size={11}><T size={11} color={STAR}>★</T> {item.starCount} · ⬇ {item.downloads}</T>
            </View>
          </Card>
        )}
      />
      <Modal visible={!!open} animationType="slide" onRequestClose={() => setOpen(null)} presentationStyle="pageSheet">
        {open && (
          <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={{ padding: 16, paddingBottom: 48 }}>
            <Pressable onPress={() => setReveal(true)}>
              <SmartImage uri={open.avatar} size={420} blur={blurred(open) && !reveal ? 50 : undefined} style={{ width: '100%', aspectRatio: 1, borderRadius: 16, backgroundColor: c.card2 }} />
              {blurred(open) && !reveal && <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}><T bold color="#fff">18+ · нажмите, чтобы показать</T></View>}
            </Pressable>
            <T size={22} bold style={{ marginTop: 12 }}>{t(open.name)}</T>
            {authorLink(open)}
            <Row style={{ flexWrap: 'wrap', gap: 0, marginTop: 8 }}>{open.topics.map((t) => <Chip key={t} label={t} />)}</Row>
            <HtmlBlock style={{ marginTop: 8 }}>{t(open.tagline)}</HtmlBlock>
            <HtmlBlock color={c.sub} size={13} style={{ marginTop: 8 }}>{t(open.description)}</HtmlBlock>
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
