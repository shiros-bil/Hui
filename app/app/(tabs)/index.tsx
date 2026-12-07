import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useStore } from '../../src/state/store';
import { Avatar, Btn, Card, Empty, FadeIn, H, Row, Screen, T, useTheme } from '../../src/ui/kit';

export default function Home() {
  const { c } = useTheme();
  const chats = useStore((s) => s.chats);
  const chars = useStore((s) => s.characters);
  const providers = useStore((s) => s.providers);
  const usage = useStore((s) => s.usage);
  const recent = [...chats].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 5);
  const favs = chars.filter((x) => x.favorite).slice(0, 8);
  return (
    <Screen>
      <T size={28} bold>AI RP Studio</T>
      <T color={c.sub} style={{ marginTop: 4 }}>{chars.length} персонажей · {chats.length} чатов · {usage.filter((u) => u.ok).length} запросов</T>
      {!providers.length && (
        <Card onPress={() => router.push('/providers')} style={{ marginTop: 16, borderColor: c.sub }}>
          <T bold>Подключите модель</T>
          <T color={c.sub} size={13}>Добавьте API-ключ OpenAI, OpenRouter, Claude, Gemini, OpenCode Go или свой OpenAI-совместимый сервер.</T>
        </Card>
      )}
      <Row style={{ marginTop: 16, flexWrap: 'wrap' }}>
        <Btn small icon="add" title="Персонаж" onPress={() => router.push('/character/new')} />
        <Btn small kind="ghost" icon="download-outline" title="Импорт" onPress={() => router.push('/characters')} />
        <Btn small kind="ghost" icon="compass-outline" title="Chub" onPress={() => router.push('/chub')} />
        <Btn small kind="ghost" icon="flash-outline" title="Провайдеры" onPress={() => router.push('/providers')} />
      </Row>
      <H>Недавние чаты</H>
      {recent.length ? recent.map((ch, i) => {
        const ch0 = chars.find((x) => x.id === ch.characterIds[0]);
        const last = ch.messages[ch.messages.length - 1];
        return (
          <FadeIn key={ch.id} index={i}><Card onPress={() => router.push(`/chat/${ch.id}`)}>
            <Row>
              <Avatar uri={ch0?.avatar} name={ch0?.name} size={42} />
              <View style={{ flex: 1 }}>
                <T bold numberOfLines={1}>{ch.title}</T>
                <T color={c.sub} size={13} numberOfLines={1}>{last ? `${last.name}: ${last.swipes[last.swipeIndex]?.text ?? ''}` : 'Пусто'}</T>
              </View>
            </Row>
          </Card></FadeIn>
        );
      }) : <Empty icon="chatbubbles-outline" title="Чатов пока нет" text="Создайте или импортируйте персонажа и начните ролевую игру." />}
      {favs.length > 0 && <>
        <H>Избранное</H>
        <Row style={{ flexWrap: 'wrap', gap: 14 }}>
          {favs.map((f) => (
            <View key={f.id} style={{ alignItems: 'center', width: 64 }}>
              <Card onPress={() => router.push(`/character/${f.id}`)} style={{ padding: 0, borderRadius: 20, marginBottom: 4 }}><Avatar uri={f.avatar} name={f.name} size={60} /></Card>
              <T size={11} numberOfLines={1}>{f.name}</T>
            </View>
          ))}
        </Row>
      </>}
    </Screen>
  );
}
