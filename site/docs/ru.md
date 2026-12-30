# Голосовые команды для сайта

Voice Interface связывает фразы с функциями вашего приложения. Можно подключить свой источник текста, включить локальное распознавание tinyasr или добавить голосовые фильтры к таблице.

## Установка

Пакет ES-модулей с типами TypeScript доступен в npm. Выполните в проекте приложения:

```sh
npm install voice-interface
```

Архивы пакета доступны в [GitHub Releases](https://github.com/lenpro-tech/voice-interface/releases). Для локальной сборки выполните `npm ci` и `npm pack` в [репозитории](https://github.com/lenpro-tech/voice-interface), затем установите архив через `npm install ./voice-interface-0.1.2.tgz`.

## Команды сайта

```ts
import { createVoice } from "voice-interface";

const voice = createVoice([
  {
    phrases: ["открой избранное"],
    run: () => {
      location.assign("/favorites");
    },
  },
  {
    phrases: ["найди", "покажи"],
    argument: true,
    run: (query) => {
      console.log("Поиск", query);
    },
  },
]);

await voice.dispatch("Покажи двушки в центре");
```

По умолчанию команда должна совпадать со всей фразой. При `argument: true` триггер стоит в начале, а остальная часть передаётся обработчику. Если подходят несколько триггеров, выбирается самый длинный. Регистр, пунктуация и варианты е/ё нормализуются.

Отдельное «Покажи» открывает окно ожидания на четыре секунды. Настройте `waitMs` и `onPrompt` во втором аргументе `createVoice`. Чтобы прервать ожидание, вызовите `voice.reset()`. Для неизвестной фразы `dispatch` возвращает false. Передавайте только итоговый текст распознавания. Проверяйте права пользователя в обработчиках.

## Микрофон в браузере

В приложении выполните `npx voice-interface-assets public/asr`. Команда скачает runtime и модели с проверкой SHA-256. Раздавайте файлы по адресу `/asr/` на HTTPS или localhost. Браузеру нужен AudioWorklet. Запускайте запись по действию пользователя и останавливайте при уходе со страницы.

```ts
import { listen } from "voice-interface/browser";

let stop: (() => void) | undefined;
const start = document.querySelector<HTMLButtonElement>("#start")!;
start.onclick = () => {
  stop?.();
  stop = listen(
    (text) => {
      voice.dispatch(text).catch(console.error);
    },
    () => console.log("Слушаю"),
    (error) => console.error(error),
    { base: "/asr/", language: "ru" },
  );
};
document.querySelector<HTMLButtonElement>("#stop")!.onclick = () => {
  stop?.();
  voice.reset();
};
window.addEventListener("pagehide", () => stop?.());
```

## Голосовые фильтры

```ts
import { createVoice } from "voice-interface";
import { createTableCommands, vanilla } from "voice-interface/table";

const rows = [{ type: "Двушка" }, { type: "Студия" }];
const target = vanilla(rows, (visible) => console.log(visible));
const filters = createTableCommands(
  target,
  {
    type: {
      label: "Тип",
      values: { Двушка: ["двухкомнатная", "двушку"], Студия: ["студию"] },
    },
  },
  {
    ignore: ["квартира"],
    blocked: ["не", "без", "или"],
    triggers: {
      search: ["покажи", "найди"],
      reset: ["сбрось фильтры"],
      undo: ["отмени"],
      confirm: ["примени"],
      cancel: ["отмена"],
    },
  },
);
const voice = createVoice([
  ...filters.commands,
  {
    phrases: ["помощь"],
    run: () => console.log("Покажи двушку"),
  },
]);
await voice.dispatch("Покажи двухкомнатную квартиру");
```

Поиск обновляет упомянутые колонки. Сброс очищает колонки из схемы. Отмена возвращает предыдущее состояние фильтров на один шаг. Для ввода с клавиатуры вызывайте `filters.search(query)`. Обработчики `onProposal`, `onDismiss` и `onUnresolved` позволяют обновлять интерфейс.

## Адаптеры таблиц

В версии 0.1.2 тесты запускаются с AG Grid Community 37.0.0 и DataTables 3.1.8. Для справки ниже указаны и ранее проверенные версии.

- **Обычный JavaScript** — `vanilla(rows, onChange)` или `filterRows(rows, filters)` из `voice-interface/table`.
- **TanStack Table 8.21.3 и 9.3.8** — `tanstack(table)` из `voice-interface/tanstack`. Включите фильтрацию столбцов и модель отфильтрованных строк. Для категорий используйте `exact`, для чисел — `inNumberRange`.
- **AG Grid Community 35.3.1 и 37.0.0** — `agGrid(api)` из `voice-interface/ag-grid`. Используйте клиентские данные, явные типы ячеек и текстовые или числовые фильтры.
- **DataTables 2.3.8 и 3.1.8** — `dataTables(api)` из `voice-interface/datatables`. Для клиентских строк-объектов добавляется отдельный именованный фильтр поверх поиска таблицы.

Для другой таблицы реализуйте `TableTarget` с методами `read(): Filter[]` и `write(filters: Filter[]): void`. Идентификаторы полей соответствуют ключам строк или колонкам. Для категорий используйте строки, для диапазонов — пары `[min, max]` с включёнными границами.

Для числового поля задайте `parse(phrase)`, возвращающий `{match, value: [min, max]}` или undefined. В [демо](https://github.com/lenpro-tech/voice-interface/blob/main/site/schema.js) разбор цены поддерживает одну границу за запрос.

## Подключение модели

Модель можно подключить к приложению через собственный API или SDK. Храните ключи провайдера на сервере.

```ts
import { resolveFilters, type ModelAdapter } from "voice-interface/table";

const model: ModelAdapter = async (request) => {
  const response = await fetch("/api/voice-filters", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });
  if (!response.ok) throw new Error(`Model endpoint: ${response.status}`);
  return response.json();
};

const proposal = await resolveFilters(transcript, schema, {
  model,
  ignore,
  blocked,
});
```

API приложения получает нераспознанные слова и допустимые значения ещё не заполненных полей.

```json
{
  "phrase": "жилье с двумя комнатами",
  "fields": { "type": { "label": "Тип", "values": ["Студия", "Двушка"] } }
}
```

Верните объект, например `{"type":"Двушка"}`, или `{}`, если значения неизвестны. Можно предложить несколько полей. Библиотека отклоняет весь ответ при неизвестном поле, недопустимом значении или попытке заменить распознанное условие. При точном совпадении, запрещённых словах или неразобранных цифрах модель не вызывается. Диапазоны обрабатываются локально.

Для `createTableCommands` передайте `model` в настройках. Покажите пользователю предложение через `onProposal`. Вызовите `filters.confirm()` для применения или `filters.cancel()` для отмены. Пример интеграции с Ollama доступен в `voice-interface/ollama`.

## Для кодинг-агентов

Передайте агенту [AGENTS.md](/AGENTS.md) и [полную документацию](/llms-full.txt). Краткий указатель доступен в [llms.txt](/llms.txt).

## Лицензии

Библиотека распространяется под [MIT](/LICENSE.txt). [TinyASR](https://github.com/dkaraush/tinyasr) и модели загружаются отдельно под [Apache 2.0](/tinyasr-license.txt). Детектор речи [Silero VAD](/silero-license.txt) использует MIT, шрифт [Onest](/onest-license.txt) — OFL. Сведения об обучающих данных доступны в репозитории tinyasr.
