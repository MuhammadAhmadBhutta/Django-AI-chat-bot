# Django AI Chat Bot

A lightweight, local-first conversational AI chatbot built with Django and Google Gemini. Use it to chat, upload files (PDF, DOCX, images — OCR), and explore AI-assisted analysis locally.

✨ Features
- Conversational chat UI with persistent sessions
- Save and manage chat sessions in sidebar
- File uploads and automated extraction: TXT, Markdown, CSV, JSON, PDF, DOCX
- Image OCR (via Tesseract) for extracting text from images
- Voice input (Speech-to-Text) and Text-to-Speech playback for replies
- Theme selector (light / dark / indigo) and modern chat design
- Stop button to cancel typing/TTS playback
- Integrates with Google Gemini (via the GenAI SDK)

Table of contents
- [Django AI Chat Bot](#django-ai-chat-bot)
	- [Prerequisites](#prerequisites)
	- [Create a Python virtual environment (recommended)](#create-a-python-virtual-environment-recommended)
	- [Quick Setup](#quick-setup)
	- [Running the app](#running-the-app)
	- [File uploads \& OCR](#file-uploads--ocr)
	- [Voice \& TTS](#voice--tts)
	- [Troubleshooting](#troubleshooting)
	- [Contribute](#contribute)
	- [Contact](#contact)
	- [🎓 Learn More](#-learn-more)
		- [🌱 Let's Connect!](#-lets-connect)

## Prerequisites
- Python 3.11+ (recommended). The project was developed for Python 3.11 — some binary wheels (Pillow) may not be available for newer Python versions.
- A Google Gemini API key (set as `GEMINI_API_KEY` in `.env`).

## Create a Python virtual environment (recommended)

It's best to create an isolated virtual environment for this project. Below are the common commands for creating and activating a `venv` named `myenv`.

Windows (PowerShell)

```powershell
python -m venv myenv
.\myenv\Scripts\Activate.ps1
```

Windows (Cmd)

```cmd
python -m venv myenv
.\myenv\Scripts\activate.bat
```

macOS / Linux (Bash)

```bash
python3 -m venv myenv
source myenv/bin/activate
```

After activation, upgrade packaging tools and install dependencies:

```bash
pip install --upgrade pip setuptools wheel
pip install -r requirements.txt
```

Notes
- If you already have a `myenv` folder (this repo includes one), activate it instead of recreating it.
- If multiple Python versions are installed, use the explicit interpreter (`python3.11`, `py -3.11 -m venv myenv`, or full path) to ensure Python 3.11 is used.
- On Windows, if PowerShell blocks execution of the activation script, run `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` in PowerShell first.

## Quick Setup
1. Activate the provided virtual environment (Windows PowerShell):

```powershell
.\myenv\Scripts\Activate.ps1
```

Or on Bash/Cmd:

```bash
source "./myenv/Scripts/activate"
```

2. Install Python dependencies:

```bash
pip install -r requirements.txt
```

3. Create a `.env` file in the project root containing at minimum:

```env
GEMINI_API_KEY=your_api_key_here
DJANGO_SECRET_KEY=replace_me_for_production
# Optional: set DEBUG=False for production
```

4. Apply migrations and start the dev server:

```bash
python manage.py migrate
python manage.py runserver
```

5. Visit http://127.0.0.1:8000/ in your browser and start chatting.

## Running the app
- Frontend: single-page chat UI served by Django templates (`templates/chat.html`) and static files in `static/` (JS and CSS).
- Backend: `chatbot_app` contains views and endpoints for session management, message sending, file upload/extraction, and AI integration.

## File uploads & OCR
- Supported formats: `.txt`, `.md`, `.csv`, `.json`, `.pdf`, `.docx`, common image formats (PNG, JPG, JPEG).
- PDFs: extracted with `PyPDF2`.
- DOCX: extracted with `python-docx`.
- Images: OCR extraction via `pytesseract` + `Pillow`. This requires the Tesseract binary to be installed on your system and available on `PATH`.

Windows (Tesseract)
1. Download and install Tesseract for Windows:

- Official: https://github.com/tesseract-ocr/tesseract#windows

2. Add Tesseract install path (for example `C:\Program Files\Tesseract-OCR`) to your system `PATH` and restart your terminal.

macOS (Homebrew)

```bash
brew install tesseract
```

Ubuntu/Debian

```bash
sudo apt update && sudo apt install tesseract-ocr -y
```

If the Tesseract binary is not found, the app will still accept uploads but will include a note that OCR extraction could not run; the AI will receive file metadata instead of extracted image text.

## Voice & TTS
- The frontend uses the Web Speech API for speech recognition and `speechSynthesis` for TTS playback. Browser support varies — Chrome/Edge have the best coverage.
- You can enable voice input and click the microphone icon in the UI; replies can be read aloud and stopped using the Stop button.

## Troubleshooting
- Pillow installation failures (Windows + Python 3.13+):
	- Recommended: create a Python 3.11 virtual environment and install `requirements.txt` there.
	- Alternative: install Visual C++ Build Tools and required image libraries to compile Pillow from source.

- OCR returns no text:
	- Confirm `pytesseract` is installed in your venv: `pip show pytesseract`.
	- Confirm Tesseract binary is installed and on PATH: `where tesseract` (Windows) or `which tesseract` (macOS/Linux).

- If uploads fail for large files, consider increasing Django's upload limits or chunking files on the client.

## Contribute
- Issues and pull requests are welcome. If you open a PR, please explain the change and include reproducible steps.

## Contact
If you have questions or want help reproducing experiments, open an issue or contact the maintainer.

## 🎓 Learn More
If you'd like more hands-on AI and Data Science tutorials, walkthroughs, and project videos, subscribe to my YouTube channel:

👉 [CODE WITH BHUTTAG](https://www.youtube.com/@CODEWITHBHUTTAG)

### 🌱 Let's Connect!
- 🐦 [Twitter](https://x.com/BestThe34569?s=09)
- 💼 [LinkedIn](https://www.linkedin.com/in/ahmad-azhar-518231294)
- 📊 [Kaggle](https://www.kaggle.com/muhammadahmadbhutta)
- 🔗 [LinkedIn](https://www.linkedin.com/in/ahmad-azhar-518231294/)
- 📸 [Instagram](https://www.instagram.com/muhammadahmadbhutta784/)
- 📊 [Kaggle](https://www.kaggle.com/muhammadahmadbhutta)
- 📺 [YouTube: Bhutta's Everything](https://youtube.com/@bhuttageverything)
- 📺 [YouTube: Code With Bhutta G](https://www.youtube.com/@CODEWITHBHUTTAG)

---

Thank you for using this project — if you'd like, I can also add a short GIF/screenshot, update `requirements.txt` pins, or create a troubleshooting script for Windows (installing Tesseract + adding PATH). What would you like next?
