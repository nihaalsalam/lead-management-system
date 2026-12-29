"""Database models for the Lead Management System."""

from django.conf import settings
from django.db import models
from django.db.models.functions import Lower
from django.utils import timezone

from leads.validators import normalize_email, validate_phone_number


class UserProfile(models.Model):
    """Extends Django's built-in User with a CRM role (Admin or Sales Executive)."""

    class Role(models.TextChoices):
        ADMIN = 'ADMIN', 'Admin'
        SALES_EXECUTIVE = 'SALES_EXECUTIVE', 'Sales Executive'

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='profile',
    )
    role = models.CharField(
        max_length=20,
        choices=Role.choices,
        default=Role.SALES_EXECUTIVE,
    )

    class Meta:
        verbose_name = 'User Profile'
        verbose_name_plural = 'User Profiles'

    def __str__(self):
        return f'{self.user.username} ({self.get_role_display()})'


class Lead(models.Model):
    """Represents a potential client enquiry managed by the marketing/sales team."""

    class Source(models.TextChoices):
        WEBSITE = 'Website', 'Website'
        SOCIAL_MEDIA = 'Social Media', 'Social Media'
        REFERRAL = 'Referral', 'Referral'

    class Status(models.TextChoices):
        NEW = 'New', 'New'
        CONTACTED = 'Contacted', 'Contacted'
        CONVERTED = 'Converted', 'Converted'
        LOST = 'Lost', 'Lost'

    name = models.CharField(max_length=150)
    email = models.EmailField(max_length=254, unique=True)
    phone = models.CharField(max_length=25, validators=[validate_phone_number])
    source = models.CharField(max_length=20, choices=Source.choices, default=Source.WEBSITE)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.NEW)
    assigned_to = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='assigned_leads',
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='created_leads',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']
        constraints = [
            models.UniqueConstraint(
                Lower('email'),
                name='unique_lead_email_ci',
            )
        ]
        indexes = [
            models.Index(fields=['status']),
            models.Index(fields=['source']),
            models.Index(fields=['created_at']),
            models.Index(fields=['assigned_to']),
        ]

    def clean(self):
        self.name = (self.name or '').strip()
        self.email = normalize_email(self.email)
        self.phone = (self.phone or '').strip()

    def save(self, *args, **kwargs):
        self.email = normalize_email(self.email)
        self.name = (self.name or '').strip()
        self.phone = (self.phone or '').strip()
        super().save(*args, **kwargs)

    def __str__(self):
        return f'{self.name} <{self.email}> [{self.status}]'


class LeadActivity(models.Model):
    """Audit trail recording every status change on a Lead."""

    lead = models.ForeignKey(
        Lead,
        on_delete=models.CASCADE,
        related_name='activities',
    )
    previous_status = models.CharField(
        max_length=20,
        choices=Lead.Status.choices,
        null=True,
        blank=True,
    )
    new_status = models.CharField(
        max_length=20,
        choices=Lead.Status.choices,
    )
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='lead_status_changes',
    )
    note = models.CharField(max_length=255, blank=True, default='')
    changed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-changed_at']
        verbose_name = 'Lead Activity'
        verbose_name_plural = 'Lead Activities'

    def __str__(self):
        prev = self.previous_status or 'Created'
        return f'Lead #{self.lead_id}: {prev} -> {self.new_status}'


class FollowUp(models.Model):
    """Scheduled follow-up notes and reminder dates for a Lead."""

    lead = models.ForeignKey(
        Lead,
        on_delete=models.CASCADE,
        related_name='follow_ups',
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='created_follow_ups',
    )
    note = models.TextField()
    follow_up_date = models.DateField()
    is_completed = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['is_completed', 'follow_up_date', '-created_at']
        verbose_name = 'Follow-up'
        verbose_name_plural = 'Follow-ups'
        indexes = [
            models.Index(fields=['follow_up_date', 'is_completed']),
        ]

    @property
    def is_overdue(self) -> bool:
        return (not self.is_completed) and (self.follow_up_date < timezone.localdate())

    def __str__(self):
        status = 'Done' if self.is_completed else ('Overdue' if self.is_overdue else 'Scheduled')
        return f'Follow-up for Lead #{self.lead_id} on {self.follow_up_date} ({status})'
