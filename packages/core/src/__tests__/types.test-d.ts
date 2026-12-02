// Compile-time tests (checked by `tsc -p tsconfig.test.json`, not executed).
// They failed to compile on 0.1.2: nested catalogs and plain interfaces were rejected.
import { createI18n } from '../core';
import type { Messages, TranslationKey } from '../types';

// Root README: nested messages and plural groups, inferred catalog type.
const inferred = createI18n({
  locale: 'en',
  messages: {
    en: {
      greeting: 'Hello {{name}}!',
      items: { count: { zero: 'No items', one: 'One item', other: '{{count}} items' } },
    },
  },
});
inferred.t('greeting', { name: 'World' });
inferred.t('items.count', { count: 0 });
inferred.t('items.count.one');
// @ts-expect-error unknown keys are rejected
inferred.t('items.missing');

// A plain interface (no index signature) as the schema.
interface AppMessages {
  greeting: string;
  farewell: string;
}
const fromInterface = createI18n<AppMessages>({
  locale: 'en',
  messages: { en: { greeting: 'Hi {{name}}', farewell: 'Bye' } },
});
fromInterface.t('farewell');
fromInterface.hasTranslation('greeting');
fromInterface.addMessages('de', { farewell: 'Tschüss' });

// Core README "TypeScript Support": nested schema with dotted keys.
type MessageSchema = {
  greeting: string;
  user: { profile: { title: string; description: string } };
};
const nested = createI18n<MessageSchema>({
  locale: 'en',
  messages: {
    en: {
      greeting: 'Hello!',
      user: { profile: { title: 'Profile', description: 'User profile page' } },
    },
  },
});
nested.t('greeting');
nested.t('user.profile.title');
nested.addMessages('en', { user: { profile: { title: 'Profil' } } });
// @ts-expect-error invalid key must be rejected
nested.t('invalid.key');

// Literal catalogs type their parameters.
const literal = createI18n({
  locale: 'en',
  messages: { en: { welcome: 'Welcome {{name}}, you have {{count:number}} messages' } as const },
});
literal.t('welcome', { name: 'Ada', count: 3 });
// @ts-expect-error required parameters are checked
literal.t('welcome');

// Untyped catalogs accept any key.
const untyped = createI18n<Messages>({ locale: 'en', messages: { en: {} } });
untyped.t('anything.at.all', { count: 1 });

type Keys = TranslationKey<MessageSchema>;
const key: Keys = 'user.profile.description';
export { key };
