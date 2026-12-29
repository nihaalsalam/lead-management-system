"""Role helpers and DRF permission classes."""

from rest_framework.permissions import BasePermission

from leads.models import UserProfile


def get_user_role(user) -> str:
    """Return 'ADMIN' for superusers or users with Admin profile, else 'SALES_EXECUTIVE'."""
    if not user or not user.is_authenticated:
        return ''
    if user.is_superuser:
        return UserProfile.Role.ADMIN
    profile = getattr(user, 'profile', None)
    if profile and profile.role == UserProfile.Role.ADMIN:
        return UserProfile.Role.ADMIN
    return UserProfile.Role.SALES_EXECUTIVE


def is_admin_user(user) -> bool:
    return get_user_role(user) == UserProfile.Role.ADMIN


class IsAdminRole(BasePermission):
    """Allows access strictly to users with the Admin role."""

    message = 'Only Admin users are allowed to perform this action.'

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and is_admin_user(request.user))


class IsAdminOrAssignedExecutive(BasePermission):
    """Admins have full access; Sales Executives only access their assigned leads."""

    message = 'You do not have permission to access this lead.'

    def has_object_permission(self, request, view, obj):
        if is_admin_user(request.user):
            return True
        lead = obj if hasattr(obj, 'assigned_to_id') else getattr(obj, 'lead', None)
        return bool(lead and lead.assigned_to_id == request.user.id)
