import type { I18nPlugin, TranslationParams } from '../types';
import { guardBraces } from '../utils';

type ChoiceKind = 'plural' | 'select' | 'selectordinal';
type Part =
  | string
  | { kind: 'value'; name: string; source: string }
  | { kind: 'number' }
  | {
      kind: ChoiceKind;
      name: string;
      source: string;
      choices: Map<string, Part[]>;
      offset: number;
    };

class InvalidPattern extends Error {}

class MessageParser {
  private cursor = 0;

  constructor(private readonly source: string) {}

  parse(): Part[] {
    return this.message(0, false).parts;
  }

  private take(pattern: RegExp): string | undefined {
    pattern.lastIndex = this.cursor;
    const token = pattern.exec(this.source)?.[0];
    if (token !== undefined) this.cursor += token.length;
    return token;
  }

  private expect(pattern: RegExp): string {
    const token = this.take(pattern);
    if (token === undefined) throw new InvalidPattern();
    return token;
  }

  private space(): void {
    this.take(/\s+/y);
  }

  private number(): number {
    const number = Number(this.expect(/[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/y));
    if (!Number.isFinite(number)) throw new InvalidPattern();
    return number;
  }

  private quote(): string {
    let literal = '';
    this.cursor++;
    while (this.cursor < this.source.length) {
      const current = this.source.charAt(this.cursor++);
      if (current === "'" && !this.take(/'/y)) break;
      literal += current;
    }
    return literal;
  }

  private message(depth: number, pound: boolean): { parts: Part[]; closed: boolean } {
    if (depth > 64) throw new InvalidPattern();
    const parts: Part[] = [];
    let literal = '';
    function flush() {
      if (literal) parts.push(literal);
      literal = '';
    }
    while (this.cursor < this.source.length) {
      const current = this.source.charAt(this.cursor);
      if (current === '}') {
        if (depth === 0) throw new InvalidPattern();
        this.cursor++;
        flush();
        return { parts, closed: true };
      }
      if (current === '{') {
        const legacy = this.take(/\{\{[^{}]*\}\}/y);
        if (legacy !== undefined) literal += legacy;
        else {
          flush();
          parts.push(this.argument(depth));
        }
      } else if (current === "'" && this.take(/''/y)) {
        literal += "'";
      } else if (
        current === "'" &&
        (['{', '}'].includes(this.source.charAt(this.cursor + 1)) ||
          (pound && this.source.charAt(this.cursor + 1) === '#'))
      ) {
        literal += this.quote();
      } else {
        this.cursor++;
        if (current === '#' && pound) {
          flush();
          parts.push({ kind: 'number' });
        } else literal += current;
      }
    }
    flush();
    return { parts, closed: false };
  }

  private argument(depth: number): Part {
    const start = this.cursor++;
    this.space();
    const name = this.expect(/[\p{ID_Continue}]+/uy);
    this.space();
    if (this.take(/\}/y))
      return { kind: 'value', name, source: this.source.slice(start, this.cursor) };
    this.expect(/,/y);
    this.space();
    const kind = this.expect(/selectordinal|plural|select/y) as ChoiceKind; // The scanner accepts only these three literals.
    this.space();
    this.expect(/,/y);
    this.space();
    const offset = kind !== 'select' && this.take(/offset\s*:\s*/y) ? this.number() : 0;
    this.space();
    const choices = new Map<string, Part[]>();
    while (!this.take(/\}/y)) {
      const selector =
        kind !== 'select' && this.take(/=/y)
          ? '=' + this.number()
          : this.expect(/[\p{ID_Continue}]+/uy);
      this.space();
      this.expect(/\{/y);
      const option = this.message(depth + 1, kind !== 'select');
      if (!option.closed) throw new InvalidPattern();
      if (!choices.has(selector)) choices.set(selector, option.parts);
      this.space();
    }
    if (!choices.has('other')) throw new InvalidPattern();
    return { kind, name, choices, offset, source: this.source.slice(start, this.cursor) };
  }
}

function language(locale: string): string {
  try {
    return Intl.getCanonicalLocales(locale.replace(/_/g, '-'))[0] ?? 'en';
  } catch {
    return 'en';
  }
}

function format(parts: Part[], params: TranslationParams, locale: string): string {
  const intlLocale = language(locale);
  const numberOptions = { maximumSignificantDigits: 21 };
  let cardinal: Intl.PluralRules | undefined;
  let ordinal: Intl.PluralRules | undefined;
  let numbers: Intl.NumberFormat | undefined;

  function render(message: Part[], pound?: number): string {
    return message
      .map(part => {
        if (typeof part === 'string') return part;
        if (part.kind === 'number') {
          return pound === undefined
            ? '#'
            : (numbers ??= new Intl.NumberFormat(intlLocale, numberOptions)).format(pound);
        }
        if (!Object.hasOwn(params, part.name)) return part.source;
        const value = params[part.name];
        // Guarded: interpolation must not read placeholders inside a parameter value
        if (part.kind === 'value') return guardBraces(String(value));
        if (part.kind === 'select') {
          const selection = part.choices.get(String(value)) ?? part.choices.get('other');
          return selection ? render(selection) : part.source;
        }
        if (typeof value !== 'number' || !Number.isFinite(value)) return part.source;
        const adjusted = value - part.offset;
        if (!Number.isFinite(adjusted)) return part.source;
        const exact = part.choices.get('=' + value);
        if (exact) return render(exact, adjusted);
        const rules =
          part.kind === 'plural'
            ? (cardinal ??= new Intl.PluralRules(intlLocale, numberOptions))
            : (ordinal ??= new Intl.PluralRules(intlLocale, { ...numberOptions, type: 'ordinal' }));
        const selection = part.choices.get(rules.select(adjusted)) ?? part.choices.get('other');
        return selection ? render(selection, adjusted) : part.source;
      })
      .join('');
  }

  return render(parts);
}

export function createICUPlugin(): I18nPlugin {
  return {
    name: 'icu',
    transform: (_key, value, params, locale, messageLocale) => {
      if (!/[{']/.test(value)) return value;
      try {
        return format(new MessageParser(value).parse(), params, messageLocale ?? locale);
      } catch (error) {
        if (error instanceof InvalidPattern) return value;
        throw error;
      }
    },
  };
}
