import { afterEach, describe, expect, it, vi } from 'vitest';

const replies = vi.hoisted(() => [] as string[]);

vi.mock('readline', () => ({
  createInterface: () => ({
    question: (_prompt: string, callback: (answer: string) => void) =>
      callback(replies.shift() ?? ''),
    close: vi.fn(),
  }),
}));

const { createPrompts } = await import('../utils/prompts.js');

afterEach(() => {
  vi.restoreAllMocks();
  replies.length = 0;
});

describe('prompts', () => {
  it('reads text with defaults, validation retries and formatting', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const prompts = createPrompts();
    replies.push('');
    expect(await prompts.text({ message: 'Name', initial: 'en' })).toBe('en');
    replies.push('bad', 'good');
    expect(
      await prompts.text({
        message: 'Name',
        validate: v => v === 'good' || 'nope',
        format: v => v.toUpperCase(),
      })
    ).toBe('GOOD');
    replies.push('en, tr ,,de');
    expect(await prompts.list({ message: 'Locales' })).toEqual(['en', 'tr', 'de']);
    prompts.close();
  });

  it('confirms with defaults, yes/no and retries', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const prompts = createPrompts();
    replies.push('');
    expect(await prompts.confirm({ message: 'Ok?', initial: true })).toBe(true);
    replies.push('maybe', 'n');
    expect(await prompts.confirm({ message: 'Ok?', initial: true })).toBe(false);
    replies.push('yes');
    expect(await prompts.confirm({ message: 'Ok?', initial: false })).toBe(true);
  });

  it('selects by number when stdin is not a TTY', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const prompts = createPrompts();
    const choices = [
      { title: 'React', value: 'react' },
      { title: 'Vue', value: 'vue', description: 'SFC' },
    ];
    replies.push('2');
    expect(await prompts.select({ message: 'Framework', choices })).toBe('vue');
    replies.push('');
    expect(await prompts.select({ message: 'Framework', choices })).toBe('react');
  });
});
