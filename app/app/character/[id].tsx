import React, { useMemo, useState } from 'react';
import { startChat } from '../../src/ui/PersonaPicker';
import { View } from 'react-native';
import { SmartImage } from '../../src/ui/SmartImage';
import { HtmlBlock, hasHtml } from '../../src/ui/HtmlBlock';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useStore } from '../../src/state/store';
import { applyMacros } from '../../src/core/util';
import { STAR, Avatar, Btn, Card, Chip, FadeIn, H, IconBtn, Row, Screen, Section, T, animateLayout, useTheme } from '../../src/ui/kit';

/** Read-only character page — what the user sees. Editing lives behind the pencil. */
export default function CharacterView() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const ch = useStore((s) => s.characters.find((x) => x.id === id));
  const allChats = useStore((s) => s.chats);
  const user = useStore((s) => s.settings.userName);
  const chats = useMemo(() => allChats.filter((x) => x.characterIds.includes(id!)).sort((a, b) => b.updatedAt - a.updatedAt), [allChats, id]);
  const [more, setMore] = useState(false);
  if (!ch) return <Screen><Stack.Screen options={{ title: '' }} /></Screen>;
  const M = (t: string) => applyMacros(t, { char: ch.name, user });
  const start = () => startChat([ch.id]);
  const toggleFav = () => useStore.getState().upsert('characters', { ...ch, favorite: !ch.favorite });

  return (
    <Screen>
      <Stack.Screen options={{ title: '', headerTransparent: false, headerRight: () => <Row style={{ gap: 0 }}>
        <IconBtn icon={ch.favorite ? 'star' : 'star-outline'} color={ch.favorite ? STAR : undefined} onPress={toggleFav} />
        <IconBtn icon="create-outline" onPress={() => router.push(`/character/edit/${ch.id}`)} />
      </Row> }} />
      <FadeIn>
        <View style={{ alignItems: 'center', marginBottom: 18 }}>
          {ch.avatar
            ? <SmartImage uri={ch.avatar} size={168} style={{ width: 168, height: 168, borderRadius: 40, backgroundColor: c.card2 }} />
            : <Avatar name={ch.name} size={168} />}
          <T size={26} bold style={{ marginTop: 14, textAlign: 'center' }}>{ch.name}</T>
          {ch.shortDescription ? <T color={c.sub} style={{ textAlign: 'center', marginTop: 4, maxWidth: 320 }}>{M(ch.shortDescription)}</T> : null}
          {ch.tags.length > 0 && <Row style={{ flexWrap: 'wrap', gap: 0, justifyContent: 'center', marginTop: 10 }}>{ch.tags.slice(0, 8).map((t) => <Chip key={t} label={t} />)}</Row>}
        </View>
        <Btn icon="chatbubble-ellipses" title="Начать чат" onPress={start} />
      </FadeIn>

      {chats.length > 0 && <FadeIn index={1}>
        <H>Чаты</H>
        {chats.slice(0, 4).map((x) => {
          const last = [...x.messages].reverse().find((m) => !m.hidden);
          return (
            <Card key={x.id} onPress={() => router.push(`/chat/${x.id}`)} style={{ paddingVertical: 12 }}>
              <T numberOfLines={1} color={c.sub} size={13}>{last ? last.swipes[last.swipeIndex]?.text : '—'}</T>
            </Card>
          );
        })}
      </FadeIn>}

      {ch.firstMessage ? <FadeIn index={2}>
        <H>Приветствие</H>
        <Card onPress={() => { animateLayout(); setMore(!more); }}>
          {hasHtml(ch.firstMessage)
            ? <><HtmlBlock color={c.sub} maxHeight={more ? undefined : 200}>{M(ch.firstMessage)}</HtmlBlock><T size={12} color={c.dim} style={{ marginTop: 6 }}>{more ? 'Свернуть ▲' : 'Развернуть ▼'}</T></>
            : more ? <HtmlBlock color={c.sub}>{M(ch.firstMessage)}</HtmlBlock> : <T color={c.sub} numberOfLines={6}>{M(ch.firstMessage).replace(/!\[[^\]]*\]\([^)]*\)/g, '🖼')}</T>}
        </Card>
      </FadeIn> : null}

      {(ch.description || ch.personality || ch.scenario) ? <FadeIn index={3}>
        <Section title="О персонаже" icon="person-outline" initiallyOpen={false}>
          {ch.description ? <HtmlBlock color={c.sub} style={{ marginBottom: 10 }}>{M(ch.description)}</HtmlBlock> : null}
          {ch.personality ? <HtmlBlock color={c.sub} style={{ marginBottom: 10 }}>{M(ch.personality)}</HtmlBlock> : null}
          {ch.scenario ? <HtmlBlock color={c.sub} style={{ marginBottom: 10 }}>{M(ch.scenario)}</HtmlBlock> : null}
        </Section>
      </FadeIn> : null}

      {ch.lorebook && ch.lorebook.entries.length > 0 && <FadeIn index={4}>
        <Card onPress={() => router.push(`/lorebook/char:${ch.id}`)}>
          <Row><Ionicons name="book-outline" size={20} color={c.text} /><T style={{ flex: 1 }}>{ch.lorebook.name}</T><T color={c.dim}>{ch.lorebook.entries.length}</T><Ionicons name="chevron-forward" size={18} color={c.dim} /></Row>
        </Card>
      </FadeIn>}

      {ch.creatorNotes ? <FadeIn index={5}>
        <Section title="От автора" icon="information-circle-outline" initiallyOpen={false}>
          <HtmlBlock color={c.sub} size={13} style={{ marginBottom: 10 }}>{ch.creatorNotes}</HtmlBlock>
          {ch.creator ? <T color={c.dim} size={12} style={{ marginBottom: 10 }}>{ch.creator}</T> : null}
        </Section>
      </FadeIn> : null}
    </Screen>
  );
}
