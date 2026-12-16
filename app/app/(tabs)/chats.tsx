import React, { useEffect, useMemo, useState } from 'react';
import { startChat } from '../../src/ui/PersonaPicker';
import { FlatList, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, Stack } from 'expo-router';
import { useStore } from '../../src/state/store';
import { Avatar, Card, Empty, FadeIn, Field, IconBtn, Row, T, animateLayout, useTheme } from '../../src/ui/kit';
import { DyingRow } from '../../src/ui/Shatter';
import { confirmDelete } from '../../src/state/characterActions';
import { stripThinking } from '../../src/core/prompt';
import type { Chat } from '../../src/core/types';

const preview = (ch: Chat) => {
  const last = [...ch.messages].reverse().find((m) => !m.hidden);
  return last ? `${last.name}: ${stripThinking(last.swipes[last.swipeIndex]?.text ?? '').replace(/\s+/g, ' ').trim()}` : 'Пусто';
};

function ChatRow({ ch, hit, avatar, name, nested }: { ch: Chat; hit?: string; avatar?: string; name: string; nested?: boolean }) {
  const { c } = useTheme();
  const [dying, setDying] = useState(false);
  return (
    <DyingRow dying={dying} onDone={() => { animateLayout(); useStore.getState().del('chats', ch.id); }}>
      <Pressable disabled={dying} onPress={() => router.push(`/chat/${ch.id}`)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: nested ? 6 : 12, borderRadius: 14, backgroundColor: pressed ? c.card2 : nested ? 'transparent' : c.card, borderWidth: nested ? 0 : 1, borderColor: c.border, marginBottom: nested ? 2 : 10 })}>
        <Avatar uri={avatar} name={name} size={nested ? 34 : 46} />
        <View style={{ flex: 1 }}>
          <T bold size={nested ? 14 : 15} numberOfLines={1}>{ch.characterIds.length > 1 ? '👥 ' : ''}{ch.branchOf ? '⑂ ' : ''}{ch.title}</T>
          <T color={c.sub} size={12} numberOfLines={2}>{hit || preview(ch)}</T>
          <T color={c.dim} size={10}>{new Date(ch.updatedAt).toLocaleString()} · {ch.messages.length} сообщ.</T>
        </View>
        <IconBtn icon="trash-outline" size={19} color={c.danger} disabled={dying} onPress={() => confirmDelete('Удалить чат?', ch.title, () => setDying(true))} />
      </Pressable>
    </DyingRow>
  );
}

interface Group { key: string; name: string; avatar?: string; charId?: string; chats: Chat[]; updatedAt: number }

function GroupCard({ g, open, toggle, index, dying, onDone }: { g: Group; open: boolean; toggle: () => void; index: number; dying: boolean; onDone: () => void }) {
  const { c } = useTheme();
  const [deletingAll, setDeletingAll] = useState(false);
  return (
    <FadeIn index={index}><DyingRow dying={dying || deletingAll} onDone={() => {
      if (deletingAll) for (const chat of g.chats) useStore.getState().del('chats', chat.id);
      onDone();
    }}><Card style={{ paddingVertical: 10 }}>
      <Pressable disabled={dying || deletingAll} onPress={toggle}>
        <Row>
          <Avatar uri={g.avatar} name={g.name} size={48} />
          <View style={{ flex: 1 }}>
            <T bold numberOfLines={1}>{g.name}</T>
            <T color={c.sub} size={12} numberOfLines={1}>{g.chats.length} {g.chats.length === 1 ? 'чат' : g.chats.length < 5 ? 'чата' : 'чатов'} · {preview(g.chats[0])}</T>
          </View>
          <IconBtn icon="trash-outline" size={19} color={c.danger} disabled={dying || deletingAll} onPress={() => confirmDelete('Удалить все чаты?', g.name, () => setDeletingAll(true))} />
          {g.charId && <IconBtn icon="add" size={20} onPress={() => startChat([g.charId!])} />}
          <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={c.sub} />
        </Row>
      </Pressable>
      {open && <View style={{ marginTop: 8, borderTopWidth: 1, borderTopColor: c.border, paddingTop: 6 }}>
        {g.chats.map((ch) => <ChatRow key={ch.id} ch={ch} avatar={g.avatar} name={g.name} nested />)}
      </View>}
    </Card></DyingRow></FadeIn>
  );
}

export default function Chats() {
  const { c } = useTheme();
  const chats = useStore((s) => s.chats);
  const chars = useStore((s) => s.characters);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const ql = q.toLowerCase();

  const groups = useMemo(() => {
    const m = new Map<string, Group>();
    for (const ch of [...chats].sort((a, b) => b.updatedAt - a.updatedAt)) {
      const group = ch.characterIds.length > 1;
      const p = group ? undefined : chars.find((x) => x.id === ch.characterIds[0]);
      const key = group ? '__groups' : p?.id ?? '__none';
      if (!m.has(key)) m.set(key, { key, name: group ? '👥 Групповые чаты' : p?.name ?? 'Удалённый персонаж', avatar: p?.avatar, charId: p?.id, chats: [], updatedAt: ch.updatedAt });
      m.get(key)!.chats.push(ch);
    }
    return [...m.values()];
  }, [chats, chars]);

  // Keep removed groups mounted until their complete card has crumbled.
  const [displayGroups, setDisplayGroups] = useState<Group[]>(groups);
  useEffect(() => {
    setDisplayGroups(previous => [...groups, ...previous.filter(g => !groups.some(live => live.key === g.key))]);
  }, [groups]);
  const finishGroup = (key: string) => { animateLayout(); setDisplayGroups(previous => previous.filter(g => g.key !== key)); };

  const hits = useMemo(() => !ql ? [] : [...chats].sort((a, b) => b.updatedAt - a.updatedAt).map((ch) => {
    if (ch.title.toLowerCase().includes(ql)) return { ch, hit: '' };
    const msg = ch.messages.find((m) => (m.swipes[m.swipeIndex]?.text ?? '').toLowerCase().includes(ql));
    return msg ? { ch, hit: `${msg.name}: ${msg.swipes[msg.swipeIndex].text}` } : null;
  }).filter(Boolean) as { ch: Chat; hit: string }[], [chats, ql]);

  const toggle = (k: string) => { animateLayout(); setOpen((o) => ({ ...o, [k]: !o[k] })); };
  const header = <Field placeholder="Поиск по истории чатов" value={q} onChangeText={setQ} />;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Stack.Screen options={{ headerRight: () => <IconBtn icon="people-circle-outline" onPress={() => router.push('/group/new')} /> }} />
      {ql ? (
        <FlatList
          data={hits}
          keyExtractor={(x) => x.ch.id}
          contentContainerStyle={{ padding: 16, paddingBottom: 140 }}
          ListHeaderComponent={header}
          ListEmptyComponent={<Empty icon="search-outline" title="Ничего не найдено" />}
          renderItem={({ item: { ch, hit } }) => {
            const p = chars.find((x) => x.id === ch.characterIds[0]);
            return <ChatRow ch={ch} hit={hit} avatar={p?.avatar} name={p?.name ?? ch.title} />;
          }}
        />
      ) : (
        <FlatList
          removeClippedSubviews={false}
          data={displayGroups}
          keyExtractor={(g) => g.key}
          contentContainerStyle={{ padding: 16, paddingBottom: 140 }}
          ListHeaderComponent={header}
          ListEmptyComponent={<Empty icon="chatbubbles-outline" title="Нет чатов" />}
          renderItem={({ item, index }) => <GroupCard g={item} index={index} open={!!open[item.key]} toggle={() => toggle(item.key)} dying={!groups.some(g => g.key === item.key)} onDone={() => finishGroup(item.key)} />}
        />
      )}
    </View>
  );
}
