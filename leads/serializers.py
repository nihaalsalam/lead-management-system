"""DRF Serializers for authentication, leads, activity history, and follow-ups."""

from django.contrib.auth import authenticate, get_user_model
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Q
from rest_framework import serializers

from leads.models import FollowUp, Lead, LeadActivity
from leads.permissions import get_user_role, is_admin_user
from leads.validators import validate_lead_email, validate_phone_number

User = get_user_model()


class UserSummarySerializer(serializers.ModelSerializer):
    """Lightweight representation of a CRM user including their role."""

    full_name = serializers.SerializerMethodField()
    role = serializers.SerializerMethodField()
    role_display = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'first_name', 'last_name', 'full_name', 'role', 'role_display']

    def get_full_name(self, obj):
        name = f'{obj.first_name} {obj.last_name}'.strip()
        return name or obj.username

    def get_role(self, obj):
        return get_user_role(obj)

    def get_role_display(self, obj):
        return 'Admin' if is_admin_user(obj) else 'Sales Executive'


class LoginSerializer(serializers.Serializer):
    """Authenticates a user by username or email plus password."""

    username = serializers.CharField(
        required=True,
        allow_blank=False,
        error_messages={'required': 'Username or email is required.', 'blank': 'Username or email is required.'},
    )
    password = serializers.CharField(
        required=True,
        write_only=True,
        trim_whitespace=False,
        error_messages={'required': 'Password is required.', 'blank': 'Password is required.'},
    )

    def validate(self, attrs):
        identifier = attrs['username'].strip()
        password = attrs['password']

        user = authenticate(username=identifier, password=password)

        # Allow signing in with email address as well as username
        if user is None and '@' in identifier:
            matched_user = User.objects.filter(email__iexact=identifier).first()
            if matched_user:
                user = authenticate(username=matched_user.username, password=password)

        if user is None:
            raise serializers.ValidationError('Invalid username/email or password.')
        if not user.is_active:
            raise serializers.ValidationError('This account has been deactivated. Contact your administrator.')

        attrs['user'] = user
        return attrs


class LeadActivitySerializer(serializers.ModelSerializer):
    changed_by_name = serializers.SerializerMethodField()
    changed_by_username = serializers.CharField(source='changed_by.username', read_only=True, default=None)
    lead_name = serializers.CharField(source='lead.name', read_only=True)

    class Meta:
        model = LeadActivity
        fields = [
            'id',
            'lead',
            'lead_name',
            'previous_status',
            'new_status',
            'changed_by',
            'changed_by_username',
            'changed_by_name',
            'note',
            'changed_at',
        ]
        read_only_fields = fields

    def get_changed_by_name(self, obj):
        if not obj.changed_by:
            return 'System'
        name = f'{obj.changed_by.first_name} {obj.changed_by.last_name}'.strip()
        return name or obj.changed_by.username


class FollowUpSerializer(serializers.ModelSerializer):
    created_by_name = serializers.SerializerMethodField()
    lead_name = serializers.CharField(source='lead.name', read_only=True)
    lead_email = serializers.CharField(source='lead.email', read_only=True)
    is_overdue = serializers.BooleanField(read_only=True)

    class Meta:
        model = FollowUp
        fields = [
            'id',
            'lead',
            'lead_name',
            'lead_email',
            'created_by',
            'created_by_name',
            'note',
            'follow_up_date',
            'is_completed',
            'is_overdue',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'lead', 'created_by', 'is_overdue', 'created_at', 'updated_at']
        extra_kwargs = {
            'note': {
                'error_messages': {
                    'required': 'Please enter a follow-up note.',
                    'blank': 'Follow-up note cannot be empty.',
                }
            },
            'follow_up_date': {
                'error_messages': {
                    'required': 'Please select a follow-up date.',
                    'invalid': 'Please enter a valid date (YYYY-MM-DD).',
                }
            },
        }

    def validate_note(self, value):
        cleaned = (value or '').strip()
        if len(cleaned) < 2:
            raise serializers.ValidationError('Follow-up note must be at least 2 characters long.')
        return cleaned

    def get_created_by_name(self, obj):
        if not obj.created_by:
            return 'System'
        name = f'{obj.created_by.first_name} {obj.created_by.last_name}'.strip()
        return name or obj.created_by.username


class LeadSerializer(serializers.ModelSerializer):
    """Serializer for listing, creating, and updating Leads with strict validation."""

    assigned_to_detail = UserSummarySerializer(source='assigned_to', read_only=True)
    created_by_name = serializers.SerializerMethodField()
    has_overdue_followup = serializers.SerializerMethodField()
    next_followup_date = serializers.SerializerMethodField()
    followup_count = serializers.SerializerMethodField()

    class Meta:
        model = Lead
        fields = [
            'id',
            'name',
            'email',
            'phone',
            'source',
            'status',
            'assigned_to',
            'assigned_to_detail',
            'created_by',
            'created_by_name',
            'has_overdue_followup',
            'next_followup_date',
            'followup_count',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_by', 'created_at', 'updated_at']
        # Remove default unique validator so our case-insensitive validator returns one clean message
        extra_kwargs = {
            'name': {
                'error_messages': {
                    'required': 'Lead name is required.',
                    'blank': 'Lead name cannot be blank.',
                }
            },
            'email': {
                'validators': [],
                'error_messages': {
                    'required': 'Email address is required.',
                    'blank': 'Email address cannot be blank.',
                    'invalid': 'Please enter a valid email address.',
                },
            },
            'phone': {
                'validators': [],
                'error_messages': {
                    'required': 'Phone number is required.',
                    'blank': 'Phone number cannot be blank.',
                },
            },
            'source': {
                'error_messages': {
                    'invalid_choice': 'Source must be one of: Website, Social Media, Referral.',
                }
            },
            'status': {
                'error_messages': {
                    'invalid_choice': 'Status must be one of: New, Contacted, Converted, Lost.',
                }
            },
        }

    def validate_name(self, value):
        cleaned = (value or '').strip()
        if len(cleaned) < 2:
            raise serializers.ValidationError('Name must be at least 2 characters long.')
        return cleaned

    def validate_email(self, value):
        try:
            email = validate_lead_email(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages[0]) from exc

        qs = Lead.objects.filter(email__iexact=email)
        if self.instance is not None:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError(
                'A lead with this email address already exists.'
            )
        return email

    def validate_phone(self, value):
        try:
            return validate_phone_number(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages[0]) from exc

    def validate_assigned_to(self, value):
        if value is None:
            return None
        if not value.is_active:
            raise serializers.ValidationError('Cannot assign a lead to an inactive user.')
        return value

    def validate(self, attrs):
        request = self.context.get('request')
        user = getattr(request, 'user', None)

        # Prevent Sales Executives from reassigning leads to other users
        if user and not is_admin_user(user) and 'assigned_to' in attrs:
            requested_assignee = attrs['assigned_to']
            if self.instance is not None:
                if requested_assignee and requested_assignee.id != self.instance.assigned_to_id:
                    raise serializers.ValidationError(
                        {'assigned_to': 'Only Admin users can reassign leads.'}
                    )
                if requested_assignee is None and self.instance.assigned_to_id is not None:
                    raise serializers.ValidationError(
                        {'assigned_to': 'Only Admin users can unassign leads.'}
                    )
            else:
                if requested_assignee and requested_assignee.id != user.id:
                    raise serializers.ValidationError(
                        {'assigned_to': 'Only Admin users can assign leads to other employees.'}
                    )
        return attrs

    def get_created_by_name(self, obj):
        if not obj.created_by:
            return 'System'
        name = f'{obj.created_by.first_name} {obj.created_by.last_name}'.strip()
        return name or obj.created_by.username

    def get_has_overdue_followup(self, obj):
        annotated = getattr(obj, 'overdue_count', None)
        if annotated is not None:
            return annotated > 0
        return any(f.is_overdue for f in obj.follow_ups.all())

    def get_next_followup_date(self, obj):
        pending = [f.follow_up_date for f in obj.follow_ups.all() if not f.is_completed]
        if not pending:
            return None
        return min(pending).isoformat()

    def get_followup_count(self, obj):
        return obj.follow_ups.count()


class LeadDetailSerializer(LeadSerializer):
    """Extended serializer including full activity history and follow-ups."""

    activities = LeadActivitySerializer(many=True, read_only=True)
    follow_ups = FollowUpSerializer(many=True, read_only=True)

    class Meta(LeadSerializer.Meta):
        fields = LeadSerializer.Meta.fields + ['activities', 'follow_ups']


class LeadStatusUpdateSerializer(serializers.Serializer):
    """Focused serializer for quick status transitions from the leads table."""

    status = serializers.ChoiceField(
        choices=Lead.Status.choices,
        error_messages={
            'required': 'Status is required.',
            'invalid_choice': 'Status must be one of: New, Contacted, Converted, Lost.',
        },
    )
    note = serializers.CharField(required=False, allow_blank=True, max_length=255, default='')
