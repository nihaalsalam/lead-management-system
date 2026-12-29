"""API URL routes for the Lead Management app."""

from django.urls import include, path
from rest_framework.routers import DefaultRouter

from leads.views import (
    CurrentUserView,
    DashboardStatsView,
    FollowUpDetailView,
    LeadViewSet,
    LoginView,
    LogoutView,
    UserListView,
)

router = DefaultRouter()
router.register(r'leads', LeadViewSet, basename='lead')

urlpatterns = [
    # Authentication
    path('auth/login/', LoginView.as_view(), name='auth-login'),
    path('auth/logout/', LogoutView.as_view(), name='auth-logout'),
    path('auth/me/', CurrentUserView.as_view(), name='auth-me'),
    # Users & Dashboard
    path('users/', UserListView.as_view(), name='user-list'),
    path('dashboard/stats/', DashboardStatsView.as_view(), name='dashboard-stats'),
    # Individual Follow-Up management
    path('follow-ups/<int:pk>/', FollowUpDetailView.as_view(), name='follow-up-detail'),
    # Lead ViewSet routes
    path('', include(router.urls)),
]
