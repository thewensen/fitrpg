import { Stack, router, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useGame } from '../store';
import { C } from '../ui';

export default function RootLayout() {
  const [hydrated, setHydrated] = useState(useGame.persist.hasHydrated());
  const hasProfile = useGame((s) => s.profile !== null);
  const segments = useSegments();

  useEffect(() => useGame.persist.onFinishHydration(() => setHydrated(true)), []);

  useEffect(() => {
    if (!hydrated) return;
    const onOnboarding = segments[0] === 'onboarding';
    if (!hasProfile && !onOnboarding) router.replace('/onboarding');
    if (hasProfile && onOnboarding) router.replace('/');
  }, [hydrated, hasProfile, segments]);

  if (!hydrated) return <View style={{ flex: 1, backgroundColor: C.bg }} />;

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="pick" options={{ presentation: 'modal' }} />
        <Stack.Screen name="progress/[id]" />
      </Stack>
    </SafeAreaProvider>
  );
}
