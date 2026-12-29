"""DRF Views for the Lead Management System API."""

import csv
import io
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction
from django.db.models import Count, Q
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.authtoken.models import Token
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from leads.models import FollowUp, Lead, LeadActivity
from leads.permissions import IsAdminOrAssignedExecutive, IsAdminRole, is_admin_user
from leads.serializers import (
    FollowUpSerializer,
    LeadActivitySerializer,
    LeadDetailSerializer,
    LeadSerializer,
    LeadStatusUpdateSerializer,
    LoginSerializer,
    UserSummarySerializer,
)
from leads.validators import (
    normalize_email,
    sanitize_csv_cell,
    validate_lead_email,
    validate_phone_number,
)

User = get_user_model()

VALID_SOURCES = {choice[0].lower(): choice[0] for choice in Lead.Source.choices}
VALID_STATUSES = {choice[0].lower(): choice[0] for choice in Lead.Status.choices}


def filter_leads_queryset(queryset, params):
    """Apply search, status, source, assignee, and overdue filters consistently."""
    search = params.get('search', '').strip()
    if search:
        queryset = queryset.filter(
            Q(name__icontains=search) | Q(email__icontains=search)
        )

    lead_status = params.get('status', '').strip()
    if lead_status and lead_status.lower() != 'all':
        canonical = VALID_STATUSES.get(lead_status.lower(), lead_status)
        queryset = queryset.filter(status=canonical)

    source = params.get('source', '').strip()
    if source and source.lower() != 'all':
        canonical = VALID_SOURCES.get(source.lower(), source)
        queryset = queryset.filter(source=canonical)

    assigned_to = params.get('assigned_to', '').strip()
    if assigned_to and assigned_to.lower() != 'all':
        if assigned_to.lower() == 'unassigned':
            queryset = queryset.filter(assigned_to__isnull=True)
        elif assigned_to.isdigit():
            queryset = queryset.filter(assigned_to_id=int(assigned_to))

    overdue = params.get('overdue', '').strip().lower()
    if overdue in ('true', '1', 'yes'):
        queryset = queryset.filter(overdue_count__gt=0)

    return queryset


class LoginView(APIView):
    """POST /api/auth/login/ - Returns DRF auth token and user profile."""

    permission_classes = [AllowAny]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data['user']
        token, _ = Token.objects.get_or_create(user=user)
        return Response(
            {
                'token': token.key,
                'user': UserSummarySerializer(user).data,
            },
            status=status.HTTP_200_OK,
        )


class LogoutView(APIView):
    """POST /api/auth/logout/ - Revokes the authenticated user's token."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        if request.auth:
            request.auth.delete()
        return Response({'detail': 'Logged out successfully.'}, status=status.HTTP_200_OK)


class CurrentUserView(APIView):
    """GET /api/auth/me/ - Returns the logged-in user profile and role."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(UserSummarySerializer(request.user).data, status=status.HTTP_200_OK)


class UserListView(APIView):
    """GET /api/users/ - Admin-only list of active users for lead assignment."""

    permission_classes = [IsAdminRole]

    def get(self, request):
        users = User.objects.filter(is_active=True).select_related('profile').order_by('first_name', 'username')
        return Response(UserSummarySerializer(users, many=True).data, status=status.HTTP_200_OK)


class DashboardStatsView(APIView):
    """GET /api/dashboard/stats/ - Aggregated CRM analytics scoped by user role."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        today = timezone.localdate()

        leads_qs = Lead.objects.all()
        if not is_admin_user(user):
            leads_qs = leads_qs.filter(assigned_to=user)

        total_leads = leads_qs.count()

        # Status breakdown (always include all 4 statuses even when 0)
        raw_status = {
            row['status']: row['total']
            for row in leads_qs.values('status').annotate(total=Count('id'))
        }
        status_counts = {
            label: raw_status.get(label, 0)
            for label, _ in Lead.Status.choices
        }

        # Source breakdown (always include all 3 sources even when 0)
        raw_source = {
            row['source']: row['total']
            for row in leads_qs.values('source').annotate(total=Count('id'))
        }
        source_counts = {
            label: raw_source.get(label, 0)
            for label, _ in Lead.Source.choices
        }

        converted_count = status_counts.get(Lead.Status.CONVERTED, 0)
        conversion_rate = round((converted_count / total_leads) * 100, 1) if total_leads > 0 else 0.0

        # Follow-ups scoped to visible leads
        followups_qs = FollowUp.objects.filter(lead__in=leads_qs, is_completed=False).select_related('lead', 'created_by')
        overdue_followups_count = followups_qs.filter(follow_up_date__lt=today).count()
        upcoming_followups = followups_qs.order_by('follow_up_date', '-created_at')[:6]

        # Recent activities scoped to visible leads
        recent_activities = (
            LeadActivity.objects.filter(lead__in=leads_qs)
            .select_related('lead', 'changed_by')
            .order_by('-changed_at')[:6]
        )

        return Response(
            {
                'total_leads': total_leads,
                'status_counts': status_counts,
                'source_counts': source_counts,
                'conversion_rate': conversion_rate,
                'overdue_followups_count': overdue_followups_count,
                'upcoming_followups': FollowUpSerializer(upcoming_followups, many=True).data,
                'recent_activities': LeadActivitySerializer(recent_activities, many=True).data,
            },
            status=status.HTTP_200_OK,
        )


class LeadViewSet(viewsets.ModelViewSet):
    """Complete CRUD + Search/Filter/Pagination + Status History + Follow-ups + CSV Import/Export."""

    parser_classes = [JSONParser, MultiPartParser, FormParser]
    permission_classes = [IsAuthenticated, IsAdminOrAssignedExecutive]

    def get_queryset(self):
        today = timezone.localdate()
        qs = (
            Lead.objects.select_related('assigned_to', 'assigned_to__profile', 'created_by')
            .prefetch_related('follow_ups', 'activities', 'activities__changed_by')
            .annotate(
                overdue_count=Count(
                    'follow_ups',
                    filter=Q(follow_ups__is_completed=False, follow_ups__follow_up_date__lt=today),
                )
            )
            .order_by('-created_at')
        )
        if not is_admin_user(self.request.user):
            qs = qs.filter(assigned_to=self.request.user)
        return filter_leads_queryset(qs, self.request.query_params)

    def get_serializer_class(self):
        if self.action == 'retrieve':
            return LeadDetailSerializer
        return LeadSerializer

    def create(self, request, *args, **kwargs):
        # Only Admins can create leads according to the RBAC matrix
        if not is_admin_user(request.user):
            return Response(
                {'detail': 'Only Admin users can create new leads.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        return super().create(request, *args, **kwargs)

    def perform_create(self, serializer):
        lead = serializer.save(created_by=self.request.user)
        LeadActivity.objects.create(
            lead=lead,
            previous_status=None,
            new_status=lead.status,
            changed_by=self.request.user,
            note='Lead created',
        )

    def perform_update(self, serializer):
        previous_status = serializer.instance.status
        lead = serializer.save()
        if previous_status != lead.status:
            LeadActivity.objects.create(
                lead=lead,
                previous_status=previous_status,
                new_status=lead.status,
                changed_by=self.request.user,
                note='Status updated via edit form',
            )

    def destroy(self, request, *args, **kwargs):
        if not is_admin_user(request.user):
            return Response(
                {'detail': 'Only Admin users can delete leads.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        return super().destroy(request, *args, **kwargs)

    @action(detail=True, methods=['patch'], url_path='status')
    def update_status(self, request, pk=None):
        """PATCH /api/leads/<id>/status/ - Quick status change with activity logging."""
        lead = self.get_object()
        serializer = LeadStatusUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        new_status = serializer.validated_data['status']
        note = serializer.validated_data.get('note', '').strip()
        previous_status = lead.status

        if previous_status == new_status:
            return Response(LeadDetailSerializer(lead, context={'request': request}).data)

        with transaction.atomic():
            lead.status = new_status
            lead.save(update_fields=['status', 'updated_at'])
            LeadActivity.objects.create(
                lead=lead,
                previous_status=previous_status,
                new_status=new_status,
                changed_by=request.user,
                note=note or f'Status changed from {previous_status} to {new_status}',
            )

        lead.refresh_from_db()
        return Response(LeadDetailSerializer(lead, context={'request': request}).data)

    @action(detail=True, methods=['get'], url_path='activities')
    def activities(self, request, pk=None):
        """GET /api/leads/<id>/activities/ - Returns status change history for a lead."""
        lead = self.get_object()
        qs = lead.activities.select_related('changed_by').order_by('-changed_at')
        return Response(LeadActivitySerializer(qs, many=True).data)

    @action(detail=True, methods=['get', 'post'], url_path='follow-ups')
    def follow_ups(self, request, pk=None):
        """GET/POST /api/leads/<id>/follow-ups/ - List or create follow-up notes for a lead."""
        lead = self.get_object()
        if request.method == 'GET':
            qs = lead.follow_ups.select_related('created_by').order_by('is_completed', 'follow_up_date', '-created_at')
            return Response(FollowUpSerializer(qs, many=True).data)

        serializer = FollowUpSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        follow_up = serializer.save(lead=lead, created_by=request.user)
        return Response(FollowUpSerializer(follow_up).data, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=['get'], url_path='export-csv')
    def export_csv(self, request):
        """GET /api/leads/export-csv/ - Exports currently filtered leads as CSV."""
        qs = self.get_queryset().select_related('assigned_to')

        response = HttpResponse(content_type='text/csv; charset=utf-8')
        timestamp = timezone.localtime().strftime('%Y%m%d_%H%M%S')
        response['Content-Disposition'] = f'attachment; filename="leads_export_{timestamp}.csv"'

        writer = csv.writer(response)
        writer.writerow(['Name', 'Email', 'Phone', 'Source', 'Status', 'Assigned To', 'Created At'])

        for lead in qs:
            assigned_name = ''
            if lead.assigned_to:
                full = f'{lead.assigned_to.first_name} {lead.assigned_to.last_name}'.strip()
                assigned_name = full or lead.assigned_to.username
            created_str = timezone.localtime(lead.created_at).strftime('%Y-%m-%d %H:%M')
            writer.writerow([
                sanitize_csv_cell(lead.name),
                sanitize_csv_cell(lead.email),
                sanitize_csv_cell(lead.phone, is_phone=True),
                sanitize_csv_cell(lead.source),
                sanitize_csv_cell(lead.status),
                sanitize_csv_cell(assigned_name),
                created_str,
            ])

        return response

    @action(detail=False, methods=['post'], url_path='import-csv')
    def import_csv(self, request):
        """POST /api/leads/import-csv/ - Admin-only CSV upload with row-by-row validation."""
        if not is_admin_user(request.user):
            return Response(
                {'detail': 'Only Admin users can import leads from CSV.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        uploaded_file = request.FILES.get('file')
        if not uploaded_file:
            return Response(
                {'detail': 'Please upload a CSV file using the "file" field.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not uploaded_file.name.lower().endswith('.csv'):
            return Response(
                {'detail': 'Invalid file format. Please upload a .csv file.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if uploaded_file.size > 5 * 1024 * 1024:
            return Response(
                {'detail': 'CSV file is too large. Maximum allowed size is 5 MB.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            decoded = uploaded_file.read().decode('utf-8-sig')
        except UnicodeDecodeError:
            return Response(
                {'detail': 'Could not read CSV file. Please save it with UTF-8 encoding.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        reader = csv.DictReader(io.StringIO(decoded))
        if not reader.fieldnames:
            return Response(
                {'detail': 'The uploaded CSV file is empty or missing a header row.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Normalize header keys (strip & lowercase)
        header_map = {col.strip().lower(): col for col in reader.fieldnames if col}
        required_headers = {'name', 'email', 'phone'}
        missing = sorted(required_headers - set(header_map.keys()))
        if missing:
            return Response(
                {
                    'detail': f'Missing required CSV column(s): {", ".join(missing)}.',
                    'expected_columns': ['name', 'email', 'phone', 'source', 'status', 'assigned_to'],
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        existing_emails = set(
            Lead.objects.values_list('email', flat=True)
        )
        existing_emails_ci = {e.lower() for e in existing_emails}
        seen_in_file = set()

        # Lookup active users by username or email for optional assigned_to column
        active_users = User.objects.filter(is_active=True)
        users_by_key = {}
        for u in active_users:
            users_by_key[u.username.lower()] = u
            if u.email:
                users_by_key[u.email.lower()] = u

        created_count = 0
        duplicate_count = 0
        invalid_count = 0
        errors = []

        for idx, raw_row in enumerate(reader, start=2):
            row = {k.strip().lower(): (v or '').strip() for k, v in raw_row.items() if k}
            # Skip completely blank trailing lines
            if not any(row.values()):
                continue

            name = row.get('name', '')
            raw_email = row.get('email', '')
            raw_phone = row.get('phone', '')
            raw_source = row.get('source', '') or Lead.Source.WEBSITE
            raw_status = row.get('status', '') or Lead.Status.NEW
            raw_assignee = row.get('assigned_to', '')

            row_errors = []
            if len(name) < 2:
                row_errors.append('Name must be at least 2 characters.')

            email = normalize_email(raw_email)
            try:
                email = validate_lead_email(raw_email)
            except DjangoValidationError as exc:
                row_errors.append(exc.messages[0])

            try:
                phone = validate_phone_number(raw_phone)
            except DjangoValidationError as exc:
                row_errors.append(exc.messages[0])

            canonical_source = VALID_SOURCES.get(raw_source.lower())
            if not canonical_source:
                row_errors.append(
                    f'Invalid source "{raw_source}". Use Website, Social Media, or Referral.'
                )

            canonical_status = VALID_STATUSES.get(raw_status.lower())
            if not canonical_status:
                row_errors.append(
                    f'Invalid status "{raw_status}". Use New, Contacted, Converted, or Lost.'
                )

            assigned_user = None
            if raw_assignee:
                assigned_user = users_by_key.get(raw_assignee.lower())
                if not assigned_user:
                    row_errors.append(
                        f'Assignee "{raw_assignee}" not found (use username or email).'
                    )

            if row_errors:
                invalid_count += 1
                errors.append({
                    'row': idx,
                    'email': raw_email or '(blank)',
                    'type': 'invalid',
                    'reason': ' '.join(row_errors),
                })
                continue

            # Check duplicate email in database or earlier in the same CSV
            if email in existing_emails_ci or email in seen_in_file:
                duplicate_count += 1
                reason = (
                    'Email already exists in the database.'
                    if email in existing_emails_ci
                    else 'Duplicate email within this CSV file.'
                )
                errors.append({
                    'row': idx,
                    'email': email,
                    'type': 'duplicate',
                    'reason': reason,
                })
                continue

            try:
                with transaction.atomic():
                    lead = Lead.objects.create(
                        name=name,
                        email=email,
                        phone=phone,
                        source=canonical_source,
                        status=canonical_status,
                        assigned_to=assigned_user,
                        created_by=request.user,
                    )
                    LeadActivity.objects.create(
                        lead=lead,
                        previous_status=None,
                        new_status=lead.status,
                        changed_by=request.user,
                        note=f'Imported from CSV ({uploaded_file.name})',
                    )
                seen_in_file.add(email)
                existing_emails_ci.add(email)
                created_count += 1
            except IntegrityError:
                duplicate_count += 1
                errors.append({
                    'row': idx,
                    'email': email,
                    'type': 'duplicate',
                    'reason': 'Email already exists in the database.',
                })

        return Response(
            {
                'created_count': created_count,
                'duplicate_count': duplicate_count,
                'invalid_count': invalid_count,
                'failed_count': duplicate_count + invalid_count,
                'total_processed': created_count + duplicate_count + invalid_count,
                'errors': errors,
            },
            status=status.HTTP_200_OK,
        )


class FollowUpDetailView(APIView):
    """PATCH/DELETE /api/follow-ups/<pk>/ - Update or delete an individual follow-up."""

    permission_classes = [IsAuthenticated]

    def get_object(self, request, pk):
        follow_up = get_object_or_404(FollowUp.objects.select_related('lead'), pk=pk)
        if not is_admin_user(request.user) and follow_up.lead.assigned_to_id != request.user.id:
            return None
        return follow_up

    def patch(self, request, pk):
        follow_up = self.get_object(request, pk)
        if follow_up is None:
            return Response(
                {'detail': 'You do not have permission to modify this follow-up.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        serializer = FollowUpSerializer(follow_up, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    def delete(self, request, pk):
        follow_up = self.get_object(request, pk)
        if follow_up is None:
            return Response(
                {'detail': 'You do not have permission to delete this follow-up.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        follow_up.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
