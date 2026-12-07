import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as ImagePicker from 'expo-image-picker';
import { Alert, Platform } from 'react-native';
import { base64ToBytes, b64ToUtf8, bytesToBase64, utf8ToB64 } from '../core/bytes';

export interface Picked { name: string; bytes: Uint8Array; text: () => string; mime?: string }

export async function pickFile(types: string[] = ['*/*']): Promise<Picked | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: types, copyToCacheDirectory: true, multiple: false });
  if (r.canceled || !r.assets?.[0]) return null;
  const a = r.assets[0];
  const b64 = await FileSystem.readAsStringAsync(a.uri, { encoding: FileSystem.EncodingType.Base64 });
  const bytes = base64ToBytes(b64);
  return { name: a.name, bytes, mime: a.mimeType, text: () => b64ToUtf8(b64) };
}

export async function pickImageDataUri(): Promise<string | null> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8, base64: true, allowsEditing: true, aspect: [1, 1] });
  if (r.canceled || !r.assets?.[0]?.base64) return null;
  return `data:${r.assets[0].mimeType ?? 'image/jpeg'};base64,${r.assets[0].base64}`;
}

export async function shareFile(name: string, content: string | Uint8Array, mime: string) {
  const path = `${FileSystem.cacheDirectory}${name.replace(/[^\w.\-а-яА-ЯёЁ ]/g, '_')}`;
  const b64 = typeof content === 'string' ? utf8ToB64(content) : bytesToBase64(content);
  await FileSystem.writeAsStringAsync(path, b64, { encoding: FileSystem.EncodingType.Base64 });
  if (Platform.OS !== 'web' && (await Sharing.isAvailableAsync())) await Sharing.shareAsync(path, { mimeType: mime, dialogTitle: name });
  else Alert.alert('Сохранено', path);
}

export function confirm(title: string, msg: string, onOk: () => void, ok = 'Удалить') {
  Alert.alert(title, msg, [{ text: 'Отмена', style: 'cancel' }, { text: ok, style: 'destructive', onPress: onOk }]);
}
