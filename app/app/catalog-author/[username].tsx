import React from 'react';
import { Stack, useLocalSearchParams } from 'expo-router';
import Catalog from '../(tabs)/chub';

export default function AuthorProfile() {
  const { username } = useLocalSearchParams<{ username: string }>();
  return <><Stack.Screen options={{ title: username || 'Автор' }} /><Catalog authorUsername={username} /></>;
}
