import { router } from 'expo-router';

import { DemoLink, PlaceholderScreen } from '@/components/navigation/PlaceholderScreen';
import { Button, Card, StatusCard } from '@/components/ui';
import { useSession } from '@/lib/session';

export default function MoreScreen() {
  const { staffMode, setStaffMode, setRole } = useSession();

  return (
    <PlaceholderScreen
      title="More"
      icon="more"
      screens="screens 20–21 and 26–29"
      what="Monthly summary, shop settings and help">
      <Button label="Shop expenses" variant="secondary" icon="receipt" onPress={() => router.push('/expenses')} />
      <Button label="Who owes you" variant="secondary" icon="staff" onPress={() => router.push('/customers')} />
      <Card title="Try the app shell">
        <StatusCard
          tone="grey"
          icon="info"
          title="For testing only"
          message="These switches go away when real login is built."
        />
        <Button
          label={staffMode ? 'Turn staff mode off (4 tabs)' : 'Turn staff mode on (5 tabs)'}
          variant="secondary"
          onPress={() => setStaffMode(!staffMode)}
        />
        <Button label="Switch to salesperson view" variant="secondary" icon="staff" onPress={() => setRole('salesperson')} />
        <DemoLink />
      </Card>
    </PlaceholderScreen>
  );
}
