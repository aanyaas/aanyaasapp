"""MySQL-backed API router — mounted under /api when USE_MYSQL=true.

Mirrors the endpoint shape of the MongoDB router so the mobile app doesn't
need to change. Extends with new endpoints: /addresses, /coupons/validate,
/loyalty/balance.
"""
from fastapi import APIRouter, HTTPException, Depends, Header
from pydantic import BaseModel, EmailStr
from typing import List, Optional
from datetime import datetime, timedelta, timezone
import os, jwt

import mysql_backend as ms

router = APIRouter(prefix="/api")

JWT_SECRET = os.environ["JWT_SECRET"]
JWT_ALGO = os.environ.get("JWT_ALGORITHM", "HS256")
JWT_EXPIRE_DAYS = int(os.environ.get("JWT_EXPIRE_DAYS", 30))


def _create_token(user_id: int) -> str:
    payload = {
        "sub": str(user_id),
        "exp": datetime.now(timezone.utc) + timedelta(days=JWT_EXPIRE_DAYS),
        "iat": datetime.now(timezone.utc),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGO)


async def get_current_user(authorization: Optional[str] = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Missing token")
    token = authorization.split(" ", 1)[1]
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGO])
        uid = int(payload["sub"])
    except Exception:
        raise HTTPException(401, "Invalid token")
    user = await ms.find_user_by_id(uid)
    if not user or not user.get("is_active"):
        raise HTTPException(401, "User not found or inactive")
    return user


# ---------- Models ----------
class RegisterBody(BaseModel):
    email: EmailStr
    password: str
    name: str
    mobile: Optional[str] = None


class LoginBody(BaseModel):
    email: str  # accepts email OR username
    password: str


class ReviewBody(BaseModel):
    product_id: int
    rating: int
    comment: str


class AddressBody(BaseModel):
    address_type: str = "shipping"
    full_name: str
    mobile_number: str
    address_line1: str
    address_line2: Optional[str] = None
    city: str
    state: str
    country: str = "India"
    postal_code: str
    is_default: bool = False


class OrderItemBody(BaseModel):
    product_id: int
    quantity: int
    price: float


class OrderBody(BaseModel):
    items: List[OrderItemBody]
    address: dict  # any shape; stored as JSON
    payment_method: str
    coupon_code: Optional[str] = None
    loyalty_points_used: int = 0


class CartUpsertBody(BaseModel):
    product_id: int
    quantity: int


def _user_public(u: dict) -> dict:
    name = " ".join(filter(None, [u.get("first_name"), u.get("last_name")])).strip() or u.get("username")
    return {"id": str(u["id"]), "email": u.get("email") or "", "name": name}


# ---------- Auth ----------
@router.post("/auth/register")
async def register(body: RegisterBody):
    if await ms.email_exists(body.email):
        raise HTTPException(400, "Email already registered")
    u = await ms.register_user(body.email, body.password, body.name, body.mobile)
    return {"token": _create_token(u["id"]), "user": _user_public(u)}


@router.post("/auth/login")
async def login(body: LoginBody):
    u = await ms.find_user_by_identifier(body.email)
    if not u or not u.get("is_active") or not ms._verify_bcrypt(body.password, u["password"]):
        raise HTTPException(401, "Invalid credentials")
    return {"token": _create_token(u["id"]), "user": _user_public(u)}


@router.get("/auth/me")
async def me(user=Depends(get_current_user)):
    return _user_public(user)


# ---------- Products ----------
@router.get("/products")
async def products(category: Optional[str] = None, q: Optional[str] = None, featured: Optional[bool] = None):
    rows = await ms.list_products(category=category, q=q, featured=featured)
    return [_prod_public(p) for p in rows]


@router.get("/products/categories")
async def categories():
    return await ms.list_categories()


@router.get("/products/{pid}")
async def product(pid: int):
    p = await ms.get_product(pid)
    if not p:
        raise HTTPException(404, "Product not found")
    return _prod_public(p)


def _prod_public(p: dict) -> dict:
    return {
        "id": str(p["id"]),
        "name": p["name"],
        "description": p.get("description") or "",
        "price": float(p["price"]),
        "old_price": float(p["old_price"]) if p.get("old_price") else None,
        "category": p.get("category") or "",
        "material": p.get("material") or "",
        "sku": p.get("sku"),
        "stock": int(p.get("stock_quantity") or 0),
        "images": p.get("images") or [],
        "variants": p.get("variants") or [],
        "rating": float(p.get("rating") or 0),
        "reviews_count": int(p.get("reviews_count") or 0),
        "featured": False,
    }


# ---------- Reviews ----------
@router.get("/products/{pid}/reviews")
async def product_reviews(pid: int):
    return await ms.list_reviews(pid)


@router.post("/reviews")
async def create_review(body: ReviewBody, user=Depends(get_current_user)):
    try:
        return await ms.create_review(user["id"], body.product_id, body.rating, body.comment)
    except PermissionError as e:
        raise HTTPException(403, str(e))
    except ValueError as e:
        raise HTTPException(400, str(e))


# ---------- Wishlist ----------
@router.get("/wishlist")
async def wishlist(user=Depends(get_current_user)):
    rows = await ms.get_wishlist(user["id"])
    return [_prod_public(p) for p in rows]


@router.post("/wishlist/{pid}")
async def wishlist_add(pid: int, user=Depends(get_current_user)):
    await ms.add_wishlist(user["id"], pid)
    return {"ok": True}


@router.delete("/wishlist/{pid}")
async def wishlist_remove(pid: int, user=Depends(get_current_user)):
    await ms.remove_wishlist(user["id"], pid)
    return {"ok": True}


# ---------- Cart (server-side) ----------
@router.get("/cart")
async def cart(user=Depends(get_current_user)):
    return await ms.get_cart(user["id"])


@router.post("/cart")
async def cart_upsert(body: CartUpsertBody, user=Depends(get_current_user)):
    await ms.upsert_cart(user["id"], body.product_id, body.quantity)
    return {"ok": True}


@router.delete("/cart")
async def cart_clear(user=Depends(get_current_user)):
    await ms.clear_cart(user["id"])
    return {"ok": True}


# ---------- Addresses ----------
@router.get("/addresses")
async def addresses(user=Depends(get_current_user)):
    return await ms.list_addresses(user["id"])


@router.post("/addresses")
async def address_create(body: AddressBody, user=Depends(get_current_user)):
    return await ms.create_address(user["id"], body.model_dump())


# ---------- Coupons ----------
@router.get("/coupons/validate")
async def coupon_validate(code: str, subtotal: float):
    return await ms.validate_coupon(code, subtotal)


# ---------- Loyalty ----------
@router.get("/loyalty/balance")
async def loyalty(user=Depends(get_current_user)):
    return {"points": await ms.loyalty_balance(user["id"])}


# ---------- Orders ----------
@router.post("/orders")
async def order_create(body: OrderBody, user=Depends(get_current_user)):
    try:
        return await ms.create_order(
            user["id"],
            [i.model_dump() for i in body.items],
            body.address,
            body.payment_method,
            body.coupon_code,
            body.loyalty_points_used,
        )
    except ValueError as e:
        raise HTTPException(400, str(e))


@router.get("/orders")
async def orders(user=Depends(get_current_user)):
    return await ms.list_orders(user["id"])


@router.get("/orders/{oid}")
async def order_detail(oid: int, user=Depends(get_current_user)):
    o = await ms.get_order(user["id"], oid)
    if not o:
        raise HTTPException(404, "Order not found")
    return o


@router.post("/orders/{oid}/verify")
async def order_verify(oid: int, user=Depends(get_current_user)):
    # For now: assume post-return Stripe verification is a no-op on MySQL path.
    # In future, retrieve session and mark paid.
    return {"paid": False}


@router.get("/")
async def root():
    return {"message": "ArtisanAura API (MySQL)", "ok": True}
