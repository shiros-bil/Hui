import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { base64ToBytes, b64ToUtf8, bytesToBase64, utf8ToB64 } from '../core/bytes';
import { alert } from './Dialog';

export interface Picked { name: string; bytes: Uint8Array; text: () => string; mime?: string }

export async function pickFile(types: string[] = ['*/*']): Promise<Picked | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: types, copyToCacheDirectory: true, multiple: false });
  if (r.canceled || !r.assets?.[0]) return null;
  const a = r.assets[0];
  const b64 = await FileSystem.readAsStringAsync(a.uri, { encoding: FileSystem.EncodingType.Base64 });
  const bytes = base64ToBytes(b64);
  return { name: a.name, bytes, mime: a.mimeType, text: () => b64ToUtf8(b64) };
}

/**
 * Pick an avatar. GIFs are kept as-is (animation preserved); other images are kept whole (avatars are shown with
 * "cover") and only downscaled to 1024px when bigger.
 */
export async function pickImageDataUri(maxSide = 1024): Promise<string | null> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsEditing: false });
  const a = r.assets?.[0];
  if (r.canceled || !a) return null;
  const gif = /gif/i.test(a.mimeType ?? '') || /\.gif$/i.test(a.fileName ?? a.uri);
  if (gif) {
    const b64 = await FileSystem.readAsStringAsync(a.uri, { encoding: FileSystem.EncodingType.Base64 });
    if (b64.length > 12_000_000) { alert('GIF слишком большой', 'Выберите GIF до 8 МБ.'); return null; }
    return `data:image/gif;base64,${b64}`;
  }
  const big = Math.max(a.width ?? 0, a.height ?? 0) > maxSide;
  const png = /png/i.test(a.mimeType ?? '');
  const out = await manipulateAsync(a.uri, big ? [{ resize: (a.width ?? 0) >= (a.height ?? 0) ? { width: maxSide } : { height: maxSide } }] : [], { compress: 0.9, format: png ? SaveFormat.PNG : SaveFormat.JPEG, base64: true });
  return out.base64 ? `data:image/${png ? 'png' : 'jpeg'};base64,${out.base64}` : null;
}

export async function shareFile(name: string, content: string | Uint8Array, mime: string) {
  const path = `${FileSystem.cacheDirectory}${name.replace(/[^\w.\-а-яА-ЯёЁ ]/g, '_')}`;
  const b64 = typeof content === 'string' ? utf8ToB64(content) : bytesToBase64(content);
  await FileSystem.writeAsStringAsync(path, b64, { encoding: FileSystem.EncodingType.Base64 });
  if (Platform.OS !== 'web' && (await Sharing.isAvailableAsync())) await Sharing.shareAsync(path, { mimeType: mime, dialogTitle: name });
  else alert('Сохранено', path);
}

export function confirm(title: string, msg: string, onOk: () => void, ok = 'Удалить') {
  alert(title, msg, [{ text: 'Отмена', style: 'cancel' }, { text: ok, style: 'destructive', onPress: onOk }]);
}
