import React, { useState } from 'react';
import { FlatList, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { useStore } from '../../src/state/store';
import { Avatar, Card, Empty, FadeIn, Field, IconBtn, Row, T, animateLayout, useTheme } from '../../src/ui/kit';
import { confirm } from '../../src/ui/files';

export default function Chats() {
  const { c } = useTheme();
  const chats = useStore((s) => s.chats);
  const chars = useStore((s) => s.characters);
  const del = useStore((s) => s.del);
  const [q, setQ] = useState('');
  const ql = q.toLowerCase();
  const list = [...chats].sort((a, b) => b.updatedAt - a.updatedAt).map((ch) => {
    if (!ql) return { ch, hit: '' };
    if (ch.title.toLowerCase().includes(ql)) return { ch, hit: '' };
    const m = ch.messages.find((m) => (m.swipes[m.swipeIndex]?.text ?? '').toLowerCase().includes(ql));
    return m ? { ch, hit: `${m.name}: ${m.swipes[m.swipeIndex].text}` } : null;
  }).filter(Boolean) as { ch: (typeof chats)[number]; hit: string }[];
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Stack.Screen options={{ headerRight: () => <IconBtn icon="people-circle-outline" onPress={() => router.push('/group/new')} /> }} />
      <FlatList
        data={list}
        keyExtractor={(x) => x.ch.id}
        contentContainerStyle={{ padding: 16 }}
        ListHeaderComponent={<Field placeholder="Поиск по истории чатов" value={q} onChangeText={setQ} />}
        ListEmptyComponent={<Empty icon="chatbubbles-outline" title={q ? 'Ничего не найдено' : 'Нет чатов'} text="Откройте персонажа и нажмите «Новый чат», или создайте групповой чат (иконка справа сверху)." />}
        renderItem={({ item: { ch, hit }, index }) => {
          const ps = ch.characterIds.map((id) => chars.find((x) => x.id === id));
          const last = ch.messages[ch.messages.length - 1];
          return (
            <FadeIn index={index}><Card onPress={() => router.push(`/chat/${ch.id}`)} onLongPress={() => confirm('Удалить чат?', ch.title, () => { animateLayout(); del('chats', ch.id); })}>
              <Row>
                <Avatar uri={ps[0]?.avatar} name={ps[0]?.name ?? ch.title} size={46} />
                <View style={{ flex: 1 }}>
                  <T bold numberOfLines={1}>{ch.characterIds.length > 1 ? '👥 ' : ''}{ch.branchOf ? '⑂ ' : ''}{ch.title}</T>
                  <T color={c.sub} size={13} numberOfLines={2}>{hit || (last ? `${last.name}: ${last.swipes[last.swipeIndex]?.text ?? ''}` : 'Пусто')}</T>
                  <T color={c.dim} size={11}>{ch.messages.length} сообщ. · {new Date(ch.updatedAt).toLocaleString()}</T>
                </View>
              </Row>
            </Card></FadeIn>
          );
        }}
      />
    </View>
  );
}
