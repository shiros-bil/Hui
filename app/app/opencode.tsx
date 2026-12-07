import { useEffect } from 'react';
import { router } from 'expo-router';
import { useStore } from '../src/state/store';
import { newProvider } from '../src/core/providers';

/** OpenCode Go now lives inside AI providers: open its provider (create one if missing). */
export default function OpenCodeRedirect() {
  useEffect(() => {
    const st = useStore.getState();
    let p = st.providers.find((x) => x.kind === 'opencode-go');
    if (!p) { p = newProvider('opencode-go'); st.upsert('providers', p); }
    router.replace(`/provider/${p.id}`);
  }, []);
  return null;
}
