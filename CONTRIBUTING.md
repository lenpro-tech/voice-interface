# Contributing

Use Node.js 24 and npm. Fork the repository, create a branch from `main` and run:

```sh
npm ci
npm run assets
npm run check
npm pack --dry-run
```

Run `npm run dev` for the Russian site or `SITE_LANG=en npm run dev` for English. For changes to speech recognition, describe your browser, language and input source. Check microphone denial and stop behavior. Do not commit generated files, downloaded models, private data or credentials.

The compatibility tests exercise TanStack v8 and v9 separately. Keep the v8 dependency and the `tanstack9` alias on distinct majors. Update both guides in `site/docs/` and both agent guides when changing public APIs.

Open a pull request against `main`. Describe the change and verification. Keep the branch up to date, pass the `check` job and resolve review conversations. Maintainers squash-merge PRs. A push to `main` deploys both sites. Maintainers publish a tested version by tagging a commit on `main` with the matching `vX.Y.Z` tag.

Report security problems privately as described in [SECURITY.md](SECURITY.md).

## Как внести изменения

Используйте Node.js 24 и npm. Создайте форк и ветку от `main`. Выполните команды выше. Для русского сайта запустите `npm run dev`, для английского — `SITE_LANG=en npm run dev`. Для изменений распознавания проверьте отказ в доступе к микрофону и остановку записи, укажите браузер, язык и источник речи. Не добавляйте сборку, модели, личные данные и ключи.

Тесты проверяют TanStack v8 и v9 отдельно. Сохраните разные мажорные версии у основной зависимости и псевдонима `tanstack9`. При изменении API обновите оба руководства в `site/docs/` и инструкции для агентов.

Откройте PR в `main`, опишите изменения и проверки. Обновите ветку, дождитесь успешного `check` и закройте обсуждения. Слияние выполняется через squash. Изменения в `main` публикуют оба сайта. Для выпуска пакета сопровождающий ставит тег `vX.Y.Z` на проверенный коммит в `main`.

Об уязвимостях сообщайте приватно по инструкции в [SECURITY.md](SECURITY.md).
