#!/bin/sh
set -e

echo "Applying database migrations..."
python manage.py migrate --noinput

echo "Starting Gunicorn on port 8000..."
exec gunicorn backend.wsgi:application --bind 0.0.0.0:8000 --workers 3 --timeout 60
