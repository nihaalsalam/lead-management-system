"""Django Admin configuration for Lead Management System."""

from django.contrib import admin
from django.contrib.auth import get_user_model
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from leads.models import FollowUp, Lead, LeadActivity, UserProfile

User = get_user_model()


class UserProfileInline(admin.StackedInline):
    model = UserProfile
    can_delete = False
    verbose_name_plural = 'CRM Role'
    fields = ('role',)


class UserAdmin(BaseUserAdmin):
    inlines = (UserProfileInline,)
    list_display = ('username', 'email', 'first_name', 'last_name', 'get_role', 'is_staff', 'is_active')

    @admin.display(description='CRM Role')
    def get_role(self, obj):
        if obj.is_superuser:
            return 'Admin'
        profile = getattr(obj, 'profile', None)
        return profile.get_role_display() if profile else 'Sales Executive'


# Re-register User admin with role inline
admin.site.unregister(User)
admin.site.register(User, UserAdmin)


class LeadActivityInline(admin.TabularInline):
    model = LeadActivity
    extra = 0
    readonly_fields = ('previous_status', 'new_status', 'changed_by', 'note', 'changed_at')
    can_delete = False


class FollowUpInline(admin.TabularInline):
    model = FollowUp
    extra = 0
    fields = ('follow_up_date', 'note', 'is_completed', 'created_by')
    readonly_fields = ('created_by',)


@admin.register(Lead)
class LeadAdmin(admin.ModelAdmin):
    list_display = ('name', 'email', 'phone', 'source', 'status', 'assigned_to', 'created_at')
    list_filter = ('status', 'source', 'assigned_to', 'created_at')
    search_fields = ('name', 'email', 'phone')
    readonly_fields = ('created_at', 'updated_at', 'created_by')
    inlines = (FollowUpInline, LeadActivityInline)

    def save_model(self, request, obj, form, change):
        previous_status = None
        if change and obj.pk:
            previous_status = Lead.objects.filter(pk=obj.pk).values_list('status', flat=True).first()
        else:
            obj.created_by = request.user
        super().save_model(request, obj, form, change)
        if not change:
            LeadActivity.objects.create(
                lead=obj,
                previous_status=None,
                new_status=obj.status,
                changed_by=request.user,
                note='Lead created via Django Admin',
            )
        elif previous_status and previous_status != obj.status:
            LeadActivity.objects.create(
                lead=obj,
                previous_status=previous_status,
                new_status=obj.status,
                changed_by=request.user,
                note='Status updated via Django Admin',
            )


@admin.register(LeadActivity)
class LeadActivityAdmin(admin.ModelAdmin):
    list_display = ('lead', 'previous_status', 'new_status', 'changed_by', 'changed_at')
    list_filter = ('new_status', 'changed_at')
    search_fields = ('lead__name', 'lead__email', 'note')
    readonly_fields = ('lead', 'previous_status', 'new_status', 'changed_by', 'note', 'changed_at')


@admin.register(FollowUp)
class FollowUpAdmin(admin.ModelAdmin):
    list_display = ('lead', 'follow_up_date', 'is_completed', 'created_by', 'created_at')
    list_filter = ('is_completed', 'follow_up_date')
    search_fields = ('lead__name', 'lead__email', 'note')
