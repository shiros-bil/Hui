import React from 'react';
import { Stack, useLocalSearchParams } from 'expo-router';
import Catalog from '../(tabs)/chub';

export default function AuthorProfile() {
  const { username, source, id } = useLocalSearchParams<{ username?: string; source?: string; id?: string }>();
  const janitorId = source === 'janitor' && id ? String(id) : undefined;
  const title = username ? String(username) : 'Автор';
  return <><Stack.Screen options={{ title }} /><Catalog authorUsername={janitorId ? undefined : username ? String(username) : undefined} janitorAuthorId={janitorId} /></>;
}
