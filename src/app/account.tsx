/**
 * Account: sign up or sign in so a runner's plan, runs and progress are kept
 * safe in the cloud and follow them to a new phone.
 */
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DEMO } from '@/demo/flag';
import { createAccount, signIn, signOut, supabase } from '@/lib/supabase';
import { deleteAccount } from '@/state/social';
import { useStore } from '@/state/store';
import { CloseButton, Sheet } from '@/ui/chrome';
import { Button, Card, Icon, Txt } from '@/ui/kit';
import { ErrorText, useAction } from '@/ui/social';
import { C, F, R, S } from '@/ui/theme';

export default function Account() {
  const { account, state, dispatch } = useStore();
  const [mode, setMode] = useState<'create' | 'signin'>(state.onboarded ? 'create' : 'signin');
  const [email, setEmail] = useState(DEMO ? 'demo@example.com' : '');
  const [password, setPassword] = useState(DEMO ? 'demo-only' : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const deletion = useAction();
  useEffect(() => {
    if (account && state.onboarded && mode === 'signin') router.replace('/today');
  }, [account, state.onboarded, mode]);
  const back = () => (router.canGoBack() ? router.back() : router.replace(state.onboarded ? '/profile' : '/onboarding'));
  const valid = /.+@.+\..+/.test(email.trim()) && password.length >= 8;

  const submit = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (mode === 'create') {
        const { needsConfirm } = await createAccount(email.trim(), password);
        setNotice(DEMO ? 'Your demo account is ready. No email was sent.' : needsConfirm ? 'Check your inbox to confirm your email. Your data is already saved to this account.' : 'Account created. Your data is backed up.');
      } else {
        await signIn(email.trim(), password);
        setNotice('Signed in. Loading your data…');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ width: '100%', maxWidth: 560, alignSelf: 'center', padding: S.lg, paddingBottom: 80 }} keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
            <CloseButton icon="arrow-back" onPress={back} />
            <Txt v="h1">Your account</Txt>
          </View>
          {DEMO && (
            <Card color={C.warnTint} border={C.warnTint} style={{ marginTop: S.lg }}>
              <Txt v="small" color={C.ink}>This is a demo of the account page. There’s no real account, nothing is backed up online and no email is sent.</Txt>
            </Card>
          )}

          {!supabase ? (
            <Card style={{ marginTop: S.xl }}>
              <Txt v="body">Accounts aren’t enabled on this build. Your runs and plan are saved on this device only.</Txt>
            </Card>
          ) : account ? (
            <Card style={{ marginTop: S.xl, gap: S.md }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
                <Icon name="checkmark-circle" size={28} color={C.success} />
                <View style={{ flex: 1 }}>
                  <Txt v="h3">Signed in</Txt>
                  <Txt v="small" color={C.inkSoft}>{account}</Txt>
                </View>
              </View>
              <Txt v="small" color={C.inkSoft}>{DEMO ? 'With a real account, your plan, runs and progress are backed up.' : 'Your plan, runs and progress are backed up.'} Sign in with the same email on a new phone to pick up where you left off.</Txt>
              <Button title="Sign out" icon="log-out" variant="outline" color={C.danger} onPress={async () => { await signOut(); router.replace('/onboarding'); }} />
              <Button title="Delete my account" icon="trash-outline" variant="ghost" color={C.danger} onPress={() => setDeleting(true)} />
            </Card>
          ) : (
            <>
              <Txt v="body" color={C.inkSoft} style={{ marginTop: S.sm }}>
                {mode === 'create'
                  ? 'Keep your runs, plan and streak safe. Everything you have so far moves into your account.'
                  : 'Welcome back. Signing in loads your saved plan and runs onto this phone.'}
              </Txt>
              <View style={{ flexDirection: 'row', backgroundColor: C.line, borderRadius: R.md, padding: 4, marginTop: S.lg }}>
                {(['create', 'signin'] as const).map((m) => (
                  <View key={m} style={{ flex: 1 }}>
                    <Button variant="ghost" title={m === 'create' ? 'Create account' : 'Sign in'} color={mode === m ? C.ink : C.muted} onPress={() => { setMode(m); setError(null); setNotice(null); }} style={{ backgroundColor: mode === m ? '#fff' : 'transparent', borderRadius: R.chip }} />
                  </View>
                ))}
              </View>
              <View style={{ gap: S.md, marginTop: S.lg }}>
                <Field value={email} onChange={setEmail} placeholder="Email" locked={DEMO} keyboard="email-address" />
                <Field value={password} onChange={setPassword} placeholder="Password (8+ characters)" locked={DEMO} secure />
                {error && <Txt v="small" color={C.danger} style={{ fontFamily: F.bold }}>{error}</Txt>}
                {notice && <Txt v="small" color={C.successDark} style={{ fontFamily: F.bold }}>{notice}</Txt>}
                <Button title={busy ? 'One moment…' : mode === 'create' ? 'Create account' : 'Sign in'} disabled={!valid || busy} color={C.success} onPress={submit} />
                {mode === 'signin' && state.onboarded && (
                  <Txt v="tiny" color={C.muted} center>Signing in replaces what’s on this phone with your account’s saved data.</Txt>
                )}
              </View>
            </>
          )}
        </ScrollView>
        <Sheet visible={deleting} onClose={() => { if (!deletion.busy) setDeleting(false); }} title="Delete your account?">
          <View style={{ gap: S.md }}>
            <Txt v="body" color={C.inkSoft}>This permanently removes your account, your backed-up runs and plan, and your social profile. It also clears your progress on this device.</Txt>
            <ErrorText>{deletion.error}</ErrorText>
            <Button title={deletion.busy ? 'Deleting…' : 'Permanently delete'} icon="trash" color={C.danger} disabled={deletion.busy} onPress={() => deletion.run(async () => {
              await deleteAccount();
              dispatch({ type: 'reset' });
              setDeleting(false);
              router.replace('/onboarding');
            })} />
          </View>
        </Sheet>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Field({ value, onChange, placeholder, secure, keyboard, locked }: { locked?: boolean; value: string; onChange: (v: string) => void; placeholder: string; secure?: boolean; keyboard?: 'email-address' }) {
  return (
    <TextInput
      value={value}
      editable={!locked}
      onChangeText={onChange}
      placeholder={placeholder}
      placeholderTextColor={C.muted}
      secureTextEntry={secure}
      keyboardType={keyboard}
      autoCapitalize="none"
      autoCorrect={false}
      style={{ fontFamily: F.bold, fontSize: 17, color: C.ink, backgroundColor: '#fff', borderWidth: 2, borderBottomWidth: 4, borderColor: C.line, borderRadius: R.lg, padding: S.lg }}
    />
  );
}
