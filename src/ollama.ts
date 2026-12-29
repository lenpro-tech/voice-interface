export function ollama(
  field: string,
  instructions: string,
  model = "qwen2.5:0.5b",
  url = "http://127.0.0.1:11434/api/generate",
) {
  return async (phrase: string, choices: Record<string, string[]>) => {
    if (!Object.hasOwn(choices, field)) return {};
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(20000),
      body: JSON.stringify({
        model,
        stream: false,
        options: { temperature: 0, num_predict: 40 },
        format: {
          type: "object",
          properties: {
            value: { type: "string", enum: [...choices[field], ""] },
          },
          required: ["value"],
          additionalProperties: false,
        },
        prompt:
          instructions +
          "\nВарианты: " +
          JSON.stringify(choices[field]) +
          "\nЗапрос: " +
          phrase,
      }),
    });
    if (!response.ok) throw Error("Ollama HTTP " + response.status);
    const result = JSON.parse((await response.json()).response);
    return result.value === "" ? {} : { [field]: result.value };
  };
}
