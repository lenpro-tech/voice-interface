import { clean } from "./text.js";

export type Command = {
  phrases: string[];
  argument?: boolean;
  run: (argument: string) => void | Promise<void>;
};

/** Dispatch completed transcripts from any recognizer, or from text input. */
export function createVoice(
  commands: Command[],
  options: { waitMs?: number; onPrompt?: () => void } = {},
) {
  const aliases = new Map<string, Command>();
  for (const command of commands) {
    for (const phrase of command.phrases) {
      const key = clean(phrase);
      if (!key || aliases.has(key))
        throw Error("Empty or duplicate trigger: " + phrase);
      aliases.set(key, command);
    }
  }
  const phrases = [...aliases.keys()].sort((a, b) => b.length - a.length);
  let waiting: { command: Command; deadline: number } | undefined;
  return {
    reset() {
      waiting = undefined;
    },
    async dispatch(text: string) {
      const phrase = clean(text);
      if (!phrase) return false;
      const previous = waiting;
      waiting = undefined;
      const key = phrases.find(
        (key) =>
          phrase === key ||
          (aliases.get(key)?.argument && phrase.startsWith(key + " ")),
      );
      if (!key) {
        if (!previous || Date.now() > previous.deadline) return false;
        await previous.command.run(phrase);
        return true;
      }
      const command = aliases.get(key)!;
      const argument = phrase.slice(key.length).trim();
      if (command.argument && !argument) {
        waiting = { command, deadline: Date.now() + (options.waitMs ?? 4000) };
        options.onPrompt?.();
      } else await command.run(argument);
      return true;
    },
  };
}
