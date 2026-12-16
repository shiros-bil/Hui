import React, { useEffect, useState } from 'react';
import { Image } from 'expo-image';
import type { Lorebook } from '../core/types';
import { CHUB_API, CHUB_AVATARS, chubPath, fetchAsDataUri } from '../core/chub';
import { APP_USER_AGENT } from '../core/providers';
import { appFetch } from '../state/engine';
import { useStore } from '../state/store';
import { Avatar, useTheme } from './kit';

/** Keep a local cover; recover older imports whose metadata image no longer loads. */
export function LorebookAvatar({ book, size = 64 }: { book: Lorebook; size?: number }) {
  const { c } = useTheme();
  const [uri, setUri] = useState(book.cover);
  const [failed, setFailed] = useState(false);
  useEffect(() => { setUri(book.cover); setFailed(false); }, [book.id, book.cover]);
  useEffect(() => {
    if ((!failed && uri) || !book.source?.startsWith('chub:')) return;
    let alive = true;
    const source = book.source;
    const path = chubPath(source.slice(5));
    (async () => {
      const candidates: string[] = [];
      try {
        const response = await appFetch(`${CHUB_API}/api/lorebooks/${path}?full=true`, { headers: { 'User-Agent': APP_USER_AGENT } });
        if (response.ok) {
          const raw = await response.json();
          const node = raw?.node ?? raw?.data?.node ?? raw?.data ?? raw;
          candidates.push(node?.avatar_url, node?.max_res_url);
        }
      } catch { /* Try the catalog's public avatar URL as well. */ }
      candidates.push(`${CHUB_AVATARS}/${path}/avatar.webp`);
      for (const candidate of candidates.filter(Boolean)) {
        const local = await fetchAsDataUri(candidate, appFetch);
        if (!alive) return;
        if (!local?.startsWith('data:image/')) continue;
        setUri(local); setFailed(false);
        const current = useStore.getState().lorebooks.find(b => b.id === book.id);
        if (current && current.source === source && current.cover === book.cover) useStore.getState().upsert('lorebooks', { ...current, cover: local });
        return;
      }
    })();
    return () => { alive = false; };
  }, [book.id, book.cover, book.source, failed, uri]);
  if (!uri || failed) return <Avatar name={book.name || 'Лорбук'} size={size} />;
  return <Image source={{ uri }} onError={() => setFailed(true)} contentFit="cover" style={{ width: size, height: size, borderRadius: size / 2.6, backgroundColor: c.card2 }} />;
}
