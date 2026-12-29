import { createContext, useContext, useId, useLayoutEffect, useMemo, useState } from 'react';
import { View } from 'react-native';

type SheetApi = { put: (id: string, sheet: React.ReactNode) => void; remove: (id: string) => void };

const SheetContext = createContext<SheetApi | null>(null);

/**
 * Where bottom sheets are drawn: over every screen, but in the app's own window. A React Native Modal opens a
 * second window on Android, and that one is never told about the keyboard, so the keyboard covered the sheet.
 */
export function SheetHost({ children }: { children: React.ReactNode }) {
  const [sheets, setSheets] = useState<ReadonlyMap<string, React.ReactNode>>(new Map());

  const api = useMemo<SheetApi>(
    () => ({
      put: (id, sheet) => setSheets((now) => new Map(now).set(id, sheet)),
      remove: (id) =>
        setSheets((now) => {
          if (!now.has(id)) return now;
          const next = new Map(now);
          next.delete(id);
          return next;
        }),
    }),
    [],
  );

  return (
    <SheetContext.Provider value={api}>
      <View className="flex-1">
        {/* While a sheet is open, screen readers stay in it. */}
        <View className="flex-1" aria-hidden={sheets.size > 0}>
          {children}
        </View>
        {[...sheets].map(([id, sheet]) => (
          <View key={id} className="absolute inset-0">
            {sheet}
          </View>
        ))}
      </View>
    </SheetContext.Provider>
  );
}

/** Draws `sheet` over the whole app while it is not null. */
export function useSheet(sheet: React.ReactNode | null) {
  const api = useContext(SheetContext);
  if (!api) throw new Error('Sheets must be used inside <SheetHost>');
  const id = useId();

  // Before paint, so typing in a sheet never lags a letter behind.
  useLayoutEffect(() => {
    if (sheet === null) api.remove(id);
    else api.put(id, sheet);
  }, [api, id, sheet]);
  useLayoutEffect(() => () => api.remove(id), [api, id]);
}
