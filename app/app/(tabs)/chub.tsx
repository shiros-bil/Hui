import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, FlatList, Modal, Pressable, ScrollView, Switch, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useStore } from '../../src/state/store';
import { appFetch } from '../../src/state/engine';
import { autoTranslateCharacter } from '../../src/state/autoTranslate';
import { translationMode } from '../../src/state/translation';
import { deviceLang, translateMany } from '../../src/core/translate';
import { chubAuthorProjects, chubProfile, fetchAsDataUri, type ChubProfile } from '../../src/core/chub';
import { JANITOR_PROFILE_URL, janitorAuthorProjects, janitorProfile, type JanitorProfile } from '../../src/core/janitor';
import { catalogImportCharacter, catalogImportLorebook, chubToCatalogItem, janitorToCatalogItem, searchCatalogPage, type CatalogItem, type CatalogKind, type CatalogSingleSource, type CatalogSort, type CatalogSource } from '../../src/core/catalog';
import { animateLayout, Avatar, Btn, Card, Chip, Empty, Row, STAR, T, useTheme } from '../../src/ui/kit';
import { SmartImage } from '../../src/ui/SmartImage';
import { Pagination } from '../../src/ui/Pagination';
import { HtmlBlock } from '../../src/ui/HtmlBlock';
import { importCharacterFile } from './characters';
import { importLorebookFile } from './lorebooks';
import { alert } from '../../src/ui/Dialog';

const SORTS: { value: CatalogSort; label: string; icon: keyof typeof Ionicons.glyphMap; chubOnly?: boolean }[] = [
  { value: 'popular', label: 'Популярные', icon: 'trending-up' },
  { value: 'trending', label: 'Активные', icon: 'pulse' },
  { value: 'latest', label: 'Новые', icon: 'sparkles' },
  { value: 'random', label: 'Случайные', icon: 'shuffle' },
  { value: 'stars', label: 'Звёзды', icon: 'star', chubOnly: true },
];

const SOURCE_LABEL: Record<CatalogSingleSource, string> = { chub: 'Chub', janitor: 'Janitor AI' };
const SOURCE_COLOR: Record<CatalogSingleSource, string> = { chub: '#3B82F6', janitor: '#A855F7' };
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

/** Small source chip shown on cards when several catalogs are mixed. */
function SourceBadge({ source }: { source: CatalogSingleSource }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#000000AA', borderRadius: 9, paddingHorizontal: 7, paddingVertical: 3 }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: SOURCE_COLOR[source] }} />
      <T size={10} bold color="#fff">{SOURCE_LABEL[source]}</T>
    </View>
  );
}

function SourceTag({ source }: { source: CatalogSingleSource }) {
  const color = SOURCE_COLOR[source];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: color + '22', borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2 }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color }} />
      <T size={11} bold color={color}>{SOURCE_LABEL[source]}</T>
    </View>
  );
}

function pageAuthorProjects(projects: CatalogItem[], search: string, tags: string, sort: CatalogSort, target: number): { visible: CatalogItem[]; more: boolean } {
  const query = search.trim().toLowerCase();
  const selectedTags = tags.split(',').map((value) => value.trim().toLowerCase()).filter(Boolean);
  const filtered = projects.filter((item) =>
    (!query || (item.name + ' ' + item.tagline).toLowerCase().includes(query)) &&
    selectedTags.every((tag) => item.topics.some((topic) => topic.toLowerCase() === tag)));
  if (sort === 'stars') filtered.sort((a, b) => b.stars - a.stars);
  if (sort === 'popular') filtered.sort((a, b) => b.downloads - a.downloads);
  if (sort === 'random') {
    for (let i = filtered.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [filtered[i], filtered[j]] = [filtered[j], filtered[i]];
    }
  }
  return { visible: filtered.slice((target - 1) * PAGE_SIZE, target * PAGE_SIZE), more: target * PAGE_SIZE < filtered.length };
}

export default function Chub({ authorUsername, janitorAuthorId }: { authorUsername?: string; janitorAuthorId?: string } = {}) {
  const { c, s } = useTheme();
  const [profile, setProfile] = useState<ChubProfile | null>(null);
  const [jProfile, setJProfile] = useState<JanitorProfile | null>(null);
  const [profileError, setProfileError] = useState('');
  const [profileLoading, setProfileLoading] = useState(false);
  useEffect(() => {
    let alive = true;
    setProfile(null); setJProfile(null); setProfileError('');
    if (authorUsername) {
      setProfileLoading(true);
      chubProfile(authorUsername, appFetch)
        .then((value) => { if (alive) setProfile(value); })
        .catch((error) => { if (alive) setProfileError(String(error?.message ?? error)); })
        .finally(() => { if (alive) setProfileLoading(false); });
    } else if (janitorAuthorId) {
      setProfileLoading(true);
      janitorProfile(janitorAuthorId, appFetch)
        .then((value) => { if (alive) setJProfile(value); })
        .catch((error) => { if (alive) setProfileError(String(error?.message ?? error)); })
        .finally(() => { if (alive) setProfileLoading(false); });
    } else {
      setProfileLoading(false);
    }
    return () => { alive = false; };
  }, [authorUsername, janitorAuthorId]);

  // The main catalog is always the combined Chub + Janitor AI feed; author profiles browse one site.
  const source: CatalogSource = janitorAuthorId ? 'janitor' : authorUsername ? 'chub' : 'all';
  const [kindState, setKind] = useState<CatalogKind>('characters');
  const kind: CatalogKind = janitorAuthorId ? 'characters' : kindState;

  const openExternal = (url?: string) => { if (url) Linking.openURL(url).catch(() => alert('Не удалось открыть браузер')); };
  const visitAuthor = (item: CatalogItem) => {
    if (!item.author || item.anonymous) return;
    setOpen(null);
    if (item.source === 'chub') {
      router.push({ pathname: '/catalog-author/[username]', params: { username: item.author } });
    } else if (item.source === 'janitor' && item.authorId) {
      router.push({ pathname: '/catalog-author/[username]', params: { username: item.author, source: 'janitor', id: item.authorId } });
    }
  };
  const authorLink = (item: CatalogItem) => {
    const internal = !!item.author && !item.anonymous && (item.source === 'chub' || (item.source === 'janitor' && !!item.authorId));
    const external = item.source === 'janitor' && !item.anonymous ? item.authorUrl : undefined;
    const enabled = internal || !!external;
    return (
      <Pressable disabled={!enabled} accessibilityRole="link" onPress={(event) => { event.stopPropagation(); if (internal) visitAuthor(item); else if (external) openExternal(external); }} style={{ paddingVertical: 5 }}>
        <T size={13} color={enabled ? '#4D9FFF' : c.dim} numberOfLines={1}>{item.author && !item.anonymous ? '@' + item.author : 'Аноним'}</T>
      </Pressable>
    );
  };

  const [search, setSearch] = useState('');
  const [tags, setTags] = useState('');
  const [sort, setSort] = useState<CatalogSort>('popular');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasNext, setHasNext] = useState(false);
  const [err, setErr] = useState('');
  const [sourceErrors, setSourceErrors] = useState<Partial<Record<CatalogSingleSource, string>>>({});
  const listRef = useRef<FlatList<CatalogItem>>(null);
  const [open, setOpen] = useState<CatalogItem | null>(null);
  const [reveal, setReveal] = useState(false);
  useEffect(() => setReveal(false), [open]);
  const blurred = (n: CatalogItem) => n.nsfw && s.blurNsfw;
  const [importing, setImporting] = useState(false);
  const [showTags, setShowTags] = useState(false);
  const [tr, setTr] = useState<Record<string, string>>({});
  const mode = translationMode(s);
  const trMode = useRef(mode);
  const t = (x: string) => (mode !== 'off' ? tr[x] ?? x : x);
  // Silently translate catalog names/taglines (and the opened card's description) into the phone language.
  useEffect(() => {
    if (mode === 'off') return;
    const lang = deviceLang();
    let alive = true;
    const switched = trMode.current !== mode;
    trMode.current = mode;
    const current = switched ? {} : tr;
    const texts = new Set<string>();
    for (const n of items) { if (n.name) texts.add(n.name); if (n.tagline) texts.add(n.tagline); }
    if (open?.description) texts.add(open.description);
    const missing = [...texts].filter((x) => !(x in current));
    if (!missing.length) { if (switched) setTr({}); return; }
    translateMany(missing, appFetch, lang).then((out) => {
      if (!alive) return;
      const add: Record<string, string> = {};
      missing.forEach((x, i) => { if (out[i] && out[i] !== x) add[x] = out[i]; });
      setTr((p) => ({ ...(switched ? {} : p), ...add }));
    }).catch(() => {});
    return () => { alive = false; };
  }, [items, open, mode]); // eslint-disable-line

  const reqId = useRef(0);
  const authorProjects = useRef(new Map<string, CatalogItem[]>());
  const load = useCallback(async (p: number) => {
    const target = Math.max(1, p);
    const my = ++reqId.current;
    if (target === 1) { setItems([]); setHasNext(false); } // new query: show a spinner instead of the previous page
    setLoading(true); setErr(''); setSourceErrors({});
    try {
      let visible: CatalogItem[];
      let more: boolean;
      if (authorUsername || janitorAuthorId) {
        const authorKey = (authorUsername ? 'chub:' : 'janitor:') + (authorUsername || janitorAuthorId) + '|' + kind;
        let projects = authorProjects.current.get(authorKey);
        if (!projects) {
          if (authorUsername) {
            const nodes = await chubAuthorProjects(authorUsername, kind, appFetch);
            projects = nodes.map((node) => chubToCatalogItem(node, kind));
          } else {
            const nodes = await janitorAuthorProjects(janitorAuthorId!, appFetch);
            projects = nodes.map((node) => janitorToCatalogItem(node));
          }
          authorProjects.current.set(authorKey, projects);
        }
        const result = pageAuthorProjects(projects, search, tags, sort, target);
        visible = result.visible;
        more = result.more;
      } else {
        // Random order deliberately mixes both SFW and NSFW cards from all sites.
        const res = await searchCatalogPage({ source, kind, search, tags, sort, page: target, perPage: PAGE_SIZE, nsfw: sort === 'random' ? true : s.chubNsfw }, appFetch);
        visible = res.items;
        more = res.hasNext;
        if (res.errors) setSourceErrors(res.errors);
      }
      if (my !== reqId.current) return; // a newer query started: drop this stale answer
      setItems(visible);
      setHasNext(more);
      setPage(target);
      listRef.current?.scrollToOffset({ offset: 0, animated: true });
    } catch (e: any) { if (my === reqId.current) setErr(e.message ?? String(e)); }
    if (my === reqId.current) setLoading(false);
  }, [search, tags, sort, kind, s.chubNsfw, authorUsername, janitorAuthorId, source]); // eslint-disable-line
  useEffect(() => { load(1); }, [sort, kind, s.chubNsfw, authorUsername, janitorAuthorId, source]); // eslint-disable-line

  const doImport = async (item: CatalogItem) => {
    if (item.importDisabled) { alert('Импорт недоступен', 'Автор запретил скачивание карточки. Её можно открыть на сайте.'); return; }
    setImporting(true);
    try {
      const st = useStore.getState();
      if (item.kind === 'characters') {
        const ch = await catalogImportCharacter(item, appFetch);
        if (ch.avatar && !ch.avatar.startsWith('data:')) ch.avatar = (await fetchAsDataUri(ch.avatar, appFetch)) ?? ch.avatar;
        st.upsert('characters', ch);
        autoTranslateCharacter(ch.id);
        setOpen(null);
        router.push(`/character/${ch.id}`);
      } else {
        const b = await catalogImportLorebook(item, appFetch);
        if (b.cover && !b.cover.startsWith('data:')) b.cover = (await fetchAsDataUri(b.cover, appFetch)) ?? b.cover;
        st.upsert('lorebooks', b);
        setOpen(null);
        router.push(`/lorebook/${b.id}`);
      }
    } catch (e: any) {
      const hint = item.source === 'chub'
        ? 'Можно скачать файл на сайте chub.ai и импортировать его вручную.'
        : 'Можно открыть карточку на janitorai.com и импортировать файл вручную.';
      alert('Импорт не удался', `${e.message}\n\n${hint}`);
    }
    setImporting(false);
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <FlatList
        ref={listRef}
        data={items}
        keyExtractor={(x) => x.key}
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

          {janitorAuthorId && <Card>
            <Row>
              <Avatar uri={jProfile?.avatar} name={jProfile?.name || jProfile?.username || 'Автор'} size={80} />
              <View style={{ flex: 1 }}>
                <T bold size={21}>{jProfile?.name || jProfile?.username || 'Автор'}</T>
                <T color={c.sub}>@{jProfile?.username || '…'}</T>
              </View>
            </Row>
            {profileLoading && <ActivityIndicator color={c.text} />}
            {jProfile?.description ? <HtmlBlock style={{ marginTop: 10 }}>{jProfile.description}</HtmlBlock> : null}
            <Row style={{ marginVertical: 10, flexWrap: 'wrap' }}>
              {jProfile?.followers !== undefined && <T size={13} color={c.sub}>Подписчиков: {jProfile.followers}</T>}
              {jProfile?.characters !== undefined && <T size={13} color={c.sub}>Персонажей: {jProfile.characters}</T>}
            </Row>
            {!!profileError && <T size={12} color={c.dim}>{profileError}</T>}
            <Btn kind="ghost" icon="open-outline" title="Профиль на Janitor AI" onPress={() => openExternal(`${JANITOR_PROFILE_URL}${encodeURIComponent(jProfile?.id || janitorAuthorId)}`)} />
          </Card>}

          {Object.entries(sourceErrors).map(([src, message]) => (
            <View key={src} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.card, borderRadius: 12, borderWidth: 1, borderColor: c.border, paddingHorizontal: 12, paddingVertical: 9, marginBottom: 10 }}>
              <Ionicons name="warning-outline" size={15} color={c.danger} />
              <T size={12} color={c.sub} style={{ flex: 1 }}>{SOURCE_LABEL[src as CatalogSingleSource]}: {message}</T>
            </View>
          ))}

          {!janitorAuthorId && (
            <View style={{ flexDirection: 'row', backgroundColor: c.card, borderRadius: 16, padding: 4, borderWidth: 1, borderColor: c.border, marginBottom: 12 }}>
              {([['characters', 'Персонажи', 'people'], ['lorebooks', 'Лорбуки', 'book']] as const).map(([v, l, ic]) => (
                <Pressable key={v} onPress={() => { animateLayout(); setKind(v); }} style={{ flex: 1, flexDirection: 'row', gap: 6, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: kind === v ? c.accent : 'transparent' }}>
                  <Ionicons name={ic} size={16} color={kind === v ? c.onAccent : c.sub} />
                  <T bold size={14} color={kind === v ? c.onAccent : c.sub}>{l}</T>
                </Pressable>
              ))}
            </View>
          )}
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
              {tags ? <Pressable onPress={() => { setTags(''); load(1); }} style={{ padding: 12 }}><Ionicons name="close-circle" size={18} color={c.dim} /></Pressable> : null}
            </View>
          ) : null}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, marginBottom: 12 }} contentContainerStyle={{ paddingHorizontal: 16 }}>
            {!authorUsername && !janitorAuthorId && <Pressable onPress={() => useStore.getState().setSettings({ chubNsfw: !s.chubNsfw })} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: 36, paddingLeft: 14, paddingRight: 6, borderRadius: 18, marginRight: 8, backgroundColor: s.chubNsfw ? '#E5484D22' : c.card, borderWidth: 1, borderColor: s.chubNsfw ? NSFW_RED : c.border }}>
              <T size={13} bold color={s.chubNsfw ? NSFW_RED : c.sub}>NSFW</T>
              <Switch value={s.chubNsfw} onValueChange={(v) => { useStore.getState().setSettings({ chubNsfw: v }); }} trackColor={{ false: c.border, true: NSFW_RED }} thumbColor={s.chubNsfw ? '#fff' : c.sub} ios_backgroundColor={c.border} style={{ transform: [{ scale: 0.85 }] }} />
            </Pressable>}
            <View style={{ width: 1, backgroundColor: c.border, marginRight: 8, marginVertical: 6 }} />
            {SORTS.filter((o) => !o.chubOnly || source === 'chub').map((o) => <Pill key={o.value} label={o.label} icon={o.icon} active={sort === o.value} onPress={() => setSort(o.value)} />)}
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
              {source === 'all' && <View style={{ position: 'absolute', top: 8, right: 8 }}><SourceBadge source={item.source} /></View>}
            </View>
            <View style={{ padding: 10 }}>
              <T bold numberOfLines={1}>{t(item.name)}</T>
              {authorLink(item)}
              <T color={c.sub} size={12} numberOfLines={2}>{t(item.tagline)}</T>
              {item.source === 'chub' ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Ionicons name="star" size={12} color={STAR} />
                  <T color={c.dim} size={11}>{item.stars}</T>
                  <T color={c.dim} size={11}>·</T>
                  <Ionicons name="download-outline" size={12} color={c.sub} />
                  <T color={c.dim} size={11}>{item.downloads}</T>
                </View>
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Ionicons name="chatbubble-ellipses-outline" size={12} color={c.sub} />
                  <T color={c.dim} size={11}>{item.downloads}</T>
                  {item.favorites ? (
                    <>
                      <T color={c.dim} size={11}>·</T>
                      <Ionicons name="heart" size={12} color={NSFW_RED} />
                      <T color={c.dim} size={11}>{item.favorites}</T>
                    </>
                  ) : null}
                </View>
              )}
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
            <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
              <SourceTag source={open.source} />
              {authorLink(open)}
            </View>
            {open.topics.length ? <Row style={{ flexWrap: 'wrap', gap: 0, marginTop: 8 }}>{open.topics.map((topic) => <Chip key={topic} label={topic} />)}</Row> : null}
            {open.source === 'chub' ? <HtmlBlock style={{ marginTop: 8 }}>{t(open.tagline)}</HtmlBlock> : null}
            <HtmlBlock color={open.source === 'chub' ? c.sub : c.text} size={open.source === 'chub' ? 13 : 14} style={{ marginTop: 8 }}>{t(open.description)}</HtmlBlock>
            {open.source === 'janitor' && (
              <Btn kind="ghost" small icon="open-outline" title="Открыть на Janitor AI" onPress={() => openExternal(open.externalUrl)} style={{ alignSelf: 'flex-start', marginTop: 10 }} />
            )}
            {open.importDisabled ? (
              <View style={{ padding: 12, borderRadius: 12, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, marginTop: 16 }}>
                <T size={13} color={c.sub}>Автор запретил скачивание карточки. Её можно открыть на сайте Janitor AI.</T>
              </View>
            ) : null}
            <Row style={{ marginTop: 16 }}>
              <Btn title={open.kind === 'characters' ? 'Импортировать персонажа' : 'Импортировать лорбук'} icon="download-outline" loading={importing} disabled={open.importDisabled} onPress={() => doImport(open)} style={{ flex: 1 }} />
              <Btn kind="ghost" title="Закрыть" onPress={() => setOpen(null)} />
            </Row>
          </ScrollView>
        )}
      </Modal>
    </View>
  );
}
