// Chat attachments: photos (gallery/camera) and text files. Photos are downscaled once and kept as files in the
// app's document folder (only a small thumbnail lives in the chat JSON); text files are stored inline.
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import type { Attachment } from '../core/types';
import { b64ToUtf8 } from '../core/bytes';
import { uid } from '../core/util';

const DIR = `${FileSystem.documentDirectory}attachments/`;
const MAX_SIDE = 1280; // enough for vision models, keeps requests small
const THUMB_SIDE = 360;
const MAX_TEXT = 60000; // chars per text file

const TEXT_EXT = /\.(txt|md|markdown|json|jsonl|csv|tsv|xml|html?|css|js|jsx|ts|tsx|py|java|kt|c|h|cpp|hpp|cs|go|rs|rb|php|sh|bat|ps1|sql|yaml|yml|toml|ini|cfg|conf|log|srt|vtt|tex|lua|swift|dart|r|m|pl|scala|gradle|properties|env\.example)$/i;

async function ensureDir() {
  const info = await FileSystem.getInfoAsync(DIR);
  if (!info.exists) await FileSystem.makeDirectoryAsync(DIR, { intermediates: true });
}

async function fromImageUri(uri: string, name: string, w?: number, h?: number): Promise<Attachment> {
  await ensureDir();
  const big = (w ?? MAX_SIDE + 1) > MAX_SIDE || (h ?? MAX_SIDE + 1) > MAX_SIDE;
  const resize = big ? [{ resize: (w ?? 1) >= (h ?? 0) ? { width: MAX_SIDE } : { height: MAX_SIDE } }] : [];
  const full = await manipulateAsync(uri, resize, { compress: 0.72, format: SaveFormat.JPEG });
  const thumb = await manipulateAsync(full.uri, [{ resize: full.width >= full.height ? { width: THUMB_SIDE } : { height: THUMB_SIDE } }], { compress: 0.6, format: SaveFormat.JPEG, base64: true });
  const id = uid();
  const path = `${DIR}${id}.jpg`;
  await FileSystem.copyAsync({ from: full.uri, to: path });
  const size = (await FileSystem.getInfoAsync(path) as any).size ?? 0;
  return { id, kind: 'image', name, mime: 'image/jpeg', size, uri: path, thumb: `data:image/jpeg;base64,${thumb.base64}`, width: full.width, height: full.height };
}

export async function pickPhotos(): Promise<Attachment[]> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 6, quality: 1 });
  if (r.canceled) return [];
  const out: Attachment[] = [];
  for (const a of r.assets ?? []) out.push(await fromImageUri(a.uri, a.fileName ?? 'photo.jpg', a.width, a.height));
  return out;
}

export async function takePhoto(): Promise<Attachment[]> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) throw new Error('Нет доступа к камере');
  const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 });
  if (r.canceled || !r.assets?.[0]) return [];
  const a = r.assets[0];
  return [await fromImageUri(a.uri, a.fileName ?? 'camera.jpg', a.width, a.height)];
}

/** Text files go inline; picked images become photo attachments; other binaries are refused. */
export async function pickFiles(): Promise<{ files: Attachment[]; skipped: string[] }> {
  const r = await DocumentPicker.getDocumentAsync({ type: ['*/*'], copyToCacheDirectory: true, multiple: true });
  if (r.canceled) return { files: [], skipped: [] };
  const files: Attachment[] = [], skipped: string[] = [];
  for (const a of r.assets ?? []) {
    const mime = a.mimeType ?? '';
    if (mime.startsWith('image/')) { files.push(await fromImageUri(a.uri, a.name)); continue; }
    const isText = mime.startsWith('text/') || /json|xml|javascript|typescript|yaml|csv|x-sh|sql/.test(mime) || TEXT_EXT.test(a.name);
    if (!isText) { skipped.push(a.name); continue; }
    const b64 = await FileSystem.readAsStringAsync(a.uri, { encoding: FileSystem.EncodingType.Base64 });
    let text = b64ToUtf8(b64).replace(/\r\n/g, '\n');
    if (text.includes('\u0000')) { skipped.push(a.name); continue; }
    const cut = text.length > MAX_TEXT;
    if (cut) text = text.slice(0, MAX_TEXT) + '\n…[файл обрезан]';
    files.push({ id: uid(), kind: 'text', name: a.name, mime: mime || 'text/plain', size: a.size ?? text.length, text });
  }
  return { files, skipped };
}

const b64Cache = new Map<string, string>();
/** Base64 of a stored photo (for the API request). */
export async function imageBase64(a: Attachment): Promise<string | null> {
  if (!a.uri) return null;
  const hit = b64Cache.get(a.id);
  if (hit) return hit;
  try {
    const b = await FileSystem.readAsStringAsync(a.uri, { encoding: FileSystem.EncodingType.Base64 });
    if (b64Cache.size > 30) b64Cache.clear();
    b64Cache.set(a.id, b);
    return b;
  } catch { return null; }
}

export async function deleteAttachmentFiles(list: Attachment[] | undefined) {
  for (const a of list ?? []) if (a.uri) await FileSystem.deleteAsync(a.uri, { idempotent: true }).catch(() => {});
}
