"""URL configuration for the Lead Management System."""

from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path


def api_health(request):
    return JsonResponse(
        {
            'status': 'ok',
            'service': 'Lead Management System API',
            'docs': '/api/leads/',
        }
    )


urlpatterns = [
    path('', api_health, name='api-health'),
    path('admin/', admin.site.urls),
    path('api/', include('leads.urls')),
]
