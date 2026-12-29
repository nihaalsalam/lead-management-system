"""Custom pagination classes returning helpful metadata for React tables."""

import math
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response


class LeadPagination(PageNumberPagination):
    page_size = 10
    page_size_query_param = 'page_size'
    max_page_size = 100

    def get_paginated_response(self, data):
        page_size = self.get_page_size(self.request) or self.page_size
        total_count = self.page.paginator.count
        total_pages = max(1, math.ceil(total_count / page_size))
        return Response(
            {
                'count': total_count,
                'page': self.page.number,
                'page_size': page_size,
                'total_pages': total_pages,
                'next': self.get_next_link(),
                'previous': self.get_previous_link(),
                'results': data,
            }
        )
