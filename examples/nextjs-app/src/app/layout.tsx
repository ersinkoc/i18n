import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { cookies, headers } from 'next/headers';
import {
  defaultLocale,
  isValidLocale,
  loadMessages,
  localeCookie,
  matchAcceptLanguage,
  type Messages,
  type SupportedLocale,
} from '../lib/i18n';
import { Providers } from './providers';
import './globals.css';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'Next.js with @oxog/i18n',
  description: 'A complete example of internationalization in Next.js',
  keywords: 'nextjs, i18n, internationalization, typescript, zero-dependencies',
};

/** The saved locale, else the browser's preferred language, else the default. */
async function resolveLocale(): Promise<SupportedLocale> {
  const saved = (await cookies()).get(localeCookie)?.value;
  if (isValidLocale(saved)) return saved;
  return matchAcceptLanguage((await headers()).get('accept-language')) ?? defaultLocale;
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await resolveLocale();

  // Only plain data crosses the server/client boundary: the locale and its messages
  // (plus the fallback locale's, for keys a translation does not have yet).
  const messages: Partial<Record<SupportedLocale, Messages>> = {
    [defaultLocale]: await loadMessages(defaultLocale),
  };
  if (locale !== defaultLocale) {
    messages[locale] = await loadMessages(locale);
  }

  return (
    <html lang={locale}>
      <body className={inter.className}>
        <Providers locale={locale} messages={messages}>
          {children}
        </Providers>
      </body>
    </html>
  );
}
