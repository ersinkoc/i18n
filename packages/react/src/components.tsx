import type {
  ExtractTranslationKeys,
  ExtractTranslationParams,
  Messages,
  TranslationParams,
} from '@oxog/i18n';
import React from 'react';
import type { JSX } from 'react';
import { isDevelopment } from './env';
import { useTranslation } from './hooks';

/** HTML attributes forwarded to the rendered element (`title`, `role`, `aria-*`, ...). */
type ForwardedAttributes = Omit<React.HTMLAttributes<HTMLElement>, 'id' | 'children' | 'className'>;

export interface TProps<
  TMessages extends object = Messages,
  TKey extends ExtractTranslationKeys<TMessages> = ExtractTranslationKeys<TMessages>,
> extends ForwardedAttributes {
  id: TKey;
  values?: ExtractTranslationParams<TMessages, TKey>;
  as?: keyof JSX.IntrinsicElements;
  className?: string;
}

export function T<
  TMessages extends object = Messages,
  TKey extends ExtractTranslationKeys<TMessages> = ExtractTranslationKeys<TMessages>,
>({ id, values, as: tag = 'span', className, ...props }: TProps<TMessages, TKey>) {
  const Component = tag as React.ElementType;
  const { t } = useTranslation<TMessages>();

  if (!id) {
    if (isDevelopment()) {
      console.error('[i18n] T component requires an id prop');
    }
    return null;
  }

  try {
    const translate = t as unknown as (key: string, params?: TranslationParams) => string;
    const translatedText = values ? translate(id, values as TranslationParams) : translate(id);

    return (
      <Component {...props} className={className}>
        {translatedText}
      </Component>
    );
  } catch (error) {
    if (isDevelopment()) {
      console.error('[i18n] T component translation error:', error);
    }
    return (
      <Component {...props} className={className}>
        {String(id)}
      </Component>
    );
  }
}

export interface TransProps<
  TMessages extends object = Messages,
  TKey extends ExtractTranslationKeys<TMessages> = ExtractTranslationKeys<TMessages>,
> extends ForwardedAttributes {
  id: TKey;
  values?: ExtractTranslationParams<TMessages, TKey>;
  components?: Record<string, React.ReactElement>;
  as?: keyof JSX.IntrinsicElements;
  className?: string;
}

export function Trans<
  TMessages extends object = Messages,
  TKey extends ExtractTranslationKeys<TMessages> = ExtractTranslationKeys<TMessages>,
>({
  id,
  values,
  components = {},
  as: tag = 'span',
  className,
  ...props
}: TransProps<TMessages, TKey>) {
  const Component = tag as React.ElementType;
  const { t } = useTranslation<TMessages>();

  // Interpolated values must stay plain text: a value such as "<0>admin</0>" must not be
  // turned into one of the developer-supplied components. Hide "<" in string values
  // behind a private-use character while parsing and restore it in text nodes.
  const protectedValues = values ? protectValues(values as Record<string, unknown>) : undefined;
  const translate = t as unknown as (key: string, params?: TranslationParams) => string;
  const translation = protectedValues
    ? translate(id, protectedValues as TranslationParams)
    : translate(id);

  // Parse the translation and replace component placeholders
  function parseTranslation(text: string, depth: number = 0): React.ReactNode[] {
    const MAX_DEPTH = 10; // Prevent stack overflow from malicious or malformed translations

    if (depth > MAX_DEPTH) {
      if (isDevelopment()) {
        console.error('[i18n] Max nesting depth exceeded in Trans component');
      }
      return [text];
    }

    const result: React.ReactNode[] = [];
    let lastIndex = 0;

    // Find all component tags
    const regex = /<([A-Za-z0-9_]+)>([\s\S]*?)<\/\1>/g;
    let match;

    while ((match = regex.exec(text)) !== null) {
      const [fullMatch, componentIndex, innerContent] = match;
      const startIndex = match.index;

      // Add text before the component
      if (startIndex > lastIndex) {
        result.push(restoreText(text.slice(lastIndex, startIndex)));
      }

      // Process the component (renamed to avoid shadowing)
      const ChildComponent = Object.prototype.hasOwnProperty.call(components, componentIndex)
        ? components[componentIndex]
        : undefined;
      if (React.isValidElement(ChildComponent)) {
        // Recursively parse inner content for nested components with depth tracking
        const children = parseTranslation(innerContent, depth + 1);
        result.push(
          React.cloneElement(
            ChildComponent,
            { key: `component-${componentIndex}-${startIndex}` },
            children.length === 1 && typeof children[0] === 'string' ? children[0] : children
          )
        );
      } else {
        // If component not found, keep the original text
        result.push(restoreText(fullMatch));
      }

      lastIndex = startIndex + fullMatch.length;
    }

    // Add any remaining text
    if (lastIndex < text.length) {
      result.push(restoreText(text.slice(lastIndex)));
    }

    return result;
  }

  const elements = parseTranslation(translation);

  return (
    <Component {...props} className={className}>
      {elements}
    </Component>
  );
}

const LT_PLACEHOLDER = '\uE000';

function protectValues(values: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const key of Object.keys(values)) {
    const value = values[key];
    result[key] = typeof value === 'string' ? value.split('<').join(LT_PLACEHOLDER) : value;
  }
  return result;
}

function restoreText(text: string): string {
  return text.split(LT_PLACEHOLDER).join('<');
}

export interface NumberFormatProps extends ForwardedAttributes {
  value: number;
  format?: string;
  as?: keyof JSX.IntrinsicElements;
  className?: string;
}

export function NumberFormat({
  value,
  format,
  as: tag = 'span',
  className,
  ...props
}: NumberFormatProps) {
  const Component = tag as React.ElementType;
  const { formatNumber } = useTranslation();

  if (typeof value !== 'number' || isNaN(value)) {
    if (isDevelopment()) {
      console.error('[i18n] NumberFormat component requires a valid number');
    }
    return (
      <Component {...props} className={className}>
        {String(value)}
      </Component>
    );
  }

  try {
    return (
      <Component {...props} className={className}>
        {formatNumber(value, format)}
      </Component>
    );
  } catch (error) {
    if (isDevelopment()) {
      console.error('[i18n] NumberFormat component error:', error);
    }
    return (
      <Component {...props} className={className}>
        {String(value)}
      </Component>
    );
  }
}

export interface DateFormatProps extends ForwardedAttributes {
  value: Date | string | number;
  format?: string;
  as?: keyof JSX.IntrinsicElements;
  className?: string;
}

// BUG-031 FIX: Helper function to convert string|number to Date
function toDate(value: Date | string | number): Date | null {
  if (value instanceof Date) {
    return isNaN(value.getTime()) ? null : value;
  }
  if (typeof value === 'number') {
    const date = new Date(value);
    return isNaN(date.getTime()) ? null : date;
  }
  if (typeof value === 'string') {
    const date = new Date(value);
    return isNaN(date.getTime()) ? null : date;
  }
  return null;
}

export function DateFormat({
  value,
  format,
  as: tag = 'span',
  className,
  ...props
}: DateFormatProps) {
  const Component = tag as React.ElementType;
  const { formatDate } = useTranslation();

  // BUG-031 FIX: Convert string|number to Date before validation
  const dateValue = toDate(value);

  if (!dateValue) {
    if (isDevelopment()) {
      console.error('[i18n] DateFormat component requires a valid Date, timestamp, or date string');
    }
    return (
      <Component {...props} className={className}>
        {String(value)}
      </Component>
    );
  }

  try {
    return (
      <Component {...props} className={className}>
        {formatDate(dateValue, format)}
      </Component>
    );
  } catch (error) {
    if (isDevelopment()) {
      console.error('[i18n] DateFormat component error:', error);
    }
    return (
      <Component {...props} className={className}>
        {dateValue.toLocaleDateString()}
      </Component>
    );
  }
}

export interface RelativeTimeProps extends ForwardedAttributes {
  value: Date | string | number;
  baseDate?: Date | string | number;
  as?: keyof JSX.IntrinsicElements;
  className?: string;
}

export function RelativeTime({
  value,
  baseDate,
  as: tag = 'span',
  className,
  ...props
}: RelativeTimeProps) {
  const Component = tag as React.ElementType;
  const { formatRelativeTime } = useTranslation();

  // BUG-032 FIX: Convert string|number to Date before validation
  const dateValue = toDate(value);

  if (!dateValue) {
    if (isDevelopment()) {
      console.error(
        '[i18n] RelativeTime component requires a valid Date, timestamp, or date string for value'
      );
    }
    return (
      <Component {...props} className={className}>
        {String(value)}
      </Component>
    );
  }

  // BUG-032 FIX: Also convert baseDate if provided
  let baseDateValue: Date | undefined;
  if (baseDate !== undefined) {
    baseDateValue = toDate(baseDate) ?? undefined;
    if (!baseDateValue) {
      if (isDevelopment()) {
        console.error(
          '[i18n] RelativeTime component requires a valid Date, timestamp, or date string for baseDate'
        );
      }
      return (
        <Component {...props} className={className}>
          {String(value)}
        </Component>
      );
    }
  }

  try {
    return (
      <Component {...props} className={className}>
        {formatRelativeTime(dateValue, baseDateValue)}
      </Component>
    );
  } catch (error) {
    if (isDevelopment()) {
      console.error('[i18n] RelativeTime component error:', error);
    }
    return (
      <Component {...props} className={className}>
        {dateValue.toLocaleDateString()}
      </Component>
    );
  }
}
