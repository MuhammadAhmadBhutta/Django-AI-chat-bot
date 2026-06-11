from django.db import models

class ChatSession(models.Model):
    """
    Represents a conversation session between the user and the AI.
    """
    title = models.CharField(max_length=255, default='New Chat')
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.title} (Created: {self.created_at.strftime('%Y-%m-%d %H:%M')})"


class ChatMessage(models.Model):
    """
    Represents an individual message exchange within a ChatSession.
    """
    SENDER_CHOICES = [
        ('user', 'User'),
        ('bot', 'Gemini'),
    ]

    session = models.ForeignKey(ChatSession, on_delete=models.CASCADE, related_name='messages')
    sender = models.CharField(max_length=10, choices=SENDER_CHOICES)
    content = models.TextField()
    timestamp = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.sender.capitalize()}: {self.content[:30]}..."
