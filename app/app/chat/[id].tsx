import { colorPreference, stripColorMarkup } from '../../src/core/colorPolicy';
import { blitzDisplay, readBlitz } from '../../src/core/blitz';
import { BlitzPanel } from '../../src/ui/BlitzPanel';
import { ChatCommandMenu, ContextCommandNotice } from '../../src/ui/ChatCommands';
import { contextVersion, parseChatCommand, type ChatCommand, type ContextCommand } from '../../src/core/chatCommands';
import { activeAttachments, fileToolStreamingText, hasEchoedFileOutput, hasFileToolOutput } from '../../src/core/fileTools';
import { shareFile } from '../../src/ui/files';
import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Animated, AppState, Dimensions, Image, Keyboard, StyleSheet, LayoutAnimation, Linking, Modal, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { WebView } from 'react-native-webview';
import * as Clipboard from 'expo-clipboard';
import { router, Stack, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useStore } from '../../src/state/store';
import { recoverMessageFiles, clearChatContext, compactChatContext, branchFrom, chatParticipants, chatProvider, generate, isGenerating, rollbackTo, sendHiddenPrompt, appFetch, sendUserMessage, setSwipe, stopGeneration, startBlitzTimer, subscribeGeneration, updateMessage, buildFor } from '../../src/state/engine';
import { needsFrame, renderFrameHtml, renderMarkdown } from '../../src/core/markdown';

const rawCache = new Map<string, string>();
function frameCache(src: string, scripts: boolean) {
  const k = (scripts ? '1' : '0') + src;
  let h = rawCache.get(k);
  if (h === undefined) { h = renderFrameHtml(src, scripts); if (rawCache.size > 300) rawCache.clear(); rawCache.set(k, h); }
  return h;
}
import { applyRegex, formatThinking, stripThinking } from '../../src/core/prompt';

function when(t: number) {
  const d = new Date(t), now = new Date();
  const hm = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === now.toDateString() ? hm : `${d.getDate().toString().padStart(2, '0')}.${(d.getMonth() + 1).toString().padStart(2, '0')} ${hm}`;
}
import { chatShell } from '../../src/ui/chatHtml';
import { SmartImage } from '../../src/ui/SmartImage';
import { chatMusic, musicPlaying, pauseMusic, playChatMusic, resumeMusic, stopMusic, useMusicState } from '../../src/state/music';
import { Btn, IconBtn, Row, T, useTheme } from '../../src/ui/kit';
import type { Attachment, Message, ReasoningLevel } from '../../src/core/types';
import { pickFiles, pickPhotos, takePhoto } from '../../src/state/attachments';
import { alert } from '../../src/ui/Dialog';
import { estimateTokens } from '../../src/core/util';
import { deviceLang, translateMessage } from '../../src/core/translate';
import { ActionSheet } from '../../src/ui/ActionSheet';

// Typings of react-native-webview lag behind React 19 types; runtime API is unchanged.
const WV = WebView as unknown as React.ComponentType<any>;
const NONCE = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
const THINKING_OPTIONS: { value: ReasoningLevel | 'auto'; label: string; desc: string }[] = [
  { value: 'auto', label: 'Авто', desc: 'Как решит модель или провайдер' },
  { value: 'off', label: 'Выключено', desc: 'Без размышлений — быстрее' },
  { value: 'min', label: 'Минимальное', desc: 'Короткая проверка перед ответом' },
  { value: 'low', label: 'Низкое', desc: 'Немного размышлений' },
  { value: 'medium', label: 'Среднее', desc: 'Баланс скорости и глубины' },
  { value: 'high', label: 'Высокое', desc: 'Максимально глубокие размышления' },
];
const THINKING_LABELS: Record<ReasoningLevel | 'auto', string> = { auto: 'Авто', off: 'Выключено', min: 'Минимальное', low: 'Низкое', medium: 'Среднее', high: 'Высокое' };
const htmlCache = new Map<string, string>();

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c, s } = useTheme();
  const ins = useSafeAreaInsets();
  const chat = useStore((st) => st.chats.find((x) => x.id === id));
  const regex = useStore((st) => st.regex);
  const characters = useStore((st) => st.characters);
  const personas = useStore((st) => st.personas);
  const web = useRef<WebView>(null);
  const [ready, setReady] = useState(false);
  const [text, setText] = useState('');
  const [pendingContext, setPendingContext] = useState<{ command: ContextCommand; chatId: string; version: string; token: number } | null>(null);
  useEffect(() => { setPendingContext(null); setThinkingMenu(false); setInputFocused(false); }, [id]);
  useFocusEffect(useCallback(() => () => setPendingContext(null), [id]));
  const [atts, setAtts] = useState<Attachment[]>([]);
  const [attBusy, setAttBusy] = useState(false);
  const sentAtt = useRef(new Set<string>());
  const [trBusy, setTrBusy] = useState<Record<string, true>>({});
  const aiOk = useRef(false); // card->AI requests confirmed for this chat visit
  const [queued, setQueued] = useState<{ text: string; atts: Attachment[] } | null>(null);
  const lastLen = useRef(-1);
  const lastPayload = useRef<any[] | null>(null);
  const [runningAction, setRunningAction] = useState(false);
  const generating = useSyncExternalStore(subscribeGeneration, () => !!id && isGenerating(id));
  const busy = runningAction || generating;
  const [menu, setMenu] = useState<Message | null>(null);
  const [attMenu, setAttMenu] = useState(false);
  const [thinkingMenu, setThinkingMenu] = useState(false);
  const [inputFocused, setInputFocused] = useState(false);
  const [edit, setEdit] = useState<{ m: Message; text: string } | null>(null);
  const [, force] = useState(0);
  const rootRef = useRef<any>(null);
  const kb = useKeyboardHeight(rootRef);
  const tick = useCallback(() => force((n) => n + 1), []);

  const bgUri = useStore((st) => { const ch = st.chats.find((x) => x.id === id); return ch?.background || st.characters.find((x) => x.id === ch?.characterIds[0])?.background; });
  const bgDim = useStore((st) => st.chats.find((x) => x.id === id)?.backgroundDim ?? 0.55);
  const shell = useMemo(() => chatShell(c, s.fontScale, s.bubbleStyle === 'bubbles', NONCE, bgUri ? 'html,body{background:transparent!important}' : ''), [c, s.fontScale, s.bubbleStyle, !!bgUri]);

  // Push avatars once per change.
  useEffect(() => {
    if (!ready || !chat) return;
    const av: Record<string, string> = {};
    for (const ch of chatParticipants(chat)) if (ch.avatar && s.showAvatars) av[ch.id] = ch.avatar;
    const p = personas.find((x) => x.id === chat.personaId);
    if (p?.avatar && s.showAvatars) av.user = p.avatar;
    web.current?.injectJavaScript(`window.setAvatars(${JSON.stringify(av)});true;`);
  }, [ready, chat?.characterIds.join(), characters, personas, s.showAvatars]); // eslint-disable-line

  // Render transcript.
  useEffect(() => {
    if (!ready || !chat) return;
    const gen = generating;
    const last = chat.messages[chat.messages.length - 1];
    const hideColors = colorPreference(chat.messages) === 'off';
    const payload = chat.messages.filter((m) => !m.hidden).map((m) => {
      const raw = m.swipes[m.swipeIndex]?.text ?? '';
      const streaming = gen && m.id === last.id;
      const fileDisplay = streaming && s.fileTools ? fileToolStreamingText(raw) : raw;
      const sceneDisplay = m.role === 'assistant' ? blitzDisplay(fileDisplay) : fileDisplay;
      const displayRaw = hideColors && m.role === 'assistant' ? stripColorMarkup(sceneDisplay) : sceneDisplay;
      const disp = applyRegex(m.role === 'assistant' ? formatThinking(displayRaw, s.showThinking, streaming) : displayRaw, regex, 'display', m.role === 'user');
      const key = `${s.allowHtml ? 1 : 0}|${disp}`;
      let html = htmlCache.get(key);
      if (html === undefined) { html = renderMarkdown(disp, s.allowHtml); if (htmlCache.size > 2000) htmlCache.clear(); htmlCache.set(key, html); }
      const frame = !streaming && s.allowHtml && needsFrame(disp) ? frameCache(disp, s.allowScripts && m.role === 'assistant') : undefined;
      let att: string | undefined;
      att = attHtml(activeAttachments(m));
      const sw = m.swipes[m.swipeIndex];
      const meta = streaming ? '' : [s.showMsgTime ? when(m.role === 'assistant' ? sw?.createdAt ?? m.createdAt : m.createdAt) : '', s.showMsgTokens ? `${sw?.tokens ?? Math.ceil(stripThinking(raw).length / s.charsPerToken)} ток.` : ''].filter(Boolean).join(' · ');
      return { id: m.id, role: m.role, name: m.name, html: frame !== undefined ? '' : html, ...(frame !== undefined ? { frame } : {}), meta, ...(att !== undefined ? { att } : {}), si: m.swipeIndex, swipes: m.swipes.length, pinned: m.pinned, excluded: m.excluded, streaming: gen && m.id === last.id, canSwipe: m.role === 'assistant' && m.id === last.id, trb: !!trBusy[m.id], tro: sw?.original !== undefined, avatarKey: m.role === 'user' ? 'user' : m.characterId };
    });
    // Scroll only on open and when the user's own message appears — not while the reply streams.
    const fresh = chat.messages.slice(Math.max(0, lastLen.current)).some((m) => m.role === 'user');
    const scroll = lastLen.current < 0 || (chat.messages.length > lastLen.current && fresh);
    lastLen.current = chat.messages.length;

    const prev = lastPayload.current;
    let streamPatch: { id: string; html: string } | null = null;
    if (prev && prev.length === payload.length && payload.length > 0) {
      let diff = -1;
      let onlyStreamingText = true;
      for (let i = 0; i < payload.length; i++) {
        const a = prev[i], b = payload[i];
        if (!a || !b || a.id !== b.id || a.role !== b.role || a.name !== b.name || a.frame !== b.frame || a.meta !== b.meta || a.si !== b.si || a.swipes !== b.swipes || a.pinned !== b.pinned || a.excluded !== b.excluded || a.streaming !== b.streaming || a.canSwipe !== b.canSwipe || a.trb !== b.trb || a.tro !== b.tro || a.att !== b.att || a.avatarKey !== b.avatarKey) {
          onlyStreamingText = false;
          break;
        }
        if (a.html !== b.html) {
          if (diff !== -1 || i !== payload.length - 1 || !b.streaming) { onlyStreamingText = false; break; }
          diff = i;
        }
      }
      if (onlyStreamingText && diff >= 0) streamPatch = { id: payload[diff].id, html: payload[diff].html };
    }
    lastPayload.current = payload;
    if (streamPatch) {
      web.current?.injectJavaScript(`window.stream(${JSON.stringify(streamPatch.id)},${JSON.stringify(streamPatch.html)});true;`);
      return;
    }
    web.current?.injectJavaScript(`window.render(${JSON.stringify(payload)},${scroll});true;`);
  }, [ready, chat, generating, trBusy, regex, s.allowHtml, s.allowScripts, s.showThinking, s.showMsgTime, s.showMsgTokens, s.fileTools]); // eslint-disable-line

  useEffect(() => {
    if (!chat || generating || !s.fileTools) return;
    for (const message of chat.messages) {
      if (message.role === 'assistant' && hasEchoedFileOutput(stripThinking(message.swipes[message.swipeIndex]?.text ?? ''))) recoverMessageFiles(chat.id, message.id);
    }
  }, [chat, generating, s.fileTools]);

  const music = useMusicState();
  const musicKey = useStore((st) => { const ch = st.chats.find((x) => x.id === id); return ch ? chatMusic(ch, st.characters).tracks.map((t) => t.id).join() : ''; });
  const hasMusic = !!musicKey;
  useEffect(() => {
    const st = useStore.getState(); const ch = st.chats.find((x) => x.id === id);
    const m = ch && chatMusic(ch, st.characters);
    if (m?.autoplay && m.tracks.length) playChatMusic(id!, m);
    let wasPlaying = false;
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') { wasPlaying = musicPlaying(); if (wasPlaying) pauseMusic(); }
      else if (wasPlaying) resumeMusic();
    });
    return () => { sub.remove(); stopMusic(id); };
  }, [id, musicKey]);
  if (!chat) return <View style={{ flex: 1, backgroundColor: c.bg }}><Stack.Screen options={{ title: 'Чат' }} /><T>Чат не найден</T></View>;
  const lastScene = chat.messages.at(-1);
  const sceneText = lastScene?.swipes[lastScene.swipeIndex]?.text ?? '';
  const blitz = s.blitzReplies && !generating && lastScene?.role === 'assistant' ? readBlitz(stripThinking(sceneText)) : null;
  const prov = chatProvider(chat);
  const built = buildFor(chat);

  const setThinking = (value: ReasoningLevel | 'auto') => {
    const st = useStore.getState();
    const cur = st.chats.find((c) => c.id === chat.id);
    if (!cur) return;
    setThinkingMenu(false);
    st.upsert('chats', { ...cur, reasoning: value === 'auto' ? undefined : value });
  };

  const run = async (p: Promise<string | null>) => {
    setRunningAction(true);
    let err: string | null;
    try { err = await p; } catch (e: any) { err = String(e?.message ?? e); }
    setRunningAction(false);
    tick();
    if (err) alert('Ошибка генерации', err);
  };

  const executeCommand = (command: ChatCommand) => {
    if (command === 'help') { setText('/'); return; }
    if (command === 'stop') { stopGeneration(chat.id); setPendingContext(null); setQueued(null); setText(''); return; }
    if (busy || pendingContext || queued) { alert('Команда недоступна', 'Дождитесь окончания действия или отмените его.'); return; }
    if (command === 'clear' || command === 'compact') {
      const current = useStore.getState().chats.find(ch => ch.id === chat.id);
      if (!current) return;
      setText('');
      setPendingContext({ command, chatId: chat.id, version: contextVersion(current), token: Date.now() });
      return;
    }
    if (command === 'context') { setText(''); router.push(`/context/${chat.id}`); return; }
    if (command === 'retry') {
      const last = chat.messages[chat.messages.length - 1];
      if (!last || last.role !== 'assistant') { alert('Нет ответа для повторной генерации'); return; }
      setText(''); run(generate(chat.id, { type: 'swipe', messageId: last.id }, tick));
    }
  };

  const commitContextCommand = () => {
    const pending = pendingContext;
    setPendingContext(null);
    if (!pending || pending.chatId !== chat.id) return;
    run(pending.command === 'clear'
      ? Promise.resolve(clearChatContext(chat.id, pending.version))
      : compactChatContext(chat.id, pending.version));
  };

  const send = () => {
    const command = parseChatCommand(text);
    if (command) { executeCommand(command); return; }
    if (text.trim() === '/') { setText('/'); return; }
    if (/^\/[a-z]+(?:\s|$)/i.test(text.trim())) { alert('Неизвестная команда', 'Введите /help для списка команд.'); return; }
    if (pendingContext) { alert('Ожидается изменение контекста', 'Отмените команду или дождитесь её выполнения.'); return; }

    if (attBusy || (!text.trim() && !atts.length)) { if (!busy && !attBusy) run(sendUserMessage(chat.id, '', tick)); return; }
    const t = text, a = atts;
    setText(''); setAtts([]);
    if (busy) { setQueued({ text: t, atts: a }); return; } // sent automatically when the current reply finishes
    run(sendUserMessage(chat.id, t, tick, a));
  };

  useEffect(() => {
    if (busy || !queued || !chat) return;
    const q = queued; setQueued(null);
    run(sendUserMessage(chat.id, q.text, tick, q.atts));
  }, [busy, queued]); // eslint-disable-line

  const addAtts = async (fn: () => Promise<Attachment[] | { files: Attachment[]; skipped: string[] }>) => {
    setAttBusy(true);
    try {
      const r = await fn();
      const files = Array.isArray(r) ? r : r.files;
      if (!Array.isArray(r) && r.skipped.length) alert('Не поддерживается', `Можно прикрепить фото и текстовые файлы (txt, md, json, код…).\n\nПропущено: ${r.skipped.join(', ')}`);
      if (files.length) { LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); setAtts((p) => [...p, ...files].slice(0, 8)); }
    } catch (e: any) { alert('Не удалось прикрепить', String(e?.message ?? e)); }
    setAttBusy(false);
  };
  const attach = () => setAttMenu(true);

  const onMsg = (e: any) => {
    let d: any;
    try { d = JSON.parse(e.nativeEvent.data); } catch { return; }
    if (d?.t !== NONCE) return; // only our page script knows the token (author frames are sandboxed)
    if (d.type === 'ready') { setReady(true); return; }
    const m = chat.messages.find((x) => x.id === d.id);
    if (d.type === 'link') { const h = String(d.href || ''); if (/^https?:/i.test(h)) alert('Открыть ссылку?', h, [{ text: 'Отмена' }, { text: 'Открыть', onPress: () => Linking.openURL(h) }]); return; }
    if (d.type === 'ai') {
      const q = String(d.text || '').trim();
      if (!q || busy || isGenerating(chat.id)) return;
      const go = () => { aiOk.current = true; run(sendHiddenPrompt(chat.id, q, tick)); };
      const st = useStore.getState();
      if (!st.settings.askHtmlAi || aiOk.current) { go(); return; }
      const n = estimateTokens(q);
      alert('Карточка отправит запрос ИИ', `Кнопка в сообщении отправит модели скрытую инструкцию — в чате её не будет видно.\n\nОна тоже расходует контекст: ~${n} ток. на запрос плюс ответ модели.\n\n«${q.length > 300 ? q.slice(0, 300) + '…' : q}»`, [
        { text: 'Отправить', onPress: go },
        { text: 'Отправить и больше не показывать', onPress: () => { st.setSettings({ askHtmlAi: false }); go(); } },
        { text: 'Отклонить', style: 'cancel' },
      ]);
      return;
    }
    if (!m) return;
    if (d.type === 'file') {
      const attachment = activeAttachments(m).find(a => a.id === d.attachmentId && a.kind === 'text');
      if (attachment) shareFile(attachment.name, attachment.text ?? '', attachment.mime).catch(e => alert('Ошибка сохранения', String(e)));
      return;
    }
    if (d.type === 'tr') { translateMsg(m); return; }
    if (d.type === 'menu') setMenu(m);
    if (d.type === 'swipe' && !busy) {
      const isLast = chat.messages[chat.messages.length - 1].id === m.id;
      if (d.dir === 1 && isLast && m.role === 'assistant' && m.swipeIndex === m.swipes.length - 1) run(generate(chat.id, { type: 'swipe', messageId: m.id }, tick));
      else setSwipe(chat.id, m.id, d.dir);
    }
  };

  // Translate the shown variant again from its original text (or the current text the first time).
  const translateMsg = async (m: Message) => {
    if (trBusy[m.id]) return;
    if (isGenerating(chat.id)) { alert('Перевод', 'Дождитесь окончания генерации.'); return; }
    const si = m.swipeIndex, sw = m.swipes[si];
    if (!sw) return;
    const src = sw.original ?? sw.text;
    setTrBusy((p) => ({ ...p, [m.id]: true }));
    try {
      const out = await translateMessage(src, appFetch, deviceLang());
      if (out.trim() === sw.text.trim()) alert('Перевод', 'Нечего переводить — текст уже на нужном языке.');
      else updateMessage(chat.id, m.id, (x) => ({ ...x, swipes: x.swipes.map((w, i) => (i === si ? { ...w, text: out, original: w.original ?? w.text } : w)) }));
    } catch (e: any) {
      alert('Не удалось перевести', /captcha|429/.test(String(e?.message)) ? 'Google временно ограничил перевод. Попробуйте через пару минут.' : String(e?.message ?? e));
    } finally {
      setTrBusy((p) => { const n = { ...p }; delete n[m.id]; return n; });
    }
  };

  const act = (fn: () => void) => { setMenu(null); fn(); };
  const M = menu;
  const isLast = M && chat.messages[chat.messages.length - 1]?.id === M.id;

  return (
    <View ref={rootRef} collapsable={false} style={{ flex: 1, backgroundColor: c.bg }}>
      <Stack.Screen options={{ title: chat.title, headerTitle: () => (
        <View>
          <T bold numberOfLines={1} style={{ maxWidth: 200 }}>{chat.title}</T>
          <T size={11} color={c.dim} numberOfLines={1}>{prov ? (chat.model || prov.model) : 'API не настроен'}</T>
        </View>
      ), headerRight: () => <Row style={{ gap: 0 }}>
        {hasMusic ? <IconBtn icon={music.playing && music.owner === chat.id ? 'musical-notes' : 'musical-notes-outline'} onPress={() => music.playing && music.owner === chat.id ? pauseMusic() : music.owner === chat.id ? resumeMusic() : playChatMusic(chat.id, chatMusic(chat, characters))} /> : null}
        <IconBtn icon="eye-outline" onPress={() => router.push(`/context/${chat.id}`)} />
        <IconBtn icon="options-outline" onPress={() => router.push(`/chat-settings/${chat.id}`)} />
      </Row> }} />
      <View style={{ flex: 1 }}>
      {bgUri ? <>
        <SmartImage uri={bgUri} size={Math.max(Dimensions.get('window').height, Dimensions.get('window').width)} style={StyleSheet.absoluteFill as any} />
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: c.bg, opacity: bgDim }]} />
      </> : null}
      <WV
        ref={web}
        originWhitelist={['about:blank']}
        source={{ html: shell, baseUrl: 'about:blank' }}
        onMessage={onMsg}
        javaScriptEnabled
        domStorageEnabled={false}
        allowFileAccess={false}
        allowFileAccessFromFileURLs={false}
        allowUniversalAccessFromFileURLs={false}
        mixedContentMode="never"
        mediaPlaybackRequiresUserAction={false}
        allowsInlineMediaPlayback
        allowsFullscreenVideo
        setSupportMultipleWindows={false}
        onShouldStartLoadWithRequest={(r: { url: string }) => r.url === 'about:blank' || r.url.startsWith('data:')}
        style={{ flex: 1, backgroundColor: bgUri ? 'transparent' : c.bg }}
        onLoadStart={() => { sentAtt.current.clear(); lastLen.current = -1; lastPayload.current = null; setReady(false); }}
      />
      </View>
      <View style={{ paddingHorizontal: 10, paddingTop: 6, paddingBottom: (kb > 0 ? kb : ins.bottom) + 8, backgroundColor: c.bg }}>
        {blitz && lastScene && <BlitzPanel key={`${chat.id}:${lastScene.id}:${lastScene.swipeIndex}:${blitz.start}`} event={blitz.event} busy={busy} onStart={() => startBlitzTimer(chat.id, lastScene.id, sceneText)} onTimeout={() => run(generate(chat.id, { type: 'continue', messageId: lastScene.id, blitzTimeout: true, expectedText: sceneText }, tick))} onChoose={(action) => run(generate(chat.id, { type: 'continue', messageId: lastScene.id, blitzAction: action, expectedText: sceneText }, tick))} />}
        {pendingContext?.chatId === chat.id && <ContextCommandNotice key={pendingContext.token} command={pendingContext.command} onCancel={() => setPendingContext(null)} onCommit={commitContextCommand} />}
        <ChatCommandMenu input={text} blocked={busy || !!pendingContext || !!queued} onSelect={executeCommand} />
        {queued && (
          <Pressable onPress={() => { setText(queued.text); setAtts(queued.atts); setQueued(null); }} style={{ alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.card, borderColor: c.border, borderWidth: 1, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6, marginBottom: 8, maxWidth: '85%' }}>
            <Ionicons name="time-outline" size={14} color={c.sub} />
            <T size={12} color={c.sub} numberOfLines={1} style={{ flexShrink: 1 }}>В очереди: {queued.text || `${queued.atts.length} влож.`}</T>
            <Ionicons name="close" size={14} color={c.dim} />
          </Pressable>
        )}
        {atts.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 4, paddingBottom: 8 }}>
            {atts.map((a) => (
              <View key={a.id}>
                {a.kind === 'image'
                  ? <Image source={{ uri: a.thumb }} style={{ width: 64, height: 64, borderRadius: 14, backgroundColor: c.card2 }} />
                  : <View style={{ height: 64, maxWidth: 150, borderRadius: 14, backgroundColor: c.card, borderColor: c.border, borderWidth: 1, paddingHorizontal: 10, justifyContent: 'center' }}>
                      <Ionicons name="document-text-outline" size={18} color={c.sub} />
                      <T size={11} numberOfLines={2} color={c.sub}>{a.name}</T>
                    </View>}
                <Pressable onPress={() => setAtts((p) => p.filter((x) => x.id !== a.id))} hitSlop={8} style={{ position: 'absolute', top: -6, right: -6, backgroundColor: c.accent, borderRadius: 10, width: 20, height: 20, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="close" size={13} color={c.onAccent} />
                </Pressable>
              </View>
            ))}
          </ScrollView>
        )}
        {(inputFocused || thinkingMenu || chat.reasoning !== undefined) && (
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginBottom: 6 }}>
            <Pressable onPress={() => setThinkingMenu(true)} accessibilityRole="button" accessibilityLabel={`Мышление: ${THINKING_LABELS[chat.reasoning ?? 'auto']}`} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 5, height: 32, paddingHorizontal: 11, borderRadius: 16, backgroundColor: chat.reasoning ? c.accent + '1A' : c.card, borderWidth: 1, borderColor: chat.reasoning ? c.accent + '88' : c.border, opacity: pressed ? 0.7 : 1 })}>
              <T size={12} color={chat.reasoning ? c.accent : c.sub}>Мышление</T>
              <T size={12} bold color={chat.reasoning ? c.accent : c.text}>{THINKING_LABELS[chat.reasoning ?? 'auto']}</T>
              <T size={12} color={chat.reasoning ? c.accent : c.sub}>▾</T>
            </Pressable>
          </View>
        )}
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', backgroundColor: c.card, borderColor: c.border, borderWidth: 1, borderRadius: 24, paddingLeft: 4, paddingRight: 5, paddingVertical: 5, gap: 4 }}>
          {chat.characterIds.length > 1 && <IconBtn icon="people-outline" size={20} color={c.sub} disabled={busy} onPress={() => {
            const ps = chatParticipants(chat);
            alert('Кто ответит?', undefined, [...ps.slice(0, 3).map((p) => ({ text: p.name, onPress: () => run(generate(chat.id, { type: 'new', speakerId: p.id }, tick)) })), { text: 'Отмена', style: 'cancel' as const }]);
          }} />}
          <IconBtn icon={attBusy ? 'hourglass-outline' : 'attach'} size={22} color={c.sub} disabled={attBusy} onPress={attach} />
          <TextInput
            value={text}
            onChangeText={setText}
            onFocus={() => setInputFocused(true)}
            onBlur={() => { setTimeout(() => setInputFocused(false), 150); }}
            placeholder="Сообщение"
            accessibilityLabel="Сообщение"
            placeholderTextColor={c.dim}
            multiline
            style={{ flex: 1, color: c.text, paddingTop: 9, paddingBottom: 9, maxHeight: 150, fontSize: 15 * s.fontScale }}
          />
          {busy && (!!text.trim() || atts.length > 0) && <IconBtn icon="stop-circle-outline" size={22} color={c.sub} onPress={() => stopGeneration(chat.id)} />}
          <SendButton busy={busy && !text.trim() && !atts.length} hasText={!!text.trim() || atts.length > 0} onSend={send} onStop={() => stopGeneration(chat.id)} />
        </View>
      </View>

      <ActionSheet visible={attMenu} title="Прикрепить" onClose={() => setAttMenu(false)} actions={[
        { icon: 'images-outline', label: 'Фото из галереи', onPress: () => addAtts(pickPhotos) },
        { icon: 'camera-outline', label: 'Камера', onPress: () => addAtts(takePhoto) },
        { icon: 'document-attach-outline', label: 'Файл', onPress: () => addAtts(pickFiles) },
      ]} />
      <ActionSheet visible={thinkingMenu} title="Мышление" onClose={() => setThinkingMenu(false)} actions={THINKING_OPTIONS.map((o) => ({
        label: o.label,
        sub: o.desc,
        selected: (chat.reasoning ?? 'auto') === o.value,
        onPress: () => setThinking(o.value),
      }))} />
      <Modal visible={!!M} transparent animationType="fade" onRequestClose={() => setMenu(null)}>
        <Pressable style={{ flex: 1, backgroundColor: '#000a', justifyContent: 'flex-end' }} onPress={() => setMenu(null)}>
          <Pressable style={{ backgroundColor: c.card, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 12, paddingBottom: 12 + ins.bottom, borderColor: c.border, borderWidth: 1 }}>
            {M && <>
              <T color={c.sub} size={12} numberOfLines={2} style={{ margin: 6 }}>{M.name}: {M.swipes[M.swipeIndex]?.text}</T>
              {([
                ...(s.fileTools && M.role === 'assistant' && hasFileToolOutput(stripThinking(M.swipes[M.swipeIndex]?.text ?? '')) ? [['document-attach-outline', 'Получить файлы из ответа', () => run(Promise.resolve(recoverMessageFiles(chat.id, M.id)))]] : []),
                ...activeAttachments(M).filter(a => a.kind === 'text').map(a => ['document-outline', 'Сохранить: ' + a.name, () => shareFile(a.name, a.text ?? '', a.mime).catch(e => alert('Ошибка сохранения', String(e)))]),
                ['copy-outline', 'Копировать', () => Clipboard.setStringAsync(M.swipes[M.swipeIndex]?.text ?? '')],
                ...(M.swipes[M.swipeIndex]?.original !== undefined ? [['language-outline', 'Показать оригинал (до перевода)', () => updateMessage(chat.id, M.id, (x) => ({ ...x, swipes: x.swipes.map((w, i) => (i === x.swipeIndex && w.original !== undefined ? { ...w, text: w.original, original: undefined } : w)) }))]] : []),
                ['create-outline', 'Редактировать', () => setEdit({ m: M, text: M.swipes[M.swipeIndex]?.text ?? '' })],
                ...(!generating && M.role === 'assistant' ? [
                  ['refresh-outline', 'Повторная генерация (новый вариант)', () => run(generate(chat.id, { type: 'swipe', messageId: M.id }, tick))],
                  ['arrow-forward-outline', 'Продолжить генерацию', () => run(generate(chat.id, { type: 'continue', messageId: M.id }, tick))],
                ] : []),
                ...(!generating && isLast && M.role === 'user' ? [['sparkles-outline', 'Сгенерировать ответ', () => run(generate(chat.id, { type: 'new' }, tick))]] : []),
                [M.pinned ? 'pin' : 'pin-outline', M.pinned ? 'Открепить' : 'Закрепить (всегда в контексте)', () => updateMessage(chat.id, M.id, (x) => ({ ...x, pinned: !x.pinned }))],
                [M.excluded ? 'eye-outline' : 'eye-off-outline', M.excluded ? 'Вернуть в контекст' : 'Исключить из контекста', () => updateMessage(chat.id, M.id, (x) => ({ ...x, excluded: !x.excluded }))],
                ['git-branch-outline', 'Создать ветку отсюда', () => { const b = branchFrom(chat.id, M.id); if (b) router.push(`/chat/${b.id}`); }],
                ['return-up-back-outline', 'Откатить чат к этому сообщению', () => alert('Откат', 'Все последующие сообщения будут удалены.', [{ text: 'Отмена' }, { text: 'Откатить', style: 'destructive', onPress: () => rollbackTo(chat.id, M.id) }])],
                ...(M.swipes.length > 1 ? [['close-circle-outline', 'Удалить этот вариант', () => updateMessage(chat.id, M.id, (x) => ({ ...x, swipes: x.swipes.filter((_, i) => i !== x.swipeIndex), swipeIndex: Math.max(0, x.swipeIndex - 1) }))]] : []),
                ['trash-outline', 'Удалить сообщение', () => updateMessage(chat.id, M.id, () => null)],
              ] as [any, string, () => void][]).map(([icon, label, fn]) => (
                <Pressable key={label} onPress={() => act(fn)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 12, backgroundColor: pressed ? c.card2 : 'transparent' })}>
                  <IconBtn icon={icon} size={20} color={label.startsWith('Удалить') ? c.danger : c.text} />
                  <T color={label.startsWith('Удалить') ? c.danger : c.text}>{label}</T>
                </Pressable>
              ))}
            </>}
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={!!edit} animationType="slide" onRequestClose={() => setEdit(null)}>
        <View style={{ flex: 1, backgroundColor: c.bg, padding: 16, paddingTop: 16 + ins.top }}>
          <Row style={{ justifyContent: 'space-between', marginBottom: 12 }}>
            <Btn kind="ghost" title="Отмена" onPress={() => setEdit(null)} />
            <T bold>Редактирование</T>
            <Btn title="Сохранить" onPress={() => { if (edit) updateMessage(chat.id, edit.m.id, (x) => ({ ...x, swipes: x.swipes.map((sw, i) => (i === x.swipeIndex ? { ...sw, text: edit.text } : sw)) })); setEdit(null); }} />
          </Row>
          <ScrollView keyboardShouldPersistTaps="handled">
            <TextInput value={edit?.text} onChangeText={(t) => setEdit((e) => (e ? { ...e, text: t } : e))} multiline autoFocus style={{ color: c.text, fontSize: 15 * s.fontScale, minHeight: 300, textAlignVertical: 'top' }} />
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

/** Keyboard height (Android edge-to-edge does not resize the window, so we pad manually). */
/** Keyboard overlap for the screen's root view: works whether or not Android resizes the window. */
const escHtml = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]!));
/** Attachments for either role; file buttons are handled by the trusted chat bridge. */
function attHtml(list: Attachment[]): string {
  const documentIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/></svg>';
  const saveIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5"/></svg>';
  return list.map(a => {
    if (a.kind === 'image' && a.thumb && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(a.thumb)) return `<img src="${a.thumb}" alt="${escHtml(a.name)}">`;
    const dot = a.name.lastIndexOf('.');
    const title = dot > 0 ? a.name.slice(0, dot) : a.name;
    const format = dot > 0 ? a.name.slice(dot + 1).toUpperCase() : '';
    return `<button type="button" class="af" data-act="file" data-attachment="${escHtml(a.id)}" aria-label="Сохранить ${escHtml(a.name)}" title="${escHtml(a.name)}"><span class="af-icon">${documentIcon}</span><span class="af-info"><span class="af-name">${escHtml(title)}</span><span class="af-type">Документ${format ? ' · ' + escHtml(format) : ''}</span></span><span class="af-save">${saveIcon}</span></button>`;
  }).join('');
}

function useKeyboardHeight(root: React.RefObject<any>) {
  const [h, setH] = useState(0);
  useEffect(() => {
    const showEv = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEv = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const anim = (d?: number) => LayoutAnimation.configureNext({ duration: d && d > 0 ? d : 200, update: { type: Platform.OS === 'ios' ? 'keyboard' : 'easeInEaseOut' } });
    const a = Keyboard.addListener(showEv, (e) => {
      const top = e.endCoordinates.screenY, kh = e.endCoordinates.height;
      const v = root.current;
      if (!v) { anim(e.duration); setH(kh); return; }
      v.measureInWindow((_x: number, y: number, _w: number, rh: number) => {
        const overlap = y + rh - top;
        anim(e.duration);
        setH(Number.isFinite(overlap) && overlap > 0 && overlap < kh + 200 ? overlap : (rh > 0 && y + rh <= top ? 0 : kh));
      });
    });
    const b = Keyboard.addListener(hideEv, (e) => { anim(e?.duration); setH(0); });
    return () => { a.remove(); b.remove(); };
  }, []); // eslint-disable-line
  return h;
}

function SendButton({ busy, hasText, onSend, onStop }: { busy: boolean; hasText: boolean; onSend: () => void; onStop: () => void }) {
  const { c } = useTheme();
  const sc = useRef(new Animated.Value(1)).current;
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.sequence([Animated.timing(sc, { toValue: 0.8, duration: 90, useNativeDriver: true }), Animated.spring(sc, { toValue: 1, useNativeDriver: true, speed: 30, bounciness: 10 })]).start();
  }, [busy, hasText]); // eslint-disable-line
  useEffect(() => {
    if (!busy) { spin.stopAnimation(); spin.setValue(0); return; }
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 1200, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [busy]); // eslint-disable-line
  const active = busy || hasText;
  return (
    <Pressable onPress={busy ? onStop : onSend} hitSlop={6}>
      <Animated.View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: active ? c.accent : c.card2, alignItems: 'center', justifyContent: 'center', transform: [{ scale: sc }] }}>
        {busy ? <>
          <Animated.View style={{ position: 'absolute', width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: c.onAccent, borderTopColor: 'transparent', opacity: 0.5, transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }} />
          <Ionicons name="square" size={12} color={c.onAccent} />
        </> : <Ionicons name={hasText ? 'paper-plane' : 'sparkles'} size={hasText ? 17 : 18} color={active ? c.onAccent : c.sub} style={hasText ? { marginLeft: -2, marginTop: 1 } : undefined} />}
      </Animated.View>
    </Pressable>
  );
}

