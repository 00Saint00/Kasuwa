import { DemoLink, PlaceholderScreen } from '@/components/navigation/PlaceholderScreen';
import { Button, Card } from '@/components/ui';
import { useSession } from '@/lib/session';

export default function TodayScreen() {
  const { personName, setRole } = useSession();

  return (
    <PlaceholderScreen
      title={`Hi ${personName}`}
      icon="today"
      screens="screens 30 and 38–44"
      what="Your sales today and a big Record sale button">
      <Card title="Try the app shell">
        <Button label="Switch to owner view" variant="secondary" icon="home" onPress={() => setRole('owner')} />
        <DemoLink />
      </Card>
    </PlaceholderScreen>
  );
}
