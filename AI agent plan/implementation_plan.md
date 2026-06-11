# Django AI Chatbot with Google Gemini API

Implement a clean, responsive, real-time AI Chatbot web application using Django and the official Google Gemini API (`google-generativeai`). The application will be structured as a Single Page Application (SPA) where the user can send messages without a page refresh, using asynchronous Fetch requests.

## User Review Required

> [!IMPORTANT]
> The environment variable `GEMINI_API_KEY` is already present in your `.env` file and will be loaded securely using `python-dotenv`.
>
> We will install the following packages:
> - `django`
> - `python-dotenv`
> - `google-generativeai`

## Proposed Changes

We will create a standard Django project structure inside `c:\Django AI chat bot`.
The files will be organized as follows:

```
c:\Django AI chat bot/
├── .env                  (already exists)
├── manage.py             (Django entry point)
├── chatbot_project/
│   ├── __init__.py
│   ├── settings.py       (loads .env, configures session, templates, static directories)
│   ├── urls.py           (includes chatbot_app urls)
│   ├── wsgi.py
│   └── asgi.py
├── chatbot_app/
│   ├── __init__.py
│   ├── apps.py
│   ├── urls.py           (defines URL paths for the index page and response API)
│   └── views.py          (defines views for rendering the chat page and handling generation requests)
├── templates/
│   └── chat.html         (chat UI with Bootstrap 5, Marked.js, Prism.js CDN imports)
└── static/
    ├── css/
    │   └── style.css     (glassmorphism design and chat bubble styles)
    └── js/
        └── chat.js       (Fetch API handler, markdown processing, and syntax highlighting trigger)
```

---

### Backend Configuration

#### [NEW] [settings.py](file:///c:/Django%20AI%20chat%20bot/chatbot_project/settings.py)
Configures standard Django settings:
- Loads `.env` using `dotenv.load_dotenv()`.
- Adds `chatbot_app` to `INSTALLED_APPS`.
- Configures `TEMPLATES` to search the `templates` directory.
- Configures `STATICFILES_DIRS` to search the `static` directory.
- Ensures session-based history works (Django handles this by default with `SessionMiddleware`).

#### [NEW] [urls.py (project)](file:///c:/Django%20AI%20chat%20bot/chatbot_project/urls.py)
Points to the app's URLs and serves static files in development mode if needed.

#### [NEW] [urls.py (app)](file:///c:/Django%20AI%20chat%20bot/chatbot_app/urls.py)
Defines the routing rules:
- `/` -> `chat_view` (renders the HTML page).
- `/api/response/` -> `api_generate_response` (processes the asynchronous POST request, interacts with Gemini API, and updates session history).

#### [NEW] [views.py](file:///c:/Django%20AI%20chat%20bot/chatbot_app/views.py)
Contains:
- `chat_view(request)`: Renders `chat.html` and checks if session chat history exists. If not, it initializes it as an empty list.
- `api_generate_response(request)`:
  - Validates POST request with JSON payload containing user message.
  - Retrieves chat history from session (`request.session.get('chat_history', [])`).
  - Formats history for the Gemini API.
  - Initializes `google.generativeai` with the loaded API key.
  - Uses `gemini-2.5-flash` to generate the next response.
  - Appends user and Gemini messages to the history.
  - Updates the Django session (`request.session['chat_history'] = history` and `request.session.modified = True`).
  - Returns a JSON response containing the chatbot's message.

---

### Frontend Components

#### [NEW] [chat.html](file:///c:/Django%20AI%20chat%20bot/templates/chat.html)
A Single Page Application structure featuring:
- **CDN Libraries**:
  - Bootstrap 5 CSS & JS (for layouts, icons, spinner, and responsive structures).
  - Bootstrap Icons CDN.
  - Marked.js CDN (for markdown parsing).
  - Prism.js CSS & JS CDN (with a dark/light-mode theme-aware theme like `tomorrow-night` or custom dark themes for syntax highlighting code snippets).
- **Layout**:
  - A responsive sidebar showing channel metrics, session controls, and a "New Chat" clear button.
  - A main conversation container designed to display messages dynamically.
  - A sticky bottom bar containing a textured text input, plus a send button.

#### [NEW] [style.css](file:///c:/Django%20AI%20chat%20bot/static/css/style.css)
Custom UI styling:
- Sleek dark/light theme accents with glassmorphism effects (`backdrop-filter: blur(12px)`).
- Specific styling for chat bubbles (right-aligned user bubbles with gradient background, left-aligned Gemini bubbles with soft gray/dark translucent background).
- Loading spinner animation alignment.
- Custom styled scrollbar for the chat area.

#### [NEW] [chat.js](file:///c:/Django%20AI%20chat%20bot/static/js/chat.js)
Frontend logic:
- Intercepts input submission (on Enter or Send click).
- Validates the message and appends the user's chat bubble dynamically to the DOM.
- Displays the Bootstrap loading spinner.
- Sends an asynchronous POST fetch request to `/api/response/` with CSRF headers.
- Parses the JSON response.
- Renders the response markdown using `marked.parse()`.
- Appends the chatbot's bubble to the DOM.
- Triggers Prism.js code syntax highlighting (`Prism.highlightAll()`).
- Auto-scrolls the chat window to the bottom with smooth motion.
- Implements a "New Chat" handler to clear the screen and make a call/clear the session history in the backend.

---

## Verification Plan

### Automated Tests
We can write a simple test case in `chatbot_app/tests.py` verifying that:
- The main page `/` renders with status 200.
- The `/api/response/` endpoint returns the correct structure (e.g. error on missing params, or mocked API response).

### Manual Verification
1. Run the server using `python manage.py runserver`.
2. Access `http://127.0.0.1:8000/` in the browser.
3. Test layout responsiveness across mobile and desktop widths.
4. Send messages to check that:
   - Page does not reload.
   - User message is instantly appended to the right.
   - A typing indicator/spinner is shown.
   - The reply from Gemini is appended to the left once received.
   - Code blocks and markdown are correctly parsed and styled with Prism syntax highlighting.
   - The window auto-scrolls down when new content appears.
5. Click "New Chat" and verify the chat container resets and starts a fresh session.
