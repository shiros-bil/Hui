<div align="center">
  <img src="docs/banner.png" alt="AI RP Studio" width="100%" />
</div>

<h1 align="center">AI RP Studio</h1>

<p align="center">
  <b>Мобильный AI Roleplay-клиент для Android</b><br />
  Единый каталог Chub + Janitor AI, карточки персонажей, лорбуки, групповые чаты и любые LLM-провайдеры.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Android-3DDC84?style=flat-square&logo=android&logoColor=white" alt="Android" />
  <img src="https://img.shields.io/badge/Expo-000020?style=flat-square&logo=expo&logoColor=white" alt="Expo" />
  <img src="https://img.shields.io/badge/React_Native-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React Native" />
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/github/actions/workflow/status/shiros-bil/Hui/android-apk.yml?branch=feature/catalog-sources&style=flat-square&label=Android%20APK&logo=githubactions&logoColor=white" alt="Android APK CI" />
</p>

<p align="center">
  <a href="https://github.com/shiros-bil/Hui/releases/download/latest-apk/AI-RP-Studio.apk">
    <img src="https://img.shields.io/badge/Download_APK-2ea44f?style=for-the-badge&logo=android&logoColor=white" alt="Download APK" />
  </a>
  <a href="https://github.com/shiros-bil/Hui/releases/tag/latest-apk">
    <img src="https://img.shields.io/badge/Releases-181717?style=for-the-badge&logo=github&logoColor=white" alt="Releases" />
  </a>
  <a href="https://github.com/shiros-bil/Hui/actions/workflows/android-apk.yml">
    <img src="https://img.shields.io/badge/CI-Actions-2088FF?style=for-the-badge&logo=githubactions&logoColor=white" alt="GitHub Actions" />
  </a>
</p>

<p align="center">
  <a href="#скачать">Скачать</a> ·
  <a href="#возможности">Возможности</a> ·
  <a href="#интерфейс">Интерфейс</a> ·
  <a href="#провайдеры-и-модели">Провайдеры</a> ·
  <a href="#быстрый-старт">Запуск</a> ·
  <a href="#структура-проекта">Структура</a> ·
  <a href="#ограничения-и-безопасность">Безопасность</a>
</p>

---

## Скачать

Готовый APK собирается автоматически в GitHub Actions после каждого изменения в `app/**` и публикуется в релизе `latest-apk`.

| | |
|---|---|
| **Последний APK** | [AI-RP-Studio.apk](https://github.com/shiros-bil/Hui/releases/download/latest-apk/AI-RP-Studio.apk) |
| **Страница релиза** | [latest-apk](https://github.com/shiros-bil/Hui/releases/tag/latest-apk) |
| **Все релизы** | [Releases](https://github.com/shiros-bil/Hui/releases) |
| **Сборки CI** | [Android APK workflow](https://github.com/shiros-bil/Hui/actions/workflows/android-apk.yml) |

> Для установки APK разрешите установку из неизвестных источников в настройках Android. Сборка подписана debug-ключом.

---

## Возможности

### Каталог персонажей

- **Единая лента Chub + Janitor AI** без переключения вкладок источников.
- **Поиск и фильтры по тегам**, сортировки: «Популярные», «Активные», «Новые», «Случайные».
- **Случайная лента** с перемешиванием карточек обоих каталогов и источником на бейдже.
- **Профили авторов прямо в приложении** — для Chub и Janitor AI: аватар, био, подписчики, список работ, поиск и сортировка.
- **Импорт карточек** Chub и Janitor AI в один клик (через открытый архив DataCat).
- **Лорбуки Chub** — отдельная вкладка каталога.

### Персонажи и карточки

- Импорт и экспорт **Character Card V1 / V2 / V3**: PNG (`chara` / `ccv3`) и JSON.
- Аватары, фоны, встроенная музыка, теги, папки и избранное.
- Редактирование, дублирование и удаление персонажей с подтверждением.
- Встроенные лорбуки из карточек и отдельные мировые лорбуки.

### Чаты и Roleplay

- **Групповые чаты** с выбором отвечающего персонажа.
- **Свайпы, перегенерация, продолжение, редактирование, ветвление и откат** сообщений.
- Закреплённые и исключаемые из контекста сообщения.
- **Инспектор контекста**: какие блоки и сколько токенов уходит модели.
- Автосуммаризация истории и сжатие контекста.
- **Вложения**: фото и текстовые файлы; ИИ может создавать и редактировать файлы через файловый инструмент.
- **HTML/CSS-виджеты** из карточек в изолированной песочнице (без доступа к приложению и сети).
- **Блиц-ответ**: ИИ предлагает варианты действий в ключевых сценах.
- **Regex-скрипты** для обработки сообщений и промпта.
- Фон чата, музыка и настройки генерации на уровне чата.
- **Выбор глубины мышления** прямо в композере: Авто / Выкл / Мин / Низкое / Среднее / Высокое; поддержка нативных reasoning-параметров провайдеров.
- **Перевод**: Google Translate для карточек, каталога и сообщений; ИИ-перевод стартовых приветствий по кнопке `文A` в чате.

### Промптинг и лорбуки

- **Prompt Builder** с порядком блоков, XML-тегами, макросами `{{char}}`, `{{user}}` и др.
- Персона пользователя, карточка, сценарий, примеры диалогов, память, summary и Author's Note на заданной глубине.
- **Движок лорбуков**: ключи, regex-ключи, вторичные ключи, приоритеты, вероятность, рекурсия, бюджет токенов и вставка на глубину.
- Импорт и экспорт лорбуков в формате SillyTavern.
- Редактор системных пресетов и regex-скриптов.
- Статистика запросов, токенов и ошибок.

### Перевод

- **Доп → Перевод**:
  - **Перевод через Google** — автоперевод карточек, каталога, описаний и сообщений.
  - **Перевод через ИИ** — ИИ переводит только стартовое приветствие персонажа и только по кнопке перевода в чате; остальное идёт через Google.
- Переключатели взаимоисключающие: включение одного автоматически выключает другой.
- В настройках провайдера можно выбрать **«Модель для перевода»**.

---

## Интерфейс

<p align="center">
  <img src="docs/thinking-preview.png" alt="Выбор мышления в чате" width="100%" />
</p>
<p align="center"><sub>Выбор мышления в композере и меню уровней (превью интерфейса).</sub></p>

---

## Провайдеры и модели

AI RP Studio поддерживает облачные API, OpenCode и локальные OpenAI-совместимые серверы.

| Провайдер | Формат | Что нужно |
|---|---|---|
| [OpenAI](https://platform.openai.com/) | OpenAI Chat Completions | API-ключ |
| [OpenRouter](https://openrouter.ai/) | OpenAI | API-ключ |
| [Anthropic Claude](https://console.anthropic.com/) | Messages API | API-ключ |
| [Google Gemini](https://aistudio.google.com/) | Gemini generateContent / SSE | API-ключ |
| [DeepSeek](https://platform.deepseek.com/) | OpenAI | API-ключ |
| [Mistral](https://console.mistral.ai/) | OpenAI | API-ключ |
| [Groq](https://console.groq.com/) | OpenAI | API-ключ |
| [Together AI](https://api.together.xyz/) | OpenAI | API-ключ |
| [SiliconFlow](https://siliconflow.cn/) | OpenAI | API-ключ |
| [OpenCode Go / Zen](https://opencode.ai/) | OpenAI / Anthropic (маршрутизация по модели) | API-ключ OpenCode |
| Свой сервер (KoboldCpp, Ollama, vLLM, LM Studio…) | OpenAI / Anthropic / Gemini | Base URL и ключ при необходимости |

- У провайдера настраиваются модель по умолчанию, контекст, лимит ответа, температура, sampling-параметры, `extraBody`, `extraHeaders`, **модель для сжатия контекста** и **модель для перевода**.
- Поддержаны стриминг SSE, ретраи при отказе reasoning-параметров, prompt caching для Anthropic/OpenRouter Claude и учёт токенов.

---

## Быстрый старт

```bash
git clone https://github.com/shiros-bil/Hui.git
cd Hui/app
npm install
npx expo start
```

Проверка типов и тесты:

```bash
cd app
npx tsc --noEmit
npm test
```

APK собирается только в GitHub Actions — workflow `.github/workflows/android-apk.yml` запускается на push и публикует APK в `latest-apk`.

---

## Структура проекта

```text
.
├── app/                     мобильное приложение Expo / React Native
│   ├── app/                 экраны Expo Router
│   │   ├── (tabs)/          Главная, Персонажи, Чаты, Лорбуки, Каталог, Настройки
│   │   ├── chat/            чат и композер
│   │   ├── provider/        настройки провайдера
│   │   └── ...              персонажи, лорбуки, пресеты, regex, статистика
│   ├── src/core/            движок без UI
│   │   ├── providers.ts     адаптеры OpenAI / Anthropic / Gemini, SSE, reasoning
│   │   ├── prompt.ts        Prompt Builder, макросы, контекст, группы
│   │   ├── lorebook.ts      движок лорбуков
│   │   ├── cards.ts         Character Card V1/V2/V3 (PNG/JSON)
│   │   ├── catalog.ts       объединённый каталог Chub + Janitor AI
│   │   ├── janitor.ts       клиент DataCat / Janitor AI
│   │   ├── chub.ts          клиент Chub
│   │   ├── translate.ts     Google Translate + разметка
│   │   └── markdown.ts      Markdown → безопасный HTML
│   ├── src/state/           zustand-стор, SQLite, Chat Engine, перевод
│   ├── src/ui/              UI-кит и компоненты
│   └── assets/              иконки и логотипы провайдеров
├── docs/                    изображения для README
├── .github/workflows/       сборка APK и публикация релиза
└── README.md
```

Архитектура запроса:

```mermaid
flowchart LR
  UI["Expo Router UI"] --> Store["Zustand + SQLite"]
  Store --> Prompt["Prompt Builder<br/>карточки, лорбуки, память"]
  Prompt --> Adapters["Provider Adapters<br/>OpenAI · Anthropic · Gemini"]
  Adapters --> LLM["LLM API"]
  Catalog["Chub + Janitor AI"] --> UI
  Catalog --> Store
```

---

## Ограничения и безопасность

- **Данные хранятся локально** в SQLite на устройстве; у приложения нет собственного сервера.
- **API-ключи** находятся только в `expo-secure-store` (Keystore / Keychain) и не попадают в обычную базу.
- **HTML/CSS/JS из карточек** выполняется в изолированном WebView с CSP, без доступа к сети, ключам и данным приложения.
- **Каталог Janitor AI** работает через открытый архив DataCat (`datacat.run`), так как публичный API Janitor AI скрывает определения карточек и ограничивает поиск.
- **Chub** использует публичные эндпоинты `api.chub.ai`; при недоступности каталога доступен ручной импорт файла.
- **Лимиты и доступность моделей** зависят от выбранного провайдера и вашего тарифа.

---

## Ссылки

- [Chub AI](https://chub.ai/)
- [Janitor AI](https://janitorai.com/)
- [SillyTavern](https://github.com/SillyTavern/SillyTavern)
- [Character Card V2 Specification](https://github.com/malfoyslastname/character-card-spec-v2)
- [OpenCode](https://opencode.ai/)

---

<p align="center">
  <sub>AI RP Studio · Android · Expo + React Native + TypeScript</sub>
</p>
