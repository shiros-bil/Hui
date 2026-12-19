import React, { useEffect, useMemo, useRef, useState } from 'react';
import { startChat } from '../../../src/ui/PersonaPicker';
import { Pressable, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useStore } from '../../../src/state/store';
import { blankCharacter, characterToCardV2, characterToCardV3, characterToPng, BLANK_PNG_B64 } from '../../../src/core/cards';
import { base64ToBytes } from '../../../src/core/bytes';
import { newLorebook } from '../../../src/core/lorebook';
import { uid } from '../../../src/core/util';
import type { Character } from '../../../src/core/types';
import { rewriteCharacterWithAI, type CharacterAIField } from '../../../src/state/characterAI';
import { Avatar, Btn, Card, Field, H, IconBtn, NumField, Row, Screen, T, Toggle, useTheme } from '../../../src/ui/kit';
import { confirm, pickImageDataUri, shareFile } from '../../../src/ui/files';
import { SmartImage } from '../../../src/ui/SmartImage';
import { Ionicons } from '@expo/vector-icons';
import { alert } from '../../../src/ui/Dialog';

const AI_FIELD_LABELS: Record<CharacterAIField, string> = {
  name: 'Имя', shortDescription: 'Краткое описание', description: 'Описание', personality: 'Личность',
  scenario: 'Сценарий', firstMessage: 'Приветствие', alternateGreetings: 'Альтернативные приветствия',
  exampleMessages: 'Примеры диалогов', speakingStyle: 'Стиль общения', tags: 'Теги', folder: 'Папка',
  systemPrompt: 'System Prompt', postHistoryInstructions: 'Post-history инструкции', authorNotes: 'Авторские заметки',
  creatorNotes: 'Creator Notes',
};

export default function CharacterEdit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const existing = useStore((s) => s.characters.find((x) => x.id === id));
  const allChats = useStore((s) => s.chats);
  const chats = useMemo(() => allChats.filter((x) => x.characterIds.includes(id!)), [allChats, id]);
  const provider = useStore((s) => s.providers.find((p) => p.id === s.settings.activeProviderId) ?? s.providers[0]);
  const aiModel = provider?.model || provider?.models[0] || '';
  const [ch, setCh] = useState<Character>(() => existing ?? blankCharacter());
  const [tab, setTab] = useState<'main' | 'adv' | 'ai'>('main');
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiResult, setAiResult] = useState('');
  const [aiError, setAiError] = useState('');
  const [aiUndo, setAiUndo] = useState<Character | null>(null);
  const dirty = useRef(false);
  // Pick up background updates (e.g. auto-translation) unless the user is editing.
  useEffect(() => { if (existing && (existing.id !== ch.id || !dirty.current)) setCh(existing); }, [existing]); // eslint-disable-line
  const set = <K extends keyof Character>(k: K, v: Character[K]) => { dirty.current = true; setCh((p) => ({ ...p, [k]: v })); };
  const save = () => { useStore.getState().upsert('characters', ch); dirty.current = false; return ch; };
  const isNew = !existing;

  // autosave on leave for existing chars
  const latest = useRef(ch);
  latest.current = ch;
  // Autosave user edits on leave.
  useEffect(() => () => { const c = latest.current; if (dirty.current && useStore.getState().characters.some((x) => x.id === c.id)) useStore.getState().upsert('characters', c); }, []);

  const exportCard = (fmt: 'png' | 'v2' | 'v3') => {
    const name = ch.name || 'character';
    if (fmt === 'png') {
      const base = ch.avatar?.startsWith('data:image/png;base64,') ? base64ToBytes(ch.avatar.split(',')[1]) : base64ToBytes(BLANK_PNG_B64);
      shareFile(`${name}.png`, characterToPng(ch, base), 'image/png');
    } else shareFile(`${name}.${fmt}.json`, JSON.stringify(fmt === 'v2' ? characterToCardV2(ch) : characterToCardV3(ch), null, 2), 'application/json');
  };

  const runAI = async () => {
    const instruction = aiPrompt.trim();
    if (!instruction) { alert('Опишите задачу', 'Например: «Переделай персонажа под тёмное фэнтези: сделай её ведьмой, перепиши описание, характер и приветствие».'); return; }
    if (aiBusy) return;
    setAiBusy(true); setAiError(''); setAiResult('');
    const before = latest.current;
    try {
      const res = await rewriteCharacterWithAI(before, instruction);
      const next: Character = { ...latest.current, ...res.patch };
      setAiUndo(latest.current);
      setCh(next);
      dirty.current = true;
      setAiResult(`ИИ обновил: ${res.fields.map((f) => AI_FIELD_LABELS[f] ?? f).join(', ')}`);
    } catch (e: any) {
      setAiError(String(e?.message ?? e));
    } finally {
      setAiBusy(false);
    }
  };

  const undoAI = () => {
    if (!aiUndo) return;
    setCh(aiUndo);
    dirty.current = true;
    setAiUndo(null);
    setAiResult('Изменения ИИ отменены.');
    setAiError('');
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: isNew ? 'Новый персонаж' : 'Редактирование', headerRight: () => <Row>
        <IconBtn icon={ch.favorite ? 'star' : 'star-outline'} color={ch.favorite ? '#FFC83D' : undefined} onPress={() => set('favorite', !ch.favorite)} />
        <IconBtn icon="checkmark" onPress={() => { save(); if (isNew) router.replace(`/character/${ch.id}`); else router.back(); }} />
      </Row> }} />
      <Row style={{ marginBottom: 12 }}>
        <Pressable onPress={async () => { const u = await pickImageDataUri(); if (u) set('avatar', u); }}><Avatar uri={ch.avatar} name={ch.name} size={84} /></Pressable>
        <View style={{ flex: 1 }}>
          <Field placeholder="Имя" value={ch.name} onChangeText={(v) => set('name', v)} />
          <Field placeholder="Аватар: URL картинки / GIF (или нажмите на аватар)" value={ch.avatar?.startsWith('data:') ? '' : ch.avatar ?? ''} onChangeText={(v) => set('avatar', v || undefined)} autoCapitalize="none" />
        </View>
      </Row>
      <Row style={{ marginBottom: 12 }}>
        <Pressable onPress={async () => { const u = await pickImageDataUri(1600); if (u) set('background', u); }} style={{ width: 84, height: 56, borderRadius: 12, overflow: 'hidden', backgroundColor: c.card2, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }}>
          {ch.background ? <SmartImage uri={ch.background} size={120} style={{ width: '100%', height: '100%' }} /> : <Ionicons name="image-outline" size={20} color={c.dim} />}
        </Pressable>
        <View style={{ flex: 1 }}>
          <Field placeholder={ch.background?.startsWith('data:') ? 'Фон из галереи · URL заменит его' : 'Фон чата: URL картинки / GIF (или нажмите)'} value={ch.background?.startsWith('data:') ? '' : ch.background ?? ''} onChangeText={(v) => set('background', v || undefined)} autoCapitalize="none" />
        </View>
      </Row>
      {!isNew && <Row style={{ marginBottom: 8, flexWrap: 'wrap' }}>
        <Btn icon="chatbubble-outline" title="Новый чат" onPress={() => { save(); startChat([ch.id]); }} />
        <Btn kind="ghost" icon="copy-outline" title="Дубликат" onPress={() => { const d = { ...ch, id: uid(), name: ch.name + ' (копия)', createdAt: Date.now() }; useStore.getState().upsert('characters', d); router.replace(`/character/edit/${d.id}`); }} />
      </Row>}
      {chats.length > 0 && <>
        <H>Чаты с персонажем ({chats.length})</H>
        {chats.slice(0, 5).map((x) => <Card key={x.id} onPress={() => router.push(`/chat/${x.id}`)}><T numberOfLines={1}>{x.title}</T><T size={12} color={c.dim}>{x.messages.length} сообщ. · {new Date(x.updatedAt).toLocaleString()}</T></Card>)}
      </>}
      <Row style={{ marginVertical: 8 }}>
        <Btn small kind={tab === 'main' ? 'primary' : 'ghost'} title="Основное" onPress={() => setTab('main')} />
        <Btn small kind={tab === 'adv' ? 'primary' : 'ghost'} title="Расширенное" onPress={() => setTab('adv')} />
        <Btn small kind={tab === 'ai' ? 'primary' : 'ghost'} title="ИИ" onPress={() => setTab('ai')} />
      </Row>
      {tab === 'main' ? <React.Fragment key="main">
        <Field label="Краткое описание (tagline)" value={ch.shortDescription} onChangeText={(v) => set('shortDescription', v)} />
        <Field label="Описание / биография ({{description}})" multiline value={ch.description} onChangeText={(v) => set('description', v)} />
        <Field label="Личность ({{personality}})" multiline value={ch.personality} onChangeText={(v) => set('personality', v)} />
        <Field label="Сценарий ({{scenario}})" multiline value={ch.scenario} onChangeText={(v) => set('scenario', v)} />
        <Field label="Первое сообщение" multiline value={ch.firstMessage} onChangeText={(v) => set('firstMessage', v)} />
        <H right={<IconBtn icon="add" onPress={() => set('alternateGreetings', [...ch.alternateGreetings, ''])} />}>Альтернативные приветствия</H>
        {ch.alternateGreetings.map((g, i) => (
          <Row key={i} style={{ alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}><Field multiline value={g} onChangeText={(v) => set('alternateGreetings', ch.alternateGreetings.map((x, j) => (j === i ? v : x)))} /></View>
            <IconBtn icon="trash-outline" onPress={() => set('alternateGreetings', ch.alternateGreetings.filter((_, j) => j !== i))} />
          </Row>
        ))}
        <Field label="Примеры диалогов (<START> разделяет блоки)" multiline value={ch.exampleMessages} onChangeText={(v) => set('exampleMessages', v)} />
        <Field label="Стиль общения" multiline value={ch.speakingStyle} onChangeText={(v) => set('speakingStyle', v)} />
        <Field label="Теги (через запятую)" value={ch.tags.join(', ')} onChangeText={(v) => set('tags', v.split(',').map((x) => x.trim()).filter(Boolean))} />
        <Field label="Папка / категория" value={ch.folder ?? ''} onChangeText={(v) => set('folder', v || undefined)} />
      </React.Fragment> : tab === 'adv' ? <React.Fragment key="adv">
        <Field label="Character Instructions / System Prompt персонажа ({{original}} = основной промпт)" multiline value={ch.systemPrompt} onChangeText={(v) => set('systemPrompt', v)} />
        <Field label="Post-History Instructions персонажа" multiline value={ch.postHistoryInstructions} onChangeText={(v) => set('postHistoryInstructions', v)} />
        <Field label="Авторские заметки (Author's Note по умолчанию для новых чатов)" multiline value={ch.authorNotes} onChangeText={(v) => set('authorNotes', v)} />
        <Field label="Creator Notes" multiline value={ch.creatorNotes} onChangeText={(v) => set('creatorNotes', v)} />
        <Field label="Автор" value={ch.creator} onChangeText={(v) => set('creator', v)} />
        <Field label="Версия" value={ch.characterVersion} onChangeText={(v) => set('characterVersion', v)} />
        <Toggle label="Своя температура для персонажа" value={ch.temperature !== undefined} onChange={(v) => set('temperature', v ? 0.9 : undefined)} />
        {ch.temperature !== undefined && <NumField label="Temperature" value={ch.temperature} step={0.05} min={0} max={2} onChange={(v) => set('temperature', v)} />}
        <H>Встроенный лорбук</H>
        {ch.lorebook ? (
          <Card onPress={() => { save(); router.push(`/lorebook/edit/char:${ch.id}`); }}><T bold>{ch.lorebook.name}</T><T size={13} color={c.sub}>{ch.lorebook.entries.length} записей — нажмите для редактирования</T></Card>
        ) : <Btn kind="ghost" icon="book-outline" title="Создать встроенный лорбук" onPress={() => set('lorebook', newLorebook({ name: `${ch.name} — лорбук` }))} />}
        <H>Метаданные (extensions JSON)</H>
        <T size={12} color={c.dim} selectable>{JSON.stringify(ch.extensions).slice(0, 800) || '{}'}</T>
        {ch.source && <T size={12} color={c.dim}>Источник: {ch.source}</T>}
      </React.Fragment> : <React.Fragment key="ai">
        <T size={13} color={c.sub} style={{ lineHeight: 18, marginBottom: 8 }}>
          Опишите, что нужно сделать с карточкой: создать персонажа с нуля или переписать/дополнить импортированную карточку под ваши требования. ИИ изменит только нужные поля, остальные останутся как есть.
        </T>
        {provider ? (
          <T size={12} color={c.dim} style={{ marginBottom: 8 }}>Модель: {provider.name} · {aiModel || 'не выбрана'}</T>
        ) : (
          <Card style={{ borderColor: c.danger }}><T size={13} color={c.danger}>Нет подключённого провайдера. Добавьте API-провайдера в настройках.</T></Card>
        )}
        <Field
          label="Инструкция для ИИ"
          placeholder="Например: переделай персонажа под тёмное фэнтези, сделай её ведьмой, перепиши описание, характер, сценарий и приветствие…"
          multiline
          value={aiPrompt}
          onChangeText={setAiPrompt}
        />
        <Btn icon="sparkles-outline" title={aiBusy ? 'ИИ переписывает…' : 'Переписать с ИИ'} loading={aiBusy} disabled={aiBusy || !aiPrompt.trim() || !provider || !aiModel} onPress={runAI} />
        {aiUndo && !aiBusy && <Btn small kind="ghost" icon="arrow-undo-outline" title="Отменить изменения ИИ" style={{ marginTop: 8 }} onPress={undoAI} />}
        {!!aiResult && <T size={12} color={c.ok} style={{ marginTop: 10 }}>{aiResult}</T>}
        {!!aiError && <T size={12} color={c.danger} style={{ marginTop: 10 }}>{aiError}</T>}
        <T size={12} color={c.dim} style={{ marginTop: 12 }}>ИИ может изменить имя, краткое описание, описание, личность, сценарий, приветствия, примеры диалогов, стиль общения, теги, папку, System Prompt, post-history инструкции, авторские заметки и Creator Notes. Встроенный лорбук и метаданные не меняются.</T>
      </React.Fragment>}
      <H>Экспорт</H>
      <Row style={{ flexWrap: 'wrap' }}>
        <Btn small kind="ghost" title="PNG (V2+V3)" onPress={() => exportCard('png')} />
        <Btn small kind="ghost" title="JSON V2" onPress={() => exportCard('v2')} />
        <Btn small kind="ghost" title="JSON V3" onPress={() => exportCard('v3')} />
      </Row>
      {!isNew && <Btn kind="danger" icon="trash-outline" title="Удалить персонажа" style={{ marginTop: 24 }} onPress={() => confirm('Удалить персонажа?', ch.name, () => { useStore.getState().del('characters', ch.id); router.dismissTo('/characters'); })} />}
      {isNew && <Btn title="Создать" style={{ marginTop: 16 }} onPress={() => { if (!ch.name.trim()) return alert('Укажите имя'); save(); router.replace(`/character/${ch.id}`); }} />}
    </Screen>
  );
}
