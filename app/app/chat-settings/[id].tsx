import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useStore } from '../../src/state/store';
import { chatParticipants, chatProvider, chatToText, effectiveParams, summarize } from '../../src/state/engine';
import { DEFAULT_PARAMS, presetOf } from '../../src/core/providers';
import type { Chat, ChatMusic, SamplingParams } from '../../src/core/types';
import { Avatar, Btn, Dropdown, Field, Group, H, IconBtn, NumField, Row, Screen, Section, T, Toggle, useTheme } from '../../src/ui/kit';
import { ProviderLogo } from '../../src/ui/ProviderLogo';
import { SmartImage } from '../../src/ui/SmartImage';
import { confirm, pickImageDataUri, shareFile } from '../../src/ui/files';
import { sessionId, uid } from '../../src/core/util';
import { chatMusic, DEFAULT_MUSIC, deleteTrackFile, nextTrack, pauseMusic, pickTracks, playChatMusic, setMusicVolume, useMusicState } from '../../src/state/music';
import { alert } from '../../src/ui/Dialog';

export default function ChatSettings() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const st = useStore();
  const chat = st.chats.find((x) => x.id === id);
  const [sum, setSum] = useState(false);
  const [bgUrl, setBgUrl] = useState('');
  const [trackUrl, setTrackUrl] = useState('');
  const player = useMusicState();
  if (!chat) return null;
  const set = (p: Partial<Chat>) => st.upsert('chats', { ...chat, ...p });
  const prov = chatProvider(chat);
  const params = prov ? effectiveParams(chat, prov) : DEFAULT_PARAMS;
  const setP = (k: keyof SamplingParams, v: any) => set({ params: { ...(chat.params ?? {}), [k]: v } });
  const parts = chatParticipants(chat);
  const charBooks = parts.map((x) => x.lorebook).filter(Boolean);
  const persona = st.personas.find((p) => p.id === chat.personaId);
  const cardBg = parts[0]?.background;
  const bg = chat.background || cardBg;
  const dim = chat.backgroundDim ?? 0.55;
  const mu = chat.music ?? DEFAULT_MUSIC;
  const setM = (x: Partial<ChatMusic>) => set({ music: { ...mu, ...x } });
  const cardTracks = parts.flatMap((p) => p.music ?? []);
  const full = chatMusic(chat, st.characters);
  const total = full.tracks.length;

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Настройки чата' }} />

      <Group style={{ paddingVertical: 12 }}>
        <Row>
          <View style={{ flexDirection: 'row' }}>
            {parts.slice(0, 3).map((p, i) => <View key={p.id} style={{ marginLeft: i ? -14 : 0, borderRadius: 18, borderWidth: 2, borderColor: c.card }}><Avatar uri={p.avatar} name={p.name} size={44} /></View>)}
          </View>
          <View style={{ flex: 1 }}>
            <T bold numberOfLines={1}>{parts.map((p) => p.name).join(', ') || chat.title}</T>
            <T size={12} color={c.sub} numberOfLines={1}>за {persona?.name ?? 'User'} · {chat.messages.length} сообщ.</T>
          </View>
        </Row>
      </Group>

      <H>Фон</H>
      <Group style={{ paddingVertical: 12 }}>
        <Pressable onPress={async () => { const u = await pickImageDataUri(1600); if (u) set({ background: u }); }}>
          <View style={{ height: 170, borderRadius: 14, overflow: 'hidden', backgroundColor: c.bg, borderWidth: 1, borderColor: c.border }}>
            {bg ? <>
              <SmartImage uri={bg} size={400} style={{ position: 'absolute', width: '100%', height: '100%' }} />
              <View style={{ position: 'absolute', width: '100%', height: '100%', backgroundColor: c.bg, opacity: dim }} />
            </> : null}
            <View style={{ flex: 1, padding: 12, justifyContent: 'flex-end', gap: 6 }}>
              <View style={{ alignSelf: 'flex-start', backgroundColor: c.card, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 7 }}><T size={13}>Так будет выглядеть чат</T></View>
              <View style={{ alignSelf: 'flex-end', backgroundColor: c.card2, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 7 }}><T size={13}>🙂</T></View>
            </View>
            {!bg && <View style={{ position: 'absolute', width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' }} pointerEvents="none"><Ionicons name="image-outline" size={26} color={c.dim} /><T size={12} color={c.dim}>Нажмите, чтобы выбрать фото или GIF</T></View>}
          </View>
        </Pressable>
        <T size={12} color={c.dim} style={{ marginTop: 8 }}>{chat.background ? 'Свой фон этого чата' : cardBg ? 'Фон из карточки персонажа' : 'Без фона'}</T>
        <Row style={{ marginTop: 8 }}>
          <View style={{ flex: 1 }}><Field placeholder="или ссылка на картинку / GIF" value={bgUrl} onChangeText={setBgUrl} autoCapitalize="none" onSubmitEditing={() => { if (/^https?:\/\//.test(bgUrl.trim())) { set({ background: bgUrl.trim() }); setBgUrl(''); } }} /></View>
          <Btn small title="OK" disabled={!/^https?:\/\//.test(bgUrl.trim())} onPress={() => { set({ background: bgUrl.trim() }); setBgUrl(''); }} />
        </Row>
        {bg ? <>
          <NumField label="Затемнение" value={Math.round(dim * 100)} step={5} min={0} max={90} onChange={(v) => set({ backgroundDim: v / 100 })} />
          {chat.background ? <Btn small kind="ghost" icon="close" title={cardBg ? 'Вернуть фон карточки' : 'Убрать фон'} onPress={() => set({ background: undefined })} /> : null}
        </> : null}
      </Group>

      <H right={<T size={12} color={c.dim}>{total ? `${total} трек.` : ''}</T>}>Музыка</H>
      <Group style={{ paddingVertical: 10 }}>
        {cardTracks.length ? <>
          <Toggle label="Музыка из карточки" hint={`${cardTracks.length} трек. — вшито автором персонажа`} value={!chat.cardMusicOff} onChange={(v) => set({ cardMusicOff: !v })} />
          {!chat.cardMusicOff && cardTracks.map((t, i) => (
            <Row key={t.id} style={{ paddingVertical: 6 }}>
              <Pressable onPress={() => playChatMusic(chat.id, { ...full, shuffle: false }, i)} hitSlop={6}>
                <Ionicons name={player.playing && player.owner === chat.id && player.track === t.name ? 'volume-high' : 'play-circle-outline'} size={24} color={c.text} />
              </Pressable>
              <View style={{ flex: 1 }}>
                <T size={14} numberOfLines={1}>{t.name}</T>
                <T size={11} color={c.dim} numberOfLines={1}>из карточки</T>
              </View>
            </Row>
          ))}
        </> : null}
        {mu.tracks.map((t, i) => (
          <Row key={t.id} style={{ paddingVertical: 6 }}>
            <Pressable onPress={() => playChatMusic(chat.id, { ...full, shuffle: false }, (chat.cardMusicOff ? 0 : cardTracks.length) + i)} hitSlop={6}>
              <Ionicons name={player.playing && player.owner === chat.id && player.track === t.name ? 'volume-high' : 'play-circle-outline'} size={24} color={c.text} />
            </Pressable>
            <View style={{ flex: 1 }}>
              <T size={14} numberOfLines={1}>{t.name}</T>
              <T size={11} color={c.dim} numberOfLines={1}>{t.uri.startsWith('http') ? t.uri : 'файл'}</T>
            </View>
            <IconBtn icon="close" size={18} color={c.sub} onPress={() => { deleteTrackFile(t); setM({ tracks: mu.tracks.filter((x) => x.id !== t.id) }); }} />
          </Row>
        ))}
        {!total && <T size={13} color={c.dim} style={{ paddingVertical: 6 }}>Эмбиент, саундтрек, звуки дождя… Играет по кругу, пока открыт чат.</T>}
        <Row style={{ marginTop: 6 }}>
          <Btn small icon="musical-notes-outline" title="Добавить треки" onPress={async () => { const t = await pickTracks(); if (t.length) setM({ tracks: [...mu.tracks, ...t] }); }} />
          {total ? <Btn small kind="ghost" icon={player.playing && player.owner === chat.id ? 'pause' : 'play'} title={player.playing && player.owner === chat.id ? 'Пауза' : 'Играть'} onPress={() => player.playing && player.owner === chat.id ? pauseMusic() : playChatMusic(chat.id, full)} /> : null}
          {total > 1 && player.owner === chat.id ? <IconBtn icon="play-skip-forward" onPress={nextTrack} /> : null}
        </Row>
        <Row style={{ marginTop: 8 }}>
          <View style={{ flex: 1 }}><Field placeholder="или ссылка на аудио (mp3, ogg…)" value={trackUrl} onChangeText={setTrackUrl} autoCapitalize="none" /></View>
          <Btn small title="OK" disabled={!/^https?:\/\//.test(trackUrl.trim())} onPress={() => { const u = trackUrl.trim(); setM({ tracks: [...mu.tracks, { id: uid(), name: decodeURIComponent(u.split('/').pop()?.split('?')[0] || 'трек').replace(/\.[^.]+$/, ''), uri: u }] }); setTrackUrl(''); }} />
        </Row>
        {total ? <>
          <NumField label="Громкость" value={Math.round(mu.volume * 100)} step={5} min={0} max={100} onChange={(v) => { setMusicVolume(v / 100); setM({ volume: v / 100 }); }} />
          <Toggle label="Перемешивать" value={mu.shuffle} onChange={(v) => setM({ shuffle: v })} />
          <Toggle label="Включать при входе в чат" value={mu.autoplay} onChange={(v) => setM({ autoplay: v })} />
        </> : null}
      </Group>

      <H>Модель</H>
      <Group style={{ paddingVertical: 10 }}>
        <Dropdown label="Провайдер" value={prov?.id} items={st.providers.map((p) => ({ value: p.id, label: p.name, sub: presetOf(p.kind).label, left: <ProviderLogo kind={p.kind} size={20} color={c.text} /> }))} onChange={(v) => set({ providerId: v, model: undefined })} placeholder="Нет провайдеров" />
        {prov && <Dropdown label="Модель" searchable value={chat.model || prov.model} items={Array.from(new Set([prov.model, ...prov.models].filter(Boolean))).map((m) => ({ value: m, label: m, sub: m === prov.model ? 'по умолчанию у провайдера' : undefined }))} onChange={(m) => set({ model: m === prov.model ? undefined : m })} placeholder="Сначала загрузите модели в настройках провайдера" />}
      </Group>

      {(st.lorebooks.length > 0 || charBooks.length > 0) && <>
        <H>Лорбуки</H>
        <Group>
          {[...st.lorebooks, ...(charBooks as any[])].map((b) => {
            const isChar = charBooks.includes(b);
            const on = !chat.disabledLorebookIds.includes(b.id) && (b.global || isChar || chat.lorebookIds.includes(b.id));
            return <Toggle key={b.id} label={`${b.name}${b.global ? ' (глобальный)' : isChar ? ' (персонажа)' : ''}`} hint={`${b.entries.length} записей`} value={on} onChange={(v) => {
              let lorebookIds = chat.lorebookIds.filter((x) => x !== b.id), disabled = chat.disabledLorebookIds.filter((x) => x !== b.id);
              if (v && !b.global && !isChar) lorebookIds = [...lorebookIds, b.id];
              if (!v && (b.global || isChar)) disabled = [...disabled, b.id];
              set({ lorebookIds, disabledLorebookIds: disabled });
            }} />;
          })}
        </Group>
      </>}

      <H>Память</H>
      <Group style={{ paddingVertical: 10 }}>
        <Field label="Заметки (всегда в контексте)" multiline value={chat.memory} onChangeText={(v) => set({ memory: v })} />
        <Field label="Краткое содержание истории" multiline value={chat.summary} onChangeText={(v) => set({ summary: v })} />
        <Btn kind="ghost" icon="sparkles-outline" title="Суммаризировать сейчас" loading={sum} onPress={async () => { setSum(true); const e = await summarize(chat.id); setSum(false); if (e) alert('Ошибка', e); }} />
        <NumField label="Глубина контекста (сообщений, 0 = по токенам)" value={chat.contextDepth} min={0} max={1000} onChange={(v) => set({ contextDepth: v })} />
      </Group>

      <Section title="Генерация" icon="options-outline" initiallyOpen={false} right={chat.params ? <Btn small kind="ghost" title="Сбросить" onPress={() => set({ params: undefined })} /> : undefined}>
        <NumField label="Temperature" value={params.temperature} step={0.05} min={0} max={2} onChange={(v) => setP('temperature', v)} />
        <NumField label="Top P" value={params.topP} step={0.01} min={0} max={1} onChange={(v) => setP('topP', v)} />
        <NumField label="Top K (0 = выкл)" value={params.topK} step={1} min={0} max={500} onChange={(v) => setP('topK', v)} />
        <NumField label="Max Tokens" value={params.maxTokens} step={50} min={16} max={32000} onChange={(v) => setP('maxTokens', v)} />
        <NumField label="Repetition Penalty" value={params.repetitionPenalty} step={0.01} min={0.5} max={2} onChange={(v) => setP('repetitionPenalty', v)} />
        <NumField label="Frequency Penalty" value={params.frequencyPenalty} step={0.05} min={-2} max={2} onChange={(v) => setP('frequencyPenalty', v)} />
        <NumField label="Presence Penalty" value={params.presencePenalty} step={0.05} min={-2} max={2} onChange={(v) => setP('presencePenalty', v)} />
        <Field label="Stop sequences (через |)" value={params.stop.join('|')} onChangeText={(v) => setP('stop', v.split('|').filter(Boolean))} />
      </Section>

      <Section title="Экспорт и сессия" icon="share-outline" initiallyOpen={false}>
        <Row style={{ flexWrap: 'wrap' }}>
          {(['txt', 'md', 'json'] as const).map((f) => <Btn key={f} small kind="ghost" title={f.toUpperCase()} onPress={() => shareFile(`${chat.title}.${f}`, chatToText(chat, f), f === 'json' ? 'application/json' : 'text/plain')} />)}
        </Row>
        <T size={12} color={c.dim} style={{ marginTop: 10 }}>ID сессии: {chat.sessionId}</T>
        <Btn small kind="ghost" title="Новый ID сессии" onPress={() => set({ sessionId: sessionId() })} />
      </Section>

      <Btn kind="danger" icon="trash-outline" title="Удалить чат" style={{ marginTop: 16 }} onPress={() => confirm('Удалить чат?', chat.title, () => { st.del('chats', chat.id); router.dismissTo('/chats'); })} />
    </Screen>
  );
}
