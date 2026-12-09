import { useLocalSearchParams } from 'expo-router';
import LedgerScreen from '../../src/screens/LedgerScreen';

/**
 * /accounts/:id: the ledger for one account. The route only turns the URL
 * into a prop; LedgerScreen owns everything on screen, so its tests need
 * no router. Registered in _layout.tsx inside the signed-in-and-unlocked
 * guard: signing out or locking takes this screen away too.
 */
export default function AccountLedgerRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  if (typeof id !== 'string' || id === '') return null;
  return <LedgerScreen accountId={id} />;
}
