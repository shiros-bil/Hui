// Per-chat background music: a looping playlist that plays while the chat is open.
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { useSyncExternalStore } from 'react';
import type { Character, Chat, ChatMusic, MusicTrack } from '../core/types';
import { uid } from '../core/util';

export const DEFAULT_MUSIC: ChatMusic = { tracks: [], volume: 0.5, shuffle: false, autoplay: true };
const DIR = `${FileSystem.documentDirectory}music/`;

let player: AudioPlayer | null = null;
let list: MusicTrack[] = [];
let idx = 0;
let owner = '';
let state = { playing: false, track: '' as string, owner: '' };
const subs = new Set<() => void>();
const emit = () => { state = { playing: state.playing, track: list[idx]?.name ?? '', owner }; subs.forEach((f) => f()); };
let modeSet = false;

/** The chat's playlist: the card's own music (unless turned off) followed by the user's tracks. */
export function chatMusic(chat: Chat, characters: Character[]): ChatMusic {
  const m = chat.music ?? DEFAULT_MUSIC;
  const card = chat.cardMusicOff ? [] : chat.characterIds.flatMap((cid) => characters.find((x) => x.id === cid)?.music ?? []);
  return card.length ? { ...m, tracks: [...card, ...m.tracks] } : m;
}

// Card music can be an inline data: URI; the player needs a file, so write it once.
const resolved = new Map<string, string>();
async function fileUri(t: MusicTrack): Promise<string> {
  if (!t.uri.startsWith('data:')) return t.uri;
  const hit = resolved.get(t.id);
  if (hit) return hit;
  const mm = /^data:([^;,]*)(;base64)?,/.exec(t.uri);
  if (!mm || !mm[2]) return t.uri;
  const ext = ({ 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/ogg': 'ogg', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/mp4': 'm4a', 'audio/aac': 'aac', 'audio/flac': 'flac', 'audio/webm': 'webm', 'audio/opus': 'opus' } as Record<string, string>)[mm[1].toLowerCase()] ?? 'mp3';
  let h = 5381; const body = t.uri.slice(mm[0].length);
  for (let i = 0; i < body.length; i += Math.max(1, body.length >> 12)) h = ((h * 33) ^ body.charCodeAt(i)) >>> 0;
  const to = `${DIR}card_${h.toString(36)}_${body.length.toString(36)}.${ext}`;
  await FileSystem.makeDirectoryAsync(DIR, { intermediates: true }).catch(() => {});
  const info = await FileSystem.getInfoAsync(to).catch(() => ({ exists: false }));
  if (!info.exists) await FileSystem.writeAsStringAsync(to, body, { encoding: FileSystem.EncodingType.Base64 });
  resolved.set(t.id, to);
  return to;
}

function load(i: number) {
  if (!player || !list.length) return;
  idx = ((i % list.length) + list.length) % list.length;
  player.replace({ uri: list[idx].uri });
  player.loop = list.length === 1;
  player.play();
  state.playing = true;
  emit();
}

/** Start (or restart) the chat's playlist. */
export async function playChatMusic(chatId: string, m: ChatMusic, startAt = 0) {
  if (!m.tracks.length) return;
  if (!modeSet) { modeSet = true; await setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: false, interruptionMode: 'mixWithOthers' } as any).catch(() => {}); }
  const files = await Promise.all(m.tracks.map(async (t) => ({ ...t, uri: await fileUri(t).catch(() => '') })));
  const ok = files.filter((t) => t.uri && !t.uri.startsWith('data:'));
  if (!ok.length) return;
  list = m.shuffle ? [...ok].sort(() => Math.random() - 0.5) : ok;
  owner = chatId;
  if (!player) {
    player = createAudioPlayer(null, { updateInterval: 1000 } as any);
    player.addListener('playbackStatusUpdate', (st: any) => {
      if (st.didJustFinish && list.length > 1) load(idx + 1);
      if (typeof st.playing === 'boolean' && st.playing !== state.playing) { state.playing = st.playing; emit(); }
    });
  }
  player.volume = m.volume;
  load(startAt);
}

export const musicPlaying = () => state.playing;
export function setMusicVolume(v: number) { if (player) player.volume = v; }
export function pauseMusic() { player?.pause(); state.playing = false; emit(); }
export function resumeMusic() { if (player && list.length) { player.play(); state.playing = true; emit(); } }
export function nextTrack() { load(idx + 1); }
export function stopMusic(chatId?: string) {
  if (chatId && owner !== chatId) return;
  player?.pause();
  state.playing = false; owner = '';
  emit();
}

export function useMusicState() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state);
}

/** Pick audio files and copy them into the app folder. */
export async function pickTracks(): Promise<MusicTrack[]> {
  const r = await DocumentPicker.getDocumentAsync({ type: ['audio/*'], multiple: true, copyToCacheDirectory: true });
  if (r.canceled) return [];
  await FileSystem.makeDirectoryAsync(DIR, { intermediates: true }).catch(() => {});
  const out: MusicTrack[] = [];
  for (const a of r.assets ?? []) {
    const id = uid();
    const ext = (a.name.split('.').pop() ?? 'mp3').replace(/[^\w]/g, '').slice(0, 5) || 'mp3';
    const to = `${DIR}${id}.${ext}`;
    await FileSystem.copyAsync({ from: a.uri, to });
    out.push({ id, name: a.name.replace(/\.[^.]+$/, ''), uri: to });
  }
  return out;
}

export async function deleteTrackFile(t: MusicTrack) {
  if (t.uri.startsWith(DIR)) await FileSystem.deleteAsync(t.uri, { idempotent: true }).catch(() => {});
}
