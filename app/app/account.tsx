import React, { useEffect, useState } from 'react';
import { Alert, Pressable } from 'react-native';
import { Stack } from 'expo-router';
import { useStore } from '../src/state/store';
import { account, type Me } from '../src/state/account';
import { Avatar, Btn, Card, Field, H, Row, Screen, Segmented, T, useTheme } from '../src/ui/kit';
import { pickImageDataUri } from '../src/ui/files';

export default function Account() {
  const { c } = useTheme();
  const st = useStore();
  const [me, setMe] = useState<Me | null>(null);
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [name, setName] = useState('');
  const [token, setToken] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const wrap = async (fn: () => Promise<any>) => { setBusy(true); try { await fn(); } catch (e: any) { Alert.alert('Ошибка', e.message); } setBusy(false); };
  useEffect(() => { account.isLoggedIn().then((ok) => { if (ok) account.me().then(setMe).catch(() => {}); }); }, []);

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Аккаунт' }} />
      <Card><T size={13} color={c.sub}>Без аккаунта приложение полностью работает локально (гостевой режим). Аккаунт нужен для синхронизации между устройствами. API-ключи никогда не отправляются на сервер.</T></Card>
      <Field label="Адрес сервера AI RP Studio" value={st.settings.serverUrl} onChangeText={(v) => st.setSettings({ serverUrl: v.trim() })} autoCapitalize="none" keyboardType="url" placeholder="https://your-server.example" hint="Сервер из папки /server репозитория (Node.js + PostgreSQL)." />
      {me ? <>
        <H>Профиль</H>
        <Row>
          <Pressable onPress={() => wrap(async () => { const a = await pickImageDataUri(); if (a) setMe(await account.updateProfile({ avatar: a })); })}><Avatar uri={me.avatar ?? undefined} name={me.displayName} size={64} /></Pressable>
          <T bold style={{ flex: 1 }}>{me.displayName}{'\n'}<T size={12} color={c.sub}>{me.email}</T></T>
        </Row>
        <Field label="Отображаемое имя" value={name || me.displayName} onChangeText={setName} />
        <Btn small kind="ghost" title="Сохранить имя" onPress={() => wrap(async () => setMe(await account.updateProfile({ displayName: name })))} />
        <H>Синхронизация</H>
        <Btn icon="sync-outline" title="Синхронизировать (перенести локальные данные)" loading={busy} onPress={() => wrap(async () => Alert.alert('Готово', await account.sync()))} />
        <H>Смена пароля</H>
        <Field placeholder="Текущий пароль" secureTextEntry value={pw} onChangeText={setPw} />
        <Field placeholder="Новый пароль (мин. 8 символов)" secureTextEntry value={pw2} onChangeText={setPw2} />
        <Btn small kind="ghost" title="Сменить пароль" onPress={() => wrap(async () => { await account.changePassword(pw, pw2); setPw(''); setPw2(''); Alert.alert('Пароль изменён'); })} />
        <Row style={{ marginTop: 24 }}>
          <Btn kind="ghost" title="Выйти" onPress={() => wrap(async () => { await account.logout(); setMe(null); })} />
          <Btn kind="danger" title="Удалить аккаунт" onPress={() => Alert.prompt ? Alert.prompt('Удалить аккаунт', 'Введите пароль', (p) => wrap(async () => { await account.deleteAccount(p); setMe(null); }), 'secure-text') : wrap(async () => { if (!pw) throw new Error('Введите текущий пароль в поле «Текущий пароль»'); await account.deleteAccount(pw); setMe(null); })} />
        </Row>
      </> : <>
        <Segmented value={mode} onChange={setMode} options={[{ value: 'login', label: 'Вход' }, { value: 'register', label: 'Регистрация' }, { value: 'forgot', label: 'Восстановление' }]} />
        <Field placeholder="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
        {mode === 'register' && <Field placeholder="Имя" value={name} onChangeText={setName} />}
        {mode !== 'forgot' && <Field placeholder="Пароль (мин. 8 символов)" secureTextEntry value={pw} onChangeText={setPw} />}
        {mode === 'login' && <Btn title="Войти" loading={busy} onPress={() => wrap(async () => setMe(await account.login(email, pw)))} />}
        {mode === 'register' && <Btn title="Создать аккаунт" loading={busy} onPress={() => wrap(async () => { setMe(await account.register(email, pw, name || email.split('@')[0])); Alert.alert('Аккаунт создан', 'Нажмите «Синхронизировать», чтобы перенести локальные данные в аккаунт.'); })} />}
        {mode === 'forgot' && <>
          <Btn kind="ghost" title="Отправить код на почту" loading={busy} onPress={() => wrap(async () => { await account.forgot(email); Alert.alert('Если адрес зарегистрирован, письмо с кодом отправлено'); })} />
          <Field placeholder="Код из письма" value={token} onChangeText={setToken} autoCapitalize="none" />
          <Field placeholder="Новый пароль" secureTextEntry value={pw2} onChangeText={setPw2} />
          <Btn title="Сбросить пароль" loading={busy} onPress={() => wrap(async () => { await account.reset(token, pw2); setMode('login'); Alert.alert('Пароль изменён, войдите'); })} />
        </>}
      </>}
    </Screen>
  );
}
