"""Management command to populate realistic sample CRM data for local demos.

Passwords are NEVER hardcoded. Supply them via environment variables:
    DEMO_ADMIN_PASSWORD, DEMO_EXEC1_PASSWORD, DEMO_EXEC2_PASSWORD
or the command will generate strong random passwords and print them once.
"""

import os
import secrets
from datetime import timedelta
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.utils import timezone

from leads.models import FollowUp, Lead, LeadActivity, UserProfile

User = get_user_model()


class Command(BaseCommand):
    help = 'Seed sample Admin/Sales Executive users, leads, activity logs, and follow-ups.'

    def handle(self, *args, **options):
        generated_credentials = []

        def get_or_create_user(username, email, first_name, last_name, role, env_var, is_staff=False, is_superuser=False):
            user = User.objects.filter(username=username).first()
            if user:
                profile, _ = UserProfile.objects.get_or_create(user=user)
                if profile.role != role:
                    profile.role = role
                    profile.save(update_fields=['role'])
                self.stdout.write(f'User "{username}" already exists (kept existing password).')
                return user

            password = os.getenv(env_var)
            if not password:
                password = secrets.token_urlsafe(12)
                generated_credentials.append((role, username, email, password))

            user = User.objects.create_user(
                username=username,
                email=email,
                password=password,
                first_name=first_name,
                last_name=last_name,
                is_staff=is_staff,
                is_superuser=is_superuser,
            )
            profile, _ = UserProfile.objects.get_or_create(user=user)
            profile.role = role
            profile.save(update_fields=['role'])
            return user

        admin = get_or_create_user(
            username='admin_demo',
            email='admin@adstracrm.local',
            first_name='Aarav',
            last_name='Menon',
            role=UserProfile.Role.ADMIN,
            env_var='DEMO_ADMIN_PASSWORD',
            is_staff=True,
            is_superuser=True,
        )
        exec1 = get_or_create_user(
            username='priya_sales',
            email='priya@adstracrm.local',
            first_name='Priya',
            last_name='Nair',
            role=UserProfile.Role.SALES_EXECUTIVE,
            env_var='DEMO_EXEC1_PASSWORD',
        )
        exec2 = get_or_create_user(
            username='rohan_sales',
            email='rohan@adstracrm.local',
            first_name='Rohan',
            last_name='Verma',
            role=UserProfile.Role.SALES_EXECUTIVE,
            env_var='DEMO_EXEC2_PASSWORD',
        )

        today = timezone.localdate()

        sample_leads = [
            ('Ananya Sharma', 'ananya.sharma@brightlabs.in', '+91 98450 11223', Lead.Source.WEBSITE, Lead.Status.CONVERTED, exec1, -2, False),
            ('Vikram Patel', 'vikram.patel@nexustech.io', '+91 98201 44556', Lead.Source.REFERRAL, Lead.Status.CONTACTED, exec1, -3, False),
            ('Meera Krishnan', 'meera.k@solarisdigital.com', '+91 94471 77889', Lead.Source.SOCIAL_MEDIA, Lead.Status.NEW, exec1, 2, False),
            ('Kabir Deshmukh', 'kabir@vertexcloud.in', '+91 97650 33445', Lead.Source.WEBSITE, Lead.Status.CONTACTED, exec2, -1, False),
            ('Sneha Reddy', 'sneha.reddy@pixelcraft.co', '+91 90001 88990', Lead.Source.REFERRAL, Lead.Status.CONVERTED, exec2, 4, True),
            ('Arjun Malhotra', 'arjun.m@finbridge.org', '+91 98111 22334', Lead.Source.SOCIAL_MEDIA, Lead.Status.LOST, exec2, 0, True),
            ('Divya Iyer', 'divya.iyer@keralaventures.in', '+91 98950 55667', Lead.Source.WEBSITE, Lead.Status.NEW, exec1, 1, False),
            ('Siddharth Rao', 'sid.rao@orbitlogistics.com', '+91 96112 99001', Lead.Source.REFERRAL, Lead.Status.CONTACTED, exec1, 3, False),
            ('Nisha Kapoor', 'nisha@bloomretail.in', '+91 98330 66778', Lead.Source.SOCIAL_MEDIA, Lead.Status.CONVERTED, exec2, -5, True),
            ('Karan Bhatia', 'karan.bhatia@apexbuild.in', '+91 99202 12345', Lead.Source.WEBSITE, Lead.Status.NEW, None, 2, False),
            ('Pooja Hegde', 'pooja.h@coastalmedia.in', '+91 98440 43210', Lead.Source.SOCIAL_MEDIA, Lead.Status.CONTACTED, exec2, -4, False),
            ('Rahul Joshi', 'rahul.joshi@cloudscale.io', '+91 97400 56789', Lead.Source.REFERRAL, Lead.Status.LOST, exec1, 0, True),
            ('Tanvi Kulkarni', 'tanvi@emeraldhealth.in', '+91 98801 65432', Lead.Source.WEBSITE, Lead.Status.CONVERTED, exec1, 5, True),
            ('Nikhil Menon', 'nikhil.m@infostack.co', '+91 94460 11992', Lead.Source.REFERRAL, Lead.Status.NEW, None, 3, False),
        ]

        created_leads_count = 0
        for name, email, phone, source, status_val, assignee, offset_days, is_done in sample_leads:
            lead, created = Lead.objects.get_or_create(
                email=email,
                defaults={
                    'name': name,
                    'phone': phone,
                    'source': source,
                    'status': status_val,
                    'assigned_to': assignee,
                    'created_by': admin,
                },
            )
            if not created:
                continue

            created_leads_count += 1
            LeadActivity.objects.create(
                lead=lead,
                previous_status=None,
                new_status=Lead.Status.NEW,
                changed_by=admin,
                note='Initial enquiry received',
            )
            if status_val != Lead.Status.NEW:
                LeadActivity.objects.create(
                    lead=lead,
                    previous_status=Lead.Status.NEW,
                    new_status=Lead.Status.CONTACTED,
                    changed_by=assignee or admin,
                    note='Initial discovery call completed',
                )
            if status_val in (Lead.Status.CONVERTED, Lead.Status.LOST):
                LeadActivity.objects.create(
                    lead=lead,
                    previous_status=Lead.Status.CONTACTED,
                    new_status=status_val,
                    changed_by=assignee or admin,
                    note='Proposal accepted — deal closed won' if status_val == Lead.Status.CONVERTED else 'Client postponed project to next quarter',
                )

            note_text = (
                'Send final onboarding checklist and invoice.'
                if status_val == Lead.Status.CONVERTED
                else 'Follow up on proposal pricing and timeline.'
                if status_val == Lead.Status.CONTACTED
                else 'Call to qualify requirements and schedule demo.'
                if status_val == Lead.Status.NEW
                else 'Archive enquiry; check back next quarter.'
            )
            FollowUp.objects.create(
                lead=lead,
                created_by=assignee or admin,
                note=note_text,
                follow_up_date=today + timedelta(days=offset_days),
                is_completed=is_done,
            )

        self.stdout.write(self.style.SUCCESS(f'Seeding complete. Created {created_leads_count} new sample leads.'))
        if generated_credentials:
            self.stdout.write('\nGenerated demo credentials (save them now — they are not stored in source code):')
            for role, username, email, pwd in generated_credentials:
                self.stdout.write(f'  [{role}] username={username}  email={email}  password={pwd}')
