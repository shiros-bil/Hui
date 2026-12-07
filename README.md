# AI RP Studio

Мобильное приложение для AI Roleplay (Android / iOS) на **Expo + React Native + TypeScript + Expo Router**, плюс сервер аккаунтов и синхронизации на **Node.js + TypeScript + PostgreSQL (Drizzle ORM)**.

```
app/      мобильное приложение
  app/        экраны (Expo Router): вкладки «Главная», «Персонажи», «Чаты», «Лорбуки», «Chub», «Настройки» + стек экранов
  src/core/   движок без UI (покрыт тестами)
    providers.ts  Provider Adapter System: OpenAI-совместимые / Anthropic / Gemini, SSE-стриминг, учёт возможностей, ошибки
    prompt.ts     Prompt Builder + Context Manager (порядок блоков, макросы, Author's Note на глубине, обрезка, группы)
    lorebook.ts   движок лорбуков (ключи, regex, вторичная логика, вероятность, рекурсия, бюджет) + импорт/экспорт ST
    cards.ts      Character Card V1/V2/V3: PNG (tEXt chara/ccv3) и JSON
    markdown.ts   CommonMark/GFM → санитизированный HTML (allow-list)
    opencode.ts   OpenCode Go: статус, модели, лимиты (только реальные данные)
    chub.ts       каталог Chub
  src/state/  zustand-стор поверх SQLite, Chat Engine, клиент аккаунта
server/   API: регистрация, вход, refresh, сброс пароля, профиль, удаление аккаунта, синхронизация
```

## Запуск

```bash
cd app && npm install && npx expo start         # Expo Go / dev build
npm test                                        # 15 тестов ядра
npx tsc --noEmit
```

**APK:** GitHub Actions (`.github/workflows/android-apk.yml`) на каждый push собирает release APK (подписан debug-ключом). Скачать его можно в разделе Artifacts запуска.

**Сервер (необязательно):**
```bash
cd server && npm install && cp .env.example .env   # задайте DATABASE_URL и JWT_SECRET
npx tsx --env-file=.env src/index.ts               # таблицы создаются автоматически
```
Сервер ставится за HTTPS-прокси. В приложении адрес сервера указывается в «Настройки → Аккаунт». Без сервера всё работает в гостевом режиме, локально.

## Что нужно предоставить

| Интеграция | Что нужно |
|---|---|
| OpenAI, OpenRouter, Anthropic, Gemini, DeepSeek, Mistral, Groq, Together, SiliconFlow | API-ключ (Настройки → API-провайдеры) |
| OpenCode Go / Zen | API-ключ из opencode.ai с активной подпиской |
| Свой OpenAI-совместимый API (KoboldCpp, Ollama, vLLM, LM Studio…) | Base URL и, если нужен, ключ |
| Chub | ничего: используются публичные эндпоинты |
| Аккаунты | свой развёрнутый `server/` (PostgreSQL, JWT_SECRET, опционально SMTP для восстановления пароля) |

## Честные ограничения и решения

- **OpenCode Go: лимиты.** Публичного документированного эндпоинта usage/quota найти не удалось: из этой среды сайт opencode.ai был недоступен. Поэтому приложение:
  1. проверяет авторизацию и подписку запросом `GET {base}/models`;
  2. разбирает реальные заголовки лимитов (`x-ratelimit-*`, `retry-after`, `*usage*`/`*quota*`) из каждого ответа на генерацию;
  3. может опрашивать usage-эндпоинт, если его URL указать в настройках.

  Всё, чего сервис не вернул, показывается как **«Недоступно»**. Значения не выдумываются и не захардкожены. Base URL по умолчанию `https://opencode.ai/zen/go/v1`, его можно поменять. Модели MiniMax, Qwen и Claude идут через `/messages`, остальные через `/chat/completions` (так описано в сторонних доках и proxy-проектах).
- **`x-opencode-session`:** у каждого диалога свой постоянный UUID, он хранится в чате и переживает перезапуск. Новый чат или ветка получает новый ID. Заголовок отправляется во всех запросах генерации, включая суммаризацию и проверку соединения: по данным issue в репозитории OpenCode, с сентября 2026 запросы без него отклоняются ошибкой `400 MissingSessionID`. В `/models` его нет. User-Agent: `ai-rp-studio/1.0`.
- **Chub:** поиск идёт через `api.chub.ai/search`. Персонажи и лорбуки берутся из `api.chub.ai/api/{characters|lorebooks}/{path}?full=true`, это эндпоинт из api.chub.ai/docs, на него перешли SillyTavern и KoboldCpp. Старый `POST /api/characters/download` Chub удалил. Если данных нет, используется PNG с `avatars.charhub.io`. Если каталог недоступен, предлагается ручной импорт файла.
- **Безопасность HTML/CSS.** Markdown санитизируется по allow-list (js-xss). Скрипты, `on*`, `javascript:`, iframe/form и `url()` в CSS вырезаются. Чат рендерится в изолированном WebView со строгим CSP: без сети, без хранилища, скрипты только с nonce. Ключей и данных приложения у WebView нет. KaTeX и highlight.js грузятся с jsDelivr; без интернета формулы и подсветка не применяются, но текст отображается.
- **Ключи** лежат только в `expo-secure-store` (Keychain/Keystore). Они не попадают в SQLite, резервные копии и синхронизацию, а сервер дополнительно вырезает поля, похожие на секреты.
- **Токены** считаются эвристикой (символы на токен настраиваются). Если API возвращает точные значения usage, в статистике используются они.
