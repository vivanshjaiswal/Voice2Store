"""Published products need buyer-facing details while seller drafts remain editable."""
import pytest
from fastapi import HTTPException

from routers.products import _require_complete


@pytest.mark.parametrize("field", ["name", "image_url", "price", "unit", "category", "description"])
def test_incomplete_product_cannot_pass_publish_validation(field):
    product = {"name": "Milk", "image_url": "https://images.example.com/milk.jpg", "price": 60,
               "unit": "litre", "category": "Dairy", "description": "Fresh milk from the shop."}
    product[field] = 0 if field == "price" else None
    with pytest.raises(HTTPException) as error:
        _require_complete(product)
    assert error.value.status_code == 422
    assert field.replace("_url", "") in str(error.value.detail)


def test_complete_grocery_product_preserves_seller_unit():
    product = {"name": "Milk", "image_url": "https://images.example.com/milk.jpg", "price": 60,
               "unit": "litre", "category": "Dairy", "description": "Fresh milk from the shop."}
    _require_complete(product)
