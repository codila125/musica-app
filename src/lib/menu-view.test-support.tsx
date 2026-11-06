import { Children, isValidElement, type ReactElement, type ReactNode, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { mockModuleForFile } from '@/lib/mock-module.test-support';

type MenuAction = {
  readonly id?: string;
  readonly title: string;
  readonly attributes?: { readonly disabled?: boolean };
};

type MenuViewProps = {
  readonly actions: readonly MenuAction[];
  readonly children?: ReactNode;
  readonly onPressAction?: (event: { readonly nativeEvent: { readonly event: string } }) => void;
};

/** A DOM stand-in for the native menu: pressing the trigger lists each action as a button. */
function FakeMenuView({ actions, children, onPressAction }: MenuViewProps): ReactElement {
  const [isOpen, setIsOpen] = useState(false);
  const trigger = Children.only(children);
  const isInteractiveTrigger = isValidElement(trigger) && trigger.type === Pressable;

  return (
    <View>
      <Pressable onPress={() => !isInteractiveTrigger && setIsOpen(true)}>{trigger}</Pressable>
      {isOpen
        ? actions.map((action) => (
            <Pressable
              key={action.id ?? action.title}
              disabled={action.attributes?.disabled}
              onPress={() => onPressAction?.({ nativeEvent: { event: action.id ?? action.title } })}
            >
              <Text>{action.title}</Text>
            </Pressable>
          ))
        : null}
    </View>
  );
}

/** Replaces the native `MenuView` with `FakeMenuView` for the calling test file. */
export function mockMenuView(): Promise<void> {
  return mockModuleForFile('@expo/ui/community/menu', () => ({ MenuView: FakeMenuView }));
}
