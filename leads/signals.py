"""Signals for keeping UserProfile synchronized with Django's User model."""

from django.contrib.auth import get_user_model
from django.db.models.signals import post_save
from django.dispatch import receiver

from leads.models import UserProfile

User = get_user_model()


@receiver(post_save, sender=User)
def ensure_user_profile(sender, instance, created, **kwargs):
    """Automatically create a UserProfile for every newly created user."""
    if kwargs.get('raw'):
        return
    default_role = (
        UserProfile.Role.ADMIN if instance.is_superuser else UserProfile.Role.SALES_EXECUTIVE
    )
    if created:
        UserProfile.objects.get_or_create(user=instance, defaults={'role': default_role})
    else:
        profile, was_created = UserProfile.objects.get_or_create(
            user=instance,
            defaults={'role': default_role},
        )
        # Keep superusers guaranteed Admin role
        if instance.is_superuser and not was_created and profile.role != UserProfile.Role.ADMIN:
            profile.role = UserProfile.Role.ADMIN
            profile.save(update_fields=['role'])
