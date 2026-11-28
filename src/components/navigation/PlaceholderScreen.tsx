import { Link, type Href } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, EmptyState, type IconName } from '@/components/ui';

type Props = {
  title: string;
  icon: IconName;
  /** Which designed screens will live here, e.g. "Screens 9–14". */
  screens: string;
  what: string;
  /** Temporary dev controls shown under the empty state. */
  children?: React.ReactNode;
};

/** Stand-in for a tab until its real screens are built. Uses the shared empty-state pattern. */
export function PlaceholderScreen({ title, icon, screens, what, children }: Props) {
  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="flex-grow gap-6 px-gutter pb-8 pt-4">
        <Text accessibilityRole="header" className="font-display text-title text-ink">
          {title}
        </Text>
        <EmptyState icon={icon} title="Coming soon" message={`${what} (${screens}).`} />
        {children ? <View className="gap-3">{children}</View> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

/** Link to the component demo, for trying the design system from inside the shell. */
export function DemoLink({ href = '/components' as Href }: { href?: Href }) {
  return (
    <Link href={href} asChild>
      <Button label="Open component demo" variant="secondary" icon="info" />
    </Link>
  );
}
