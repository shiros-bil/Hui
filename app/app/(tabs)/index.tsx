import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useStore } from '../../src/state/store';
import { stripThinking } from '../../src/core/prompt';
import type { Character, Chat } from '../../src/core/types';
import { Btn, Empty, FadeIn, STAR, T, useTheme } from '../../src/ui/kit';
import { SmartImage } from '../../src/ui/SmartImage';
import { importCharacterFile } from './characters';

const plain = (t: string) => stripThinking(t).replace(/<[^>]+>/g, '').replace(/[*_~`#>|]/g, '').replace(/\/(red|blue|green|yellow|purple)\//gi, '').replace(/\s+/g, ' ').trim();

function ago(t: number) {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'только что';
  if (m < 60) return `${m} мин назад`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} ч назад`;
  const d = Math.round(h / 24);
  return d < 7 ? `${d} дн назад` : new Date(t).toLocaleDateString();
}

/** Big picture card with the name over a dark fade at the bottom. */
function PhotoCard({ uri, name, w, h, radius = 22, children, onPress, badge }: { uri?: string; name: string; w: number; h: number; radius?: number; children?: React.ReactNode; onPress: () => void; badge?: React.ReactNode }) {
  const { c } = useTheme();
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ width: w, height: h, borderRadius: radius, overflow: 'hidden', backgroundColor: c.card2, borderWidth: 1, borderColor: c.border, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
      {uri ? <SmartImage uri={uri} size={Math.max(w, h)} style={{ position: 'absolute', width: '100%', height: '100%' }} />
        : <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><T size={w / 3} bold color={c.dim}>{name.slice(0, 1).toUpperCase()}</T></View>}
      <LinearGradient colors={['transparent', 'rgba(0,0,0,0.55)', 'rgba(0,0,0,0.92)']} locations={[0.35, 0.65, 1]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '70%' }} />
      {badge ? <View style={{ position: 'absolute', top: 10, right: 10 }}>{badge}</View> : null}
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 12 }}>
        <T bold color="#fff" size={w > 220 ? 22 : 15} numberOfLines={1}>{name}</T>
        {children}
      </View>
    </Pressable>
  );
}

function Quick({ icon, label, onPress, primary }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; primary?: boolean }) {
  const { c } = useTheme();
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 6, opacity: pressed ? 0.7 : 1 })}>
      <View style={{ width: 54, height: 54, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: primary ? c.accent : c.card, borderWidth: 1, borderColor: primary ? c.accent : c.border }}>
        <Ionicons name={icon} size={22} color={primary ? c.onAccent : c.text} />
      </View>
      <T size={11} color={c.sub}>{label}</T>
    </Pressable>
  );
}

function SectionTitle({ title, onMore }: { title: string; onMore?: () => void }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 26, marginBottom: 12 }}>
      <T size={19} bold>{title}</T>
      {onMore ? <Pressable onPress={onMore} hitSlop={10} style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}><T size={13} color={c.sub}>Все</T><Ionicons name="chevron-forward" size={14} color={c.sub} /></Pressable> : null}
    </View>
  );
}

export default function Home() {
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const ins = useSafeAreaInsets();
  const chats = useStore((s) => s.chats);
  const chars = useStore((s) => s.characters);
  const providers = useStore((s) => s.providers);
  const [slide, setSlide] = useState(0);

  const recent = useMemo(() => [...chats].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 8), [chats]);
  const favs = useMemo(() => chars.filter((x) => x.favorite), [chars]);
  const latest = useMemo(() => [...chars].sort((a, b) => b.createdAt - a.createdAt).slice(0, 12), [chars]);
  const charOf = (ch: Chat) => chars.find((x) => x.id === ch.characterIds[0]);

  const heroW = Math.min(width - 56, 420);
  const heroH = Math.round(heroW * 1.18);
  const gap = 12;
  const gridW = (width - 32 - gap) / 2;

  return (
    <FlatList
      data={[0]}
      keyExtractor={() => 'home'}
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={{ paddingBottom: 140 }}
      renderItem={() => null}
      ListHeaderComponent={<View>
        <View style={{ paddingHorizontal: 16, paddingTop: ins.top + 14 }}>
          <T size={30} bold>AI RP Studio</T>
          <View style={{ flexDirection: 'row', marginTop: 18 }}>
            <Quick primary icon="add" label="Создать" onPress={() => router.push('/character/edit/new')} />
            <Quick icon="download-outline" label="Импорт" onPress={importCharacterFile} />
            <Quick icon="compass-outline" label="Chub" onPress={() => router.push('/chub')} />
            <Quick icon="people-outline" label="Группа" onPress={() => router.push('/group/new')} />
            <Quick icon="flash-outline" label="Модели" onPress={() => router.push('/providers')} />
          </View>
          {!providers.length && (
            <Pressable onPress={() => router.push('/providers')} style={{ marginTop: 18, borderRadius: 18, borderWidth: 1, borderColor: c.danger, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Ionicons name="key-outline" size={22} color={c.danger} />
              <View style={{ flex: 1 }}><T bold>Подключите модель</T><T size={12} color={c.sub}>Добавьте провайдера и API-ключ, чтобы персонажи отвечали</T></View>
              <Ionicons name="chevron-forward" size={18} color={c.sub} />
            </Pressable>
          )}
        </View>

        {recent.length > 0 && <>
          <View style={{ paddingHorizontal: 16 }}><SectionTitle title="Продолжить" onMore={() => router.push('/chats')} /></View>
          <FlatList
            horizontal
            data={recent}
            keyExtractor={(x) => x.id}
            showsHorizontalScrollIndicator={false}
            snapToInterval={heroW + gap}
            decelerationRate="fast"
            contentContainerStyle={{ paddingHorizontal: 16, gap }}
            onScroll={(e) => setSlide(Math.round(e.nativeEvent.contentOffset.x / (heroW + gap)))}
            scrollEventThrottle={32}
            renderItem={({ item, index }) => {
              const p = charOf(item);
              const last = [...item.messages].reverse().find((m) => !m.hidden);
              const text = last ? plain(last.swipes[last.swipeIndex]?.text ?? '') : '';
              return (
                <FadeIn index={index}>
                  <PhotoCard uri={p?.avatar} name={item.characterIds.length > 1 ? item.title : p?.name ?? item.title} w={heroW} h={heroH} radius={28} onPress={() => router.push(`/chat/${item.id}`)}
                    badge={<View style={{ backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 }}><T size={11} color="#fff">{ago(item.updatedAt)}</T></View>}>
                    {text ? <T size={13} color="rgba(255,255,255,0.8)" numberOfLines={2} style={{ marginTop: 4 }}>{text}</T> : null}
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, alignSelf: 'flex-start', backgroundColor: '#fff', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6 }}>
                      <Ionicons name="chatbubble" size={13} color="#000" />
                      <T size={13} bold color="#000">Продолжить · {item.messages.length}</T>
                    </View>
                  </PhotoCard>
                </FadeIn>
              );
            }}
          />
          {recent.length > 1 && <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 5, marginTop: 10 }}>
            {recent.map((x, i) => <View key={x.id} style={{ width: i === slide ? 16 : 6, height: 6, borderRadius: 3, backgroundColor: i === slide ? c.text : c.border }} />)}
          </View>}
        </>}

        {favs.length > 0 && <>
          <View style={{ paddingHorizontal: 16 }}><SectionTitle title="Избранное" onMore={() => router.push('/characters')} /></View>
          <FlatList
            horizontal
            data={favs}
            keyExtractor={(x) => x.id}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}
            renderItem={({ item }) => (
              <PhotoCard uri={item.avatar} name={item.name} w={128} h={176} radius={20} onPress={() => router.push(`/character/${item.id}`)}
                badge={<Ionicons name="star" size={16} color={STAR} />} />
            )}
          />
        </>}

        <View style={{ paddingHorizontal: 16 }}>
          {latest.length ? <>
            <SectionTitle title="Персонажи" onMore={() => router.push('/characters')} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
              {latest.map((x: Character, i) => (
                <FadeIn key={x.id} index={i}>
                  <PhotoCard uri={x.avatar} name={x.name} w={gridW} h={Math.round(gridW * 1.35)} onPress={() => router.push(`/character/${x.id}`)}
                    badge={x.favorite ? <Ionicons name="star" size={15} color={STAR} /> : undefined}>
                    {x.shortDescription ? <T size={12} color="rgba(255,255,255,0.75)" numberOfLines={2} style={{ marginTop: 2 }}>{x.shortDescription}</T> : null}
                  </PhotoCard>
                </FadeIn>
              ))}
            </View>
          </> : (
            <Empty icon="sparkles-outline" title="Пока нет персонажей" text="Создайте своего, импортируйте карточку PNG/JSON или найдите в каталоге Chub."
              action={<View style={{ flexDirection: 'row', gap: 8 }}><Btn icon="compass-outline" title="Открыть Chub" onPress={() => router.push('/chub')} /><Btn kind="ghost" icon="add" title="Создать" onPress={() => router.push('/character/edit/new')} /></View>} />
          )}
        </View>
      </View>}
    />
  );
}
