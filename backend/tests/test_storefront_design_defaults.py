"""Regression coverage for category-to-template and new-store palette defaults."""

import pytest

from services.mock_ai import PALETTES
from services.website_service import TEMPLATE_FOR, build_website


@pytest.mark.parametrize(
    ("category", "template"),
    [
        ("grocery", "grocery"),
        ("general", "grocery"),
        ("electronics", "electronics"),
        ("mobile_accessories", "electronics"),
        ("clothing", "clothing"),
        ("gift", "clothing"),
        ("bakery", "bakery"),
    ],
)
def test_new_website_uses_its_category_template_and_palette(category, template):
    website = build_website("owner-1", {"name": "Design test shop", "category": category}, {}, "mock")

    assert TEMPLATE_FOR[category] == template
    assert website["template"] == template
    assert website["theme"] == {
        "primary_color": PALETTES[template][0],
        "accent_color": PALETTES[template][1],
    }
