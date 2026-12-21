import { Redirect } from 'expo-router';

import { useStore } from '@/state/store';

/** Entry: new runners go through onboarding, everyone else lands on Today. */
export default function Index() {
  const { state } = useStore();
  return <Redirect href={state.onboarded ? '/today' : '/onboarding'} />;
}
