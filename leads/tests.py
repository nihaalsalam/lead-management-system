"""Comprehensive DRF API test suite for the Lead Management System."""

import csv
import io
from datetime import timedelta
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.authtoken.models import Token
from rest_framework.test import APITestCase

from leads.models import FollowUp, Lead, LeadActivity, UserProfile

User = get_user_model()


class LeadManagementAPITests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username='admin_user',
            email='admin@example.com',
            password='StrongTestPassword!1',
            first_name='Admin',
            last_name='One',
            is_staff=True,
        )
        self.admin.profile.role = UserProfile.Role.ADMIN
        self.admin.profile.save()

        self.exec1 = User.objects.create_user(
            username='exec_one',
            email='exec1@example.com',
            password='StrongTestPassword!2',
            first_name='Priya',
            last_name='Nair',
        )
        self.exec2 = User.objects.create_user(
            username='exec_two',
            email='exec2@example.com',
            password='StrongTestPassword!3',
            first_name='Rohan',
            last_name='Verma',
        )

        self.admin_token = Token.objects.create(user=self.admin)
        self.exec1_token = Token.objects.create(user=self.exec1)
        self.exec2_token = Token.objects.create(user=self.exec2)

        self.lead_exec1 = Lead.objects.create(
            name='Alice Wonder',
            email='alice@acme.com',
            phone='+91 98765 43210',
            source=Lead.Source.WEBSITE,
            status=Lead.Status.NEW,
            assigned_to=self.exec1,
            created_by=self.admin,
        )
        self.lead_exec2 = Lead.objects.create(
            name='Bob Builder',
            email='bob@construction.io',
            phone='+1 555-234-5678',
            source=Lead.Source.REFERRAL,
            status=Lead.Status.CONTACTED,
            assigned_to=self.exec2,
            created_by=self.admin,
        )
        self.lead_unassigned = Lead.objects.create(
            name='Charlie Brown',
            email='charlie@peanuts.org',
            phone='9845012345',
            source=Lead.Source.SOCIAL_MEDIA,
            status=Lead.Status.CONVERTED,
            assigned_to=None,
            created_by=self.admin,
        )

    def auth_as(self, token):
        self.client.credentials(HTTP_AUTHORIZATION=f'Token {token.key}')

    # 1. Authentication Tests
    def test_unauthenticated_requests_are_rejected(self):
        self.client.credentials()
        self.assertEqual(self.client.get('/api/leads/').status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self.client.get('/api/dashboard/stats/').status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self.client.get('/api/auth/me/').status_code, status.HTTP_401_UNAUTHORIZED)

    def test_login_with_username_and_email(self):
        res_user = self.client.post(
            '/api/auth/login/',
            {'username': 'admin_user', 'password': 'StrongTestPassword!1'},
            format='json',
        )
        self.assertEqual(res_user.status_code, status.HTTP_200_OK)
        self.assertIn('token', res_user.data)
        self.assertEqual(res_user.data['user']['role'], 'ADMIN')

        res_email = self.client.post(
            '/api/auth/login/',
            {'username': 'exec1@example.com', 'password': 'StrongTestPassword!2'},
            format='json',
        )
        self.assertEqual(res_email.status_code, status.HTTP_200_OK)
        self.assertEqual(res_email.data['user']['role'], 'SALES_EXECUTIVE')

    def test_login_with_invalid_password_fails(self):
        res = self.client.post(
            '/api/auth/login/',
            {'username': 'admin_user', 'password': 'WrongPassword'},
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_logout_revokes_token(self):
        temp_token = Token.objects.create(
            user=User.objects.create_user(username='temp', password='TempPassword!1')
        )
        self.auth_as(temp_token)
        res = self.client.post('/api/auth/logout/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(self.client.get('/api/auth/me/').status_code, status.HTTP_401_UNAUTHORIZED)

    # 2. CRUD & Role Permissions
    def test_admin_can_crud_all_leads(self):
        self.auth_as(self.admin_token)

        # List all 3
        list_res = self.client.get('/api/leads/')
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        self.assertEqual(list_res.data['count'], 3)

        # Create
        create_res = self.client.post(
            '/api/leads/',
            {
                'name': 'Diana Prince',
                'email': 'Diana@Themyscira.io',
                'phone': '+91 99887 76655',
                'source': 'Referral',
                'status': 'New',
                'assigned_to': self.exec1.id,
            },
            format='json',
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        new_id = create_res.data['id']
        self.assertEqual(create_res.data['email'], 'diana@themyscira.io')

        # Retrieve
        detail_res = self.client.get(f'/api/leads/{new_id}/')
        self.assertEqual(detail_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(detail_res.data['activities']), 1)

        # Update
        patch_res = self.client.patch(
            f'/api/leads/{new_id}/',
            {'status': 'Contacted'},
            format='json',
        )
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        self.assertEqual(LeadActivity.objects.filter(lead_id=new_id).count(), 2)

        # Delete
        del_res = self.client.delete(f'/api/leads/{new_id}/')
        self.assertEqual(del_res.status_code, status.HTTP_204_NO_CONTENT)

    def test_sales_executive_permissions_and_isolation(self):
        self.auth_as(self.exec1_token)

        # Sees ONLY assigned leads
        list_res = self.client.get('/api/leads/')
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        self.assertEqual(list_res.data['count'], 1)
        self.assertEqual(list_res.data['results'][0]['id'], self.lead_exec1.id)

        # Cannot access another executive's lead
        other_res = self.client.get(f'/api/leads/{self.lead_exec2.id}/')
        self.assertEqual(other_res.status_code, status.HTTP_404_NOT_FOUND)

        # Cannot create lead
        create_res = self.client.post(
            '/api/leads/',
            {
                'name': 'Unauthorized Lead',
                'email': 'unauth@test.com',
                'phone': '9876543210',
                'source': 'Website',
                'status': 'New',
            },
            format='json',
        )
        self.assertEqual(create_res.status_code, status.HTTP_403_FORBIDDEN)

        # Cannot delete even own assigned lead
        del_res = self.client.delete(f'/api/leads/{self.lead_exec1.id}/')
        self.assertEqual(del_res.status_code, status.HTTP_403_FORBIDDEN)

        # Cannot reassign lead
        reassign_res = self.client.patch(
            f'/api/leads/{self.lead_exec1.id}/',
            {'assigned_to': self.exec2.id},
            format='json',
        )
        self.assertEqual(reassign_res.status_code, status.HTTP_400_BAD_REQUEST)

        # Cannot list users
        self.assertEqual(self.client.get('/api/users/').status_code, status.HTTP_403_FORBIDDEN)

        # CAN update own assigned lead status
        status_res = self.client.patch(
            f'/api/leads/{self.lead_exec1.id}/status/',
            {'status': 'Contacted', 'note': 'Spoke over phone'},
            format='json',
        )
        self.assertEqual(status_res.status_code, status.HTTP_200_OK)
        self.assertEqual(status_res.data['status'], 'Contacted')
        self.assertEqual(status_res.data['activities'][0]['previous_status'], 'New')
        self.assertEqual(status_res.data['activities'][0]['new_status'], 'Contacted')
        self.assertEqual(status_res.data['activities'][0]['changed_by'], self.exec1.id)

    # 3. Validation Tests
    def test_duplicate_email_validation_case_insensitive(self):
        self.auth_as(self.admin_token)
        res = self.client.post(
            '/api/leads/',
            {
                'name': 'Duplicate Alice',
                'email': 'ALICE@ACME.COM',
                'phone': '9876500000',
                'source': 'Website',
                'status': 'New',
            },
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('email', res.data)

        # Updating same lead keeping its own email must succeed
        self_update = self.client.patch(
            f'/api/leads/{self.lead_exec1.id}/',
            {'email': 'alice@acme.com', 'name': 'Alice Updated'},
            format='json',
        )
        self.assertEqual(self_update.status_code, status.HTTP_200_OK)

    def test_invalid_email_and_phone_validation(self):
        self.auth_as(self.admin_token)
        res = self.client.post(
            '/api/leads/',
            {
                'name': 'Bad Contact',
                'email': 'not-an-email',
                'phone': 'abc-123',
                'source': 'Website',
                'status': 'New',
            },
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('email', res.data)
        self.assertIn('phone', res.data)

    # 4. Search, Filter & Pagination
    def test_search_filter_and_pagination(self):
        self.auth_as(self.admin_token)

        by_name = self.client.get('/api/leads/?search=Alice')
        self.assertEqual(by_name.data['count'], 1)
        self.assertEqual(by_name.data['results'][0]['email'], 'alice@acme.com')

        by_email = self.client.get('/api/leads/?search=construction.io')
        self.assertEqual(by_email.data['count'], 1)
        self.assertEqual(by_email.data['results'][0]['name'], 'Bob Builder')

        by_status = self.client.get('/api/leads/?status=Converted')
        self.assertEqual(by_status.data['count'], 1)
        self.assertEqual(by_status.data['results'][0]['name'], 'Charlie Brown')

        by_source = self.client.get('/api/leads/?source=Referral')
        self.assertEqual(by_source.data['count'], 1)
        self.assertEqual(by_source.data['results'][0]['name'], 'Bob Builder')

        paginated = self.client.get('/api/leads/?page=1&page_size=2')
        self.assertEqual(paginated.data['count'], 3)
        self.assertEqual(len(paginated.data['results']), 2)
        self.assertEqual(paginated.data['total_pages'], 2)
        self.assertIsNotNone(paginated.data['next'])

    # 5. Follow-ups & Overdue Detection
    def test_followup_creation_and_overdue_flag(self):
        self.auth_as(self.exec1_token)
        yesterday = (timezone.localdate() - timedelta(days=2)).isoformat()

        res = self.client.post(
            f'/api/leads/{self.lead_exec1.id}/follow-ups/',
            {'note': 'Call back with revised quote', 'follow_up_date': yesterday},
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(res.data['is_overdue'])
        followup_id = res.data['id']

        # Mark complete clears overdue
        done_res = self.client.patch(
            f'/api/follow-ups/{followup_id}/',
            {'is_completed': True},
            format='json',
        )
        self.assertEqual(done_res.status_code, status.HTTP_200_OK)
        self.assertFalse(done_res.data['is_overdue'])

    # 6. CSV Import & Export
    def test_csv_import_reports_valid_duplicate_and_invalid_rows(self):
        self.auth_as(self.admin_token)
        csv_content = (
            'name,email,phone,source,status,assigned_to\n'
            'New Lead One,new1@example.com,+91 98450 11111,Website,New,exec_one\n'
            'Dup DB Lead,alice@acme.com,9845022222,Website,New,\n'
            'Dup In File,new1@example.com,9845033333,Referral,New,\n'
            'Bad Email,bad-email,9845044444,Website,New,\n'
            'Bad Source,ok@example.com,9845055555,LinkedIn,New,\n'
        )
        uploaded = SimpleUploadedFile('leads.csv', csv_content.encode('utf-8'), content_type='text/csv')
        res = self.client.post('/api/leads/import-csv/', {'file': uploaded}, format='multipart')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['created_count'], 1)
        self.assertEqual(res.data['duplicate_count'], 2)
        self.assertEqual(res.data['invalid_count'], 2)
        self.assertEqual(res.data['failed_count'], 4)
        self.assertEqual(len(res.data['errors']), 4)

    def test_csv_import_forbidden_for_sales_exec(self):
        self.auth_as(self.exec1_token)
        uploaded = SimpleUploadedFile('leads.csv', b'name,email,phone\nA,a@b.com,1234567\n', content_type='text/csv')
        res = self.client.post('/api/leads/import-csv/', {'file': uploaded}, format='multipart')
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    def test_admin_can_reassign_lead_and_update_visibility(self):
        self.auth_as(self.admin_token)
        res = self.client.patch(
            f'/api/leads/{self.lead_exec1.id}/',
            {'assigned_to': self.exec2.id},
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['assigned_to'], self.exec2.id)

        # Previous executive loses access
        self.auth_as(self.exec1_token)
        self.assertEqual(self.client.get(f'/api/leads/{self.lead_exec1.id}/').status_code, status.HTTP_404_NOT_FOUND)

        # New executive gains access
        self.auth_as(self.exec2_token)
        self.assertEqual(self.client.get(f'/api/leads/{self.lead_exec1.id}/').status_code, status.HTTP_200_OK)

    def test_overdue_filter_returns_only_leads_with_overdue_followups(self):
        yesterday = (timezone.localdate() - timedelta(days=1)).isoformat()
        tomorrow = (timezone.localdate() + timedelta(days=1)).isoformat()
        FollowUp.objects.create(lead=self.lead_exec1, created_by=self.admin, note='Overdue call', follow_up_date=yesterday)
        FollowUp.objects.create(lead=self.lead_exec2, created_by=self.admin, note='Future call', follow_up_date=tomorrow)

        self.auth_as(self.admin_token)
        res = self.client.get('/api/leads/?overdue=true')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['count'], 1)
        self.assertEqual(res.data['results'][0]['id'], self.lead_exec1.id)
        self.assertTrue(res.data['results'][0]['has_overdue_followup'])

    def test_csv_import_rejects_missing_or_invalid_file(self):
        self.auth_as(self.admin_token)
        no_file_res = self.client.post('/api/leads/import-csv/', {}, format='multipart')
        self.assertEqual(no_file_res.status_code, status.HTTP_400_BAD_REQUEST)

        bad_ext = SimpleUploadedFile('notes.txt', b'hello', content_type='text/plain')
        bad_ext_res = self.client.post('/api/leads/import-csv/', {'file': bad_ext}, format='multipart')
        self.assertEqual(bad_ext_res.status_code, status.HTTP_400_BAD_REQUEST)

        missing_cols = SimpleUploadedFile('leads.csv', b'name,company\nAlice,Acme\n', content_type='text/csv')
        missing_cols_res = self.client.post('/api/leads/import-csv/', {'file': missing_cols}, format='multipart')
        self.assertEqual(missing_cols_res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_csv_export_respects_filters_and_roles(self):
        self.auth_as(self.admin_token)
        res_filtered = self.client.get('/api/leads/export-csv/?source=Referral&status=Contacted&search=Bob')
        self.assertEqual(res_filtered.status_code, status.HTTP_200_OK)
        self.assertIn('text/csv', res_filtered['Content-Type'])
        rows = list(csv.reader(io.StringIO(res_filtered.content.decode('utf-8'))))
        self.assertEqual(len(rows), 2)  # header + Bob Builder
        self.assertEqual(rows[1][1], 'bob@construction.io')

        self.auth_as(self.exec1_token)
        exec_export = self.client.get('/api/leads/export-csv/')
        exec_rows = list(csv.reader(io.StringIO(exec_export.content.decode('utf-8'))))
        self.assertEqual(len(exec_rows), 2)  # header + Alice Wonder

    # 7. Dashboard Stats
    def test_dashboard_stats_conversion_rate_and_scoping(self):
        self.auth_as(self.admin_token)
        res = self.client.get('/api/dashboard/stats/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['total_leads'], 3)
        self.assertEqual(res.data['status_counts']['Converted'], 1)
        self.assertEqual(res.data['conversion_rate'], 33.3)

        self.auth_as(self.exec1_token)
        exec_res = self.client.get('/api/dashboard/stats/')
        self.assertEqual(exec_res.data['total_leads'], 1)
        self.assertEqual(exec_res.data['conversion_rate'], 0.0)
