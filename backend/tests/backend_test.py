"""
Backend API tests for ArtisanAura (handmade jewelry e-commerce).
Uses public URL from frontend/.env: EXPO_PUBLIC_BACKEND_URL.
"""
import os
import uuid
import pytest
import requests
from pathlib import Path

# Read backend base URL from frontend .env so tests match what users see
def _load_base_url() -> str:
    env_path = Path("/app/frontend/.env")
    for line in env_path.read_text().splitlines():
        if line.startswith("EXPO_PUBLIC_BACKEND_URL="):
            return line.split("=", 1)[1].strip().strip('"').rstrip("/")
    raise RuntimeError("EXPO_PUBLIC_BACKEND_URL missing")

BASE_URL = _load_base_url()
API = f"{BASE_URL}/api"

DEMO_EMAIL = "demo@artisanaura.com"
DEMO_PASSWORD = "Demo@1234"


@pytest.fixture(scope="session")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="session")
def demo_token(session):
    r = session.post(f"{API}/auth/login", json={"email": DEMO_EMAIL, "password": DEMO_PASSWORD})
    assert r.status_code == 200, f"Demo login failed: {r.status_code} {r.text}"
    return r.json()["token"]


@pytest.fixture(scope="session")
def demo_auth(demo_token):
    return {"Authorization": f"Bearer {demo_token}"}


# ---------- Health ----------
class TestHealth:
    def test_root(self, session):
        r = session.get(f"{API}/")
        assert r.status_code == 200
        assert r.json().get("ok") is True


# ---------- Auth ----------
class TestAuth:
    def test_register_and_me(self, session):
        email = f"TEST_{uuid.uuid4().hex[:8]}@example.com"
        r = session.post(f"{API}/auth/register", json={"email": email, "password": "Passw0rd!", "name": "TEST User"})
        assert r.status_code == 200, r.text
        body = r.json()
        assert "token" in body and "user" in body
        assert body["user"]["email"] == email.lower()
        assert "_id" not in body["user"]
        # Verify /me
        me = session.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {body['token']}"})
        assert me.status_code == 200
        assert me.json()["email"] == email.lower()
        assert "_id" not in me.json()

    def test_duplicate_register(self, session):
        r1 = session.post(f"{API}/auth/register", json={"email": DEMO_EMAIL, "password": "Demo@1234", "name": "x"})
        assert r1.status_code == 400

    def test_demo_login(self, session):
        r = session.post(f"{API}/auth/login", json={"email": DEMO_EMAIL, "password": DEMO_PASSWORD})
        assert r.status_code == 200
        assert r.json()["user"]["email"] == DEMO_EMAIL

    def test_login_invalid(self, session):
        r = session.post(f"{API}/auth/login", json={"email": DEMO_EMAIL, "password": "wrong"})
        assert r.status_code == 401

    def test_me_missing_token(self, session):
        r = session.get(f"{API}/auth/me")
        assert r.status_code == 401

    def test_me_invalid_token(self, session):
        r = session.get(f"{API}/auth/me", headers={"Authorization": "Bearer not.a.jwt"})
        assert r.status_code == 401


# ---------- Products ----------
class TestProducts:
    def test_list_products(self, session):
        r = session.get(f"{API}/products")
        assert r.status_code == 200
        data = r.json()
        assert isinstance(data, list)
        assert len(data) == 15, f"Expected 15 seeded products, got {len(data)}"
        for p in data:
            assert "_id" not in p
            assert set(["id", "name", "price", "category", "images"]).issubset(p.keys())

    def test_categories(self, session):
        r = session.get(f"{API}/products/categories")
        assert r.status_code == 200
        cats = r.json()
        assert cats == ["All", "Necklaces", "Earrings", "Rings", "Bracelets", "Accessories"]
        assert len(cats) == 6

    def test_filter_by_category(self, session):
        r = session.get(f"{API}/products", params={"category": "Necklaces"})
        assert r.status_code == 200
        data = r.json()
        assert len(data) > 0
        assert all(p["category"] == "Necklaces" for p in data)

    def test_search_query(self, session):
        r = session.get(f"{API}/products", params={"q": "silver"})
        assert r.status_code == 200
        data = r.json()
        assert len(data) > 0
        # Should contain 'silver' in either name/description/material (case-insensitive)
        for p in data:
            hay = (p["name"] + p["description"] + p["material"]).lower()
            assert "silver" in hay

    def test_featured(self, session):
        r = session.get(f"{API}/products", params={"featured": "true"})
        assert r.status_code == 200
        data = r.json()
        assert len(data) > 0
        assert all(p["featured"] is True for p in data)

    def test_get_product_by_id(self, session):
        r = session.get(f"{API}/products")
        pid = r.json()[0]["id"]
        r2 = session.get(f"{API}/products/{pid}")
        assert r2.status_code == 200
        assert r2.json()["id"] == pid
        assert "_id" not in r2.json()

    def test_get_product_not_found(self, session):
        r = session.get(f"{API}/products/does-not-exist")
        assert r.status_code == 404


# ---------- Reviews ----------
class TestReviews:
    def test_create_and_list_review(self, session, demo_auth):
        products = session.get(f"{API}/products").json()
        pid = products[0]["id"]
        r = session.post(f"{API}/reviews", headers=demo_auth,
                         json={"product_id": pid, "rating": 5, "comment": "TEST beautiful piece"})
        assert r.status_code == 200, r.text
        review = r.json()
        assert review["rating"] == 5
        assert "_id" not in review
        # List reviews
        lst = session.get(f"{API}/products/{pid}/reviews")
        assert lst.status_code == 200
        assert any(rv["id"] == review["id"] for rv in lst.json())
        # Verify product rating updated
        p = session.get(f"{API}/products/{pid}").json()
        assert p["reviews_count"] >= 1
        assert p["rating"] > 0

    def test_review_requires_auth(self, session):
        r = session.post(f"{API}/reviews", json={"product_id": "x", "rating": 5, "comment": "x"})
        assert r.status_code == 401


# ---------- Wishlist ----------
class TestWishlist:
    def test_wishlist_flow(self, session, demo_auth):
        products = session.get(f"{API}/products").json()
        pid = products[1]["id"]
        # Add
        add = session.post(f"{API}/wishlist/{pid}", headers=demo_auth)
        assert add.status_code == 200
        # Get
        get = session.get(f"{API}/wishlist", headers=demo_auth)
        assert get.status_code == 200
        ids = [p["id"] for p in get.json()]
        assert pid in ids
        for p in get.json():
            assert "_id" not in p
        # Remove
        rm = session.delete(f"{API}/wishlist/{pid}", headers=demo_auth)
        assert rm.status_code == 200
        # Verify removal
        get2 = session.get(f"{API}/wishlist", headers=demo_auth).json()
        assert pid not in [p["id"] for p in get2]

    def test_wishlist_requires_auth(self, session):
        assert session.get(f"{API}/wishlist").status_code == 401
        assert session.post(f"{API}/wishlist/abc").status_code == 401


# ---------- Orders ----------
class TestOrders:
    def _sample_payload(self, session, payment_method):
        products = session.get(f"{API}/products").json()
        item = products[0]
        return {
            "items": [{"product_id": item["id"], "quantity": 2, "variant": None, "price": item["price"]}],
            "address": {
                "full_name": "TEST Buyer", "line1": "1 Test Lane", "city": "Testville",
                "postal_code": "12345", "country": "US", "phone": "5551234567",
            },
            "payment_method": payment_method,
        }

    def test_create_cod_order(self, session, demo_auth):
        payload = self._sample_payload(session, "cod")
        r = session.post(f"{API}/orders", headers=demo_auth, json=payload)
        assert r.status_code == 200, r.text
        order = r.json()
        assert order["payment_method"] == "cod"
        assert order["order_status"] == "placed"
        assert order["payment_status"] == "pending"
        assert order["total"] == round(payload["items"][0]["price"] * 2, 2)
        assert "_id" not in order
        # Verify via GET
        got = session.get(f"{API}/orders/{order['id']}", headers=demo_auth)
        assert got.status_code == 200
        assert got.json()["id"] == order["id"]

    def test_create_stripe_order_graceful_fallback(self, session, demo_auth):
        payload = self._sample_payload(session, "stripe")
        r = session.post(f"{API}/orders", headers=demo_auth, json=payload)
        # Must NOT 500 even with placeholder key
        assert r.status_code == 200, r.text
        order = r.json()
        assert order["payment_method"] == "stripe"
        # Either got a session_url (real key) or fallback status
        assert order["payment_status"] in ("stripe_unavailable", "pending", "paid")

    def test_list_orders(self, session, demo_auth):
        r = session.get(f"{API}/orders", headers=demo_auth)
        assert r.status_code == 200
        data = r.json()
        assert isinstance(data, list)
        for o in data:
            assert "_id" not in o

    def test_get_other_users_order_forbidden(self, session, demo_auth):
        # Create a user; place order; ensure demo cannot see it
        email = f"TEST_{uuid.uuid4().hex[:8]}@example.com"
        reg = session.post(f"{API}/auth/register", json={"email": email, "password": "Passw0rd!", "name": "TEST"})
        assert reg.status_code == 200
        other_auth = {"Authorization": f"Bearer {reg.json()['token']}"}
        payload = self._sample_payload(session, "cod")
        oid = session.post(f"{API}/orders", headers=other_auth, json=payload).json()["id"]
        # Demo user cannot fetch other user's order
        r = session.get(f"{API}/orders/{oid}", headers=demo_auth)
        assert r.status_code == 404

    def test_orders_require_auth(self, session):
        assert session.get(f"{API}/orders").status_code == 401
        assert session.post(f"{API}/orders", json={}).status_code == 401

    def test_empty_cart_rejected(self, session, demo_auth):
        payload = self._sample_payload(session, "cod")
        payload["items"] = []
        r = session.post(f"{API}/orders", headers=demo_auth, json=payload)
        assert r.status_code == 400
