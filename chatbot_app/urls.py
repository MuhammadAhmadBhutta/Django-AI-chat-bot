from django.urls import path
from . import views

urlpatterns = [
    path('', views.chat_workspace, name='chat_workspace'),
    path('api/session/create/', views.create_new_session, name='create_new_session'),
    path('api/session/<int:session_id>/messages/', views.get_session_messages, name='get_session_messages'),
    path('api/session/<int:session_id>/delete/', views.delete_session, name='delete_session'),
    path('api/message/upload/', views.upload_files, name='upload_files'),
    path('api/message/send/', views.send_message_api, name='send_message_api'),
]
