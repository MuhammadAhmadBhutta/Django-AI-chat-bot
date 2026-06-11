import os
import json
from django.shortcuts import render, get_object_or_404
from django.http import JsonResponse
from django.views.decorators.http import require_http_methods
from django.views.decorators.csrf import ensure_csrf_cookie
from google import genai
# pyrefly: ignore [missing-import]
from google.genai import types
from .models import ChatSession, ChatMessage
from django.views.decorators.csrf import csrf_exempt
from django.core.files.storage import default_storage
from django.core.files.base import ContentFile
import io
import shutil
import io

# ── Gemini client (new google-genai SDK) ──────────────────────────────────────
_client = genai.Client(api_key=os.environ.get("GEMINI_API_KEY"))
GEMINI_MODEL = "gemini-2.5-flash"


@ensure_csrf_cookie
def chat_workspace(request):
    """
    Renders the main Chat interface with the list of previous chat sessions.
    """
    sessions = ChatSession.objects.all().order_by('-created_at')
    return render(request, 'chat.html', {'sessions': sessions})


@require_http_methods(["POST"])
def create_new_session(request):
    """
    API endpoint to initialize a new conversation session.
    """
    session = ChatSession.objects.create()
    return JsonResponse({
        "success": True,
        "session_id": session.id,
        "title": session.title,
        "created_at": session.created_at.isoformat()
    })


@require_http_methods(["GET"])
def get_session_messages(request, session_id):
    """
    API endpoint to retrieve all messages associated with a session.
    """
    session = get_object_or_404(ChatSession, id=session_id)
    messages = session.messages.all().order_by('timestamp')

    messages_data = [
        {
            "sender": msg.sender,
            "content": msg.content,
            "timestamp": msg.timestamp.isoformat()
        }
        for msg in messages
    ]

    return JsonResponse({
        "success": True,
        "session_id": session.id,
        "title": session.title,
        "messages": messages_data
    })


@require_http_methods(["POST"])
def send_message_api(request):
    """
    API endpoint to accept a user message, query Gemini API (retaining history
    context), and save the user and assistant responses to the database.
    Uses the new google-genai SDK.
    """
    try:
        data = json.loads(request.body)
        session_id = data.get("session_id")
        user_text = data.get("message", "").strip()

        if not session_id or not user_text:
            return JsonResponse(
                {"success": False, "error": "Invalid request parameters."},
                status=400
            )

        session = get_object_or_404(ChatSession, id=session_id)

        # ── Save the user message ─────────────────────────────────────────────
        user_message = ChatMessage.objects.create(
            session=session,
            sender='user',
            content=user_text
        )

        # ── Build conversation history for Gemini ─────────────────────────────
        # Exclude the brand-new user message (it is sent separately below).
        history_list = []
        previous_messages = session.messages.filter(
            timestamp__lt=user_message.timestamp
        ).order_by('timestamp')

        for msg in previous_messages:
            role = 'user' if msg.sender == 'user' else 'model'
            history_list.append(
                types.Content(
                    role=role,
                    parts=[types.Part(text=msg.content)]
                )
            )

        # ── Call Gemini via the new SDK ───────────────────────────────────────
        chat = _client.chats.create(
            model=GEMINI_MODEL,
            history=history_list
        )
        response = chat.send_message(user_text)
        bot_response_text = response.text

        # ── Save bot response ─────────────────────────────────────────────────
        ChatMessage.objects.create(
            session=session,
            sender='bot',
            content=bot_response_text
        )

        # ── Auto-title: first 6 words of first user message ──────────────────
        title_updated = False
        if session.messages.filter(sender='user').count() == 1:
            words = user_text.split()
            generated_title = " ".join(words[:6])
            if len(words) > 6:
                generated_title += "…"
            session.title = generated_title
            session.save()
            title_updated = True

        return JsonResponse({
            "success": True,
            "message": bot_response_text,
            "title_updated": title_updated,
            "new_title": session.title
        })

    except json.JSONDecodeError:
        return JsonResponse(
            {"success": False, "error": "Invalid JSON format."},
            status=400
        )
    except Exception as e:
        return JsonResponse(
            {"success": False, "error": str(e)},
            status=500
        )


@require_http_methods(["POST"])
def delete_session(request, session_id):
    """
    API endpoint to delete a chat session and its messages.
    """
    try:
        session = get_object_or_404(ChatSession, id=session_id)
        session.delete()
        return JsonResponse({"success": True, "deleted_id": session_id})
    except Exception as e:
        return JsonResponse({"success": False, "error": str(e)}, status=500)


@require_http_methods(["POST"])
def upload_files(request):
    """
    Accept file uploads, extract text (basic) and ask Gemini to analyze.
    Returns a short analysis message and stores an assistant response to the session.
    Expects multipart/form-data with `files` and `session_id`.
    """
    try:
        session_id = request.POST.get('session_id')
        session = None
        if session_id:
            session = get_object_or_404(ChatSession, id=session_id)

        files = request.FILES.getlist('files')
        if not files:
            return JsonResponse({"success": False, "error": "No files uploaded."}, status=400)

        combined_text = []
        extraction_notes = []
        for f in files:
            name = f.name
            content_type = f.content_type or ''
            ext = os.path.splitext(name)[1].lower()
            extracted = None

            try:
                # Text-like files
                if content_type.startswith('text') or ext in ['.txt', '.md', '.csv', '.json', '.log']:
                    extracted = f.read().decode('utf-8', errors='ignore')

                # PDF
                elif ext == '.pdf':
                    try:
                        from PyPDF2 import PdfReader
                        bio = io.BytesIO(f.read())
                        reader = PdfReader(bio)
                        pages = [p.extract_text() or '' for p in reader.pages]
                        extracted = '\n'.join(pages)
                    except Exception as e:
                        extraction_notes.append(f'PDF extraction failed for {name}: {e}')

                # DOCX
                elif ext == '.docx':
                    try:
                        import docx
                        bio = io.BytesIO(f.read())
                        doc = docx.Document(bio)
                        extracted = '\n'.join([p.text for p in doc.paragraphs])
                    except Exception as e:
                        extraction_notes.append(f'DOCX extraction failed for {name}: {e}')

                # Images – try OCR if available
                elif content_type.startswith('image') or ext in ['.png', '.jpg', '.jpeg', '.gif', '.bmp', '.tiff']:
                    try:
                        from PIL import Image
                        import pytesseract
                        # Ensure the Tesseract binary is available in PATH
                        if shutil.which('tesseract') is None:
                            extraction_notes.append(f'Tesseract binary not found in PATH. Install Tesseract OCR and add it to PATH so image OCR can run.')
                            extracted = None
                        else:
                            bio = io.BytesIO(f.read())
                            img = Image.open(bio)
                            # attempt OCR
                            try:
                                extracted = pytesseract.image_to_string(img)
                            except Exception as e:
                                extraction_notes.append(f'OCR runtime error for {name}: {e}')
                                extracted = None
                    except Exception as e:
                        extraction_notes.append(f'OCR failed for {name}: {e}')

                else:
                    # unknown binary file – do not try to decode
                    extracted = None

            except Exception as e:
                extraction_notes.append(f'Error reading {name}: {e}')

            if extracted:
                combined_text.append(f"Filename: {name}\n" + extracted[:20000])
            else:
                combined_text.append(f"Filename: {name}\n[Could not extract text from this file type. Size: {f.size} bytes, content_type: {content_type}]")

        doc = "\n\n".join(combined_text)
        if extraction_notes:
            doc = "EXTRACTION NOTES:\n" + "\n".join(extraction_notes) + "\n\n" + doc

        # Save a user message noting the upload
        if session:
            ChatMessage.objects.create(session=session, sender='user', content=f'Uploaded files: {", ".join([f.name for f in files])}')

        # Call Gemini with the file contents for analysis
        summary_prompt = f"Please analyze the following files and provide a concise summary and next steps:\n\n{doc[:15000]}"

        chat = _client.chats.create(model=GEMINI_MODEL)
        resp = chat.send_message(summary_prompt)
        analysis = resp.text

        # Save bot response if session exists
        if session:
            ChatMessage.objects.create(session=session, sender='bot', content=analysis)

        return JsonResponse({"success": True, "analysis": analysis, "session_id": session.id if session else None})

    except Exception as e:
        return JsonResponse({"success": False, "error": str(e)}, status=500)
