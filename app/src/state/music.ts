// Per-chat background music: a looping playlist that plays while the chat is open.
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { useSyncExternalStore } from 'react';
import type { ChatMusic, MusicTrack } from '../core/types';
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
  list = m.shuffle ? [...m.tracks].sort(() => Math.random() - 0.5) : m.tracks;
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
