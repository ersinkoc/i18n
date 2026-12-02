import type { I18nInstance, Messages } from '@oxog/i18n';
import React, { createContext, useContext, useMemo, useSyncExternalStore } from 'react';
import { isDevelopment } from './env';

export interface I18nContextValue<TMessages extends object = Messages> {
  i18n: I18nInstance<TMessages>;
}

// The context is shared by every catalog type; hooks narrow it with their type parameter.
export const I18nContext = createContext<I18nContextValue<object> | null>(null);

export interface I18nProviderProps<TMessages extends object = Messages> {
  i18n: I18nInstance<TMessages>;
  children: React.ReactNode;
}

export function I18nProvider<TMessages extends object = Messages>({
  i18n,
  children,
}: I18nProviderProps<TMessages>) {
  if (!i18n) {
    throw new Error('[i18n] I18nProvider requires a valid i18n instance');
  }

  const value = useMemo(() => ({ i18n }) as unknown as I18nContextValue<object>, [i18n]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18nContext<TMessages extends object = Messages>(): I18nContextValue<TMessages> {
  const context = useContext(I18nContext);
  if (!context || !context.i18n) {
    throw new Error(
      '[i18n] useI18nContext must be used within an I18nProvider with a valid i18n instance'
    );
  }
  return context as unknown as I18nContextValue<TMessages>;
}

/**
 * Subscribes to the instance and returns a snapshot that changes whenever the visible
 * translations change: on locale switches and, for instances that expose `revision`
 * (all `createI18n` instances), when messages are added for the active locale.
 * @internal
 */
export function useI18nSnapshot<TMessages extends object = Messages>(): {
  i18n: I18nInstance<TMessages>;
  snapshot: string;
} {
  const { i18n } = useI18nContext<TMessages>();

  const subscribe = React.useCallback(
    (callback: () => void) => {
      if (typeof i18n.subscribe !== 'function') {
        if (isDevelopment()) {
          console.error(
            '[i18n] i18n instance missing subscribe method - reactivity will not work properly'
          );
        }
        return () => {};
      }
      return i18n.subscribe(callback);
    },
    [i18n]
  );
  const getSnapshot = () => `${i18n.locale || 'en'}\u0000${i18n.revision ?? 0}`;

  // useSyncExternalStore keeps concurrent rendering, StrictMode and SSR hydration
  // consistent: the server snapshot is the instance's current state.
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  React.useDebugValue(i18n.locale);

  return { i18n, snapshot };
}

export function useI18n<TMessages extends object = Messages>(): I18nInstance<TMessages> {
  return useI18nSnapshot<TMessages>().i18n;
}
