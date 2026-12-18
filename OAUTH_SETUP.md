# Подключение Google Tasks и Google Calendar (OAuth 2.0)

В **GridTab v3.3** больше **не нужно вручную править `manifest.json`** — подключение работает прямо из интерфейса (через `chrome.identity.launchWebAuthFlow`) во всех Chromium-браузерах (Chrome, Edge, Brave, Vivaldi, Яндекс).

## Способ 1 (рекомендуется, 2 минуты): через UI без правки файлов

1. Откройте [Google Cloud Console → APIs & Services → Library](https://console.cloud.google.com/apis/library) и включите:
   - **Google Tasks API**
   - **Google Calendar API** (опционально)
2. В разделе **OAuth consent screen** выберите **External**, добавьте свой Google-аккаунт в **Test users**.
3. В разделе **Credentials → Create Credentials → OAuth client ID** выберите тип **Web application**.
4. В поле **Authorized redirect URIs** добавьте Redirect URI вашего расширения (ID уже зафиксирован ключом `"key"` в `manifest.json`):
   ```
   https://lddnhcagepblppbhnlijflcgjobonlhk.chromiumapp.org/
   ```
5. Скопируйте выданный **Client ID** (`...apps.googleusercontent.com`).
6. Откройте вкладку **G.Tasks** в виджете Задач (или **Настройки → Интеграция с Google**), вставьте Client ID и нажмите **«Сохранить и войти»**.

## Способ 2 (быстрый тест за 30 секунд): Access Token

Если нужно проверить синхронизацию прямо сейчас без создания проекта в Google Cloud:
1. Откройте [Google OAuth 2.0 Playground](https://developers.google.com/oauthplayground/), выберите **Tasks API v1 → `https://www.googleapis.com/auth/tasks`**, нажмите **Authorize APIs** и **Exchange authorization code for tokens**.
2. Вставьте полученный `Access token` (`ya29...`) в раскрывающееся поле во вкладке **G.Tasks** или в Настройках.

## Способ 3 (нативный Chrome `getAuthToken`)

Если вы предпочитаете нативную авторизацию Chrome без окна входа, создайте OAuth Client ID типа **Chrome Extension** с ID `lddnhcagepblppbhnlijflcgjobonlhk` и замените `YOUR_CLIENT_ID.apps.googleusercontent.com` в `manifest.json`. GridTab автоматически определит его и переключится на `chrome.identity.getAuthToken`.

---

### Как синхронизируются звёзды GTA: San Andreas с Google Tasks
Уровень сложности (1–6 ★) сохраняется в описании (`notes`) задачи Google Tasks в формате `★★★★☆☆ [stars:4]`, не затирая ваши заметки. Звёзды видны даже в мобильном приложении Google Tasks и синхронизируются между всеми устройствами.
