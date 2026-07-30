"""MySQL backend for ArtisanAura mobile app.

Talks to the existing e-commerce web portal MySQL DB (schema: users, products,
categories, product_images, product_reviews, orders, order_items, cart,
wishlists, wishlist_items, user_addresses, coupons, loyalty_ledger).

Auth: uses the SAME users table as the web portal.
- Password hashing: bcrypt (portal already stores bcrypt hashes like $2b$12$...
  or $2y$12$... — Python bcrypt reads both).

All list responses are JSON-safe (no ORM objects — plain dicts). Prices are
returned as floats (Decimal → float conversion). Dates as ISO strings.
"""
from __future__ import annotations

import os, json, uuid, secrets, logging
from typing import Any, Optional
from decimal import Decimal
from datetime import datetime, date

import aiomysql
import bcrypt

log = logging.getLogger(__name__)

_pool: Optional[aiomysql.Pool] = None


async def init_pool() -> aiomysql.Pool:
    global _pool
    if _pool is not None:
        return _pool
    _pool = await aiomysql.create_pool(
        host=os.environ["MYSQL_HOST"],
        port=int(os.environ.get("MYSQL_PORT", 3306)),
        user=os.environ["MYSQL_USER"],
        password=os.environ["MYSQL_PASSWORD"],
        db=os.environ["MYSQL_DB"],
        autocommit=True,
        minsize=1,
        maxsize=8,
        charset="utf8mb4",
        connect_timeout=6,
    )
    return _pool


async def close_pool():
    global _pool
    if _pool:
        _pool.close()
        await _pool.wait_closed()
        _pool = None


def _clean(row: dict) -> dict:
    """JSON-safe conversion of a DB row (Decimal → float, dates → iso)."""
    if row is None:
        return row
    out = {}
    for k, v in row.items():
        if isinstance(v, Decimal):
            out[k] = float(v)
        elif isinstance(v, (datetime, date)):
            out[k] = v.isoformat()
        elif isinstance(v, (bytes, bytearray)):
            out[k] = v.decode("utf-8", errors="replace")
        else:
            out[k] = v
    return out


def _clean_list(rows: list[dict]) -> list[dict]:
    return [_clean(r) for r in rows]


async def _fetch_all(sql: str, params: tuple = ()) -> list[dict]:
    pool = await init_pool()
    async with pool.acquire() as conn:
        async with conn.cursor(aiomysql.DictCursor) as cur:
            await cur.execute(sql, params)
            return _clean_list(await cur.fetchall())


async def _fetch_one(sql: str, params: tuple = ()) -> Optional[dict]:
    pool = await init_pool()
    async with pool.acquire() as conn:
        async with conn.cursor(aiomysql.DictCursor) as cur:
            await cur.execute(sql, params)
            row = await cur.fetchone()
            return _clean(row) if row else None


async def _execute(sql: str, params: tuple = ()) -> int:
    """Execute INSERT/UPDATE/DELETE. Returns lastrowid (for INSERTs)."""
    pool = await init_pool()
    async with pool.acquire() as conn:
        async with conn.cursor() as cur:
            await cur.execute(sql, params)
            return cur.lastrowid


# ---------- Image URL helper ----------
IMAGE_BASE_URL = os.environ.get("IMAGE_BASE_URL", "").rstrip("/") + "/"

def _img_url(filename: Optional[str]) -> Optional[str]:
    if not filename:
        return None
    if filename.startswith("http://") or filename.startswith("https://"):
        return filename
    return IMAGE_BASE_URL + filename.lstrip("/")


# ==================== AUTH ====================
def _verify_bcrypt(plain: str, hashed: str) -> bool:
    if not hashed:
        return False
    # Portal may store $2y$ (PHP) — bcrypt library accepts both prefixes
    try:
        return bcrypt.checkpw(plain.encode(), hashed.encode())
    except Exception:
        return False


def _hash_bcrypt(plain: str) -> str:
    return bcrypt.hashpw(plain.encode(), bcrypt.gensalt(rounds=12)).decode()


async def find_user_by_identifier(identifier: str) -> Optional[dict]:
    """Match by email OR username."""
    return await _fetch_one(
        "SELECT id, username, first_name, last_name, email, password, mobile_number, is_active "
        "FROM users WHERE email = %s OR username = %s LIMIT 1",
        (identifier, identifier),
    )


async def find_user_by_id(uid: int) -> Optional[dict]:
    return await _fetch_one(
        "SELECT id, username, first_name, last_name, email, mobile_number, is_active "
        "FROM users WHERE id = %s",
        (uid,),
    )


async def register_user(
    email: str, password: str, name: str, mobile: Optional[str] = None
) -> dict:
    parts = name.strip().split(" ", 1)
    first, last = parts[0], (parts[1] if len(parts) > 1 else "")
    # Ensure unique username
    base = email.split("@")[0]
    uname = base
    i = 1
    while await _fetch_one("SELECT id FROM users WHERE username = %s", (uname,)):
        i += 1
        uname = f"{base}{i}"
    referral = secrets.token_hex(4).upper()
    uid = await _execute(
        "INSERT INTO users (username, first_name, last_name, email, password, mobile_number, is_active, referral_code) "
        "VALUES (%s, %s, %s, %s, %s, %s, 1, %s)",
        (uname, first, last, email.lower(), _hash_bcrypt(password), mobile, referral),
    )
    # Signup bonus loyalty points
    try:
        await _execute(
            "INSERT INTO loyalty_ledger (user_id, points, transaction_type) VALUES (%s, %s, 'signup_bonus')",
            (uid, 100),
        )
    except Exception:
        pass
    return await find_user_by_id(uid)


async def email_exists(email: str) -> bool:
    return bool(await _fetch_one("SELECT id FROM users WHERE email = %s", (email.lower(),)))


# ==================== PRODUCTS ====================
async def _attach_images(products: list[dict]) -> list[dict]:
    if not products:
        return products
    ids = [p["id"] for p in products]
    placeholders = ",".join(["%s"] * len(ids))
    imgs = await _fetch_all(
        f"SELECT product_id, image_filename, image_type, sort_order FROM product_images "
        f"WHERE product_id IN ({placeholders}) ORDER BY product_id, sort_order",
        tuple(ids),
    )
    by_pid: dict[int, list[str]] = {}
    for i in imgs:
        by_pid.setdefault(i["product_id"], []).append(_img_url(i["image_filename"]))
    for p in products:
        extra = by_pid.get(p["id"], [])
        main = _img_url(p.get("image"))
        combined = [main] + extra if main else extra
        # dedupe while preserving order
        seen = set(); ordered = []
        for u in combined:
            if u and u not in seen:
                seen.add(u); ordered.append(u)
        p["images"] = ordered or ([main] if main else [])
    return products


async def _resolve_category_ids(name: str) -> list[int]:
    """Given a category name, return that category's id + all descendant ids."""
    rows = await _fetch_all("SELECT id, parent_id, name FROM categories WHERE is_active = 1")
    by_id = {r["id"]: r for r in rows}
    match_ids = [r["id"] for r in rows if r["name"].strip().lower() == name.strip().lower()]
    if not match_ids:
        return []
    # BFS include descendants
    result = set(match_ids)
    changed = True
    while changed:
        changed = False
        for r in rows:
            if r["parent_id"] in result and r["id"] not in result:
                result.add(r["id"])
                changed = True
    return list(result)


async def list_products(
    category: Optional[str] = None,
    q: Optional[str] = None,
    featured: Optional[bool] = None,  # not in schema — return newest as "featured"
    limit: int = 100,
) -> list[dict]:
    where = ["p.is_active = 1"]
    params: list[Any] = []
    if category and category != "All":
        ids = await _resolve_category_ids(category)
        if not ids:
            return []
        placeholders = ",".join(["%s"] * len(ids))
        # products.category stores id as a string
        where.append(f"p.category IN ({placeholders})")
        params.extend([str(i) for i in ids])
    if q:
        where.append("(p.name LIKE %s OR p.description LIKE %s OR p.material LIKE %s)")
        like = f"%{q}%"
        params.extend([like, like, like])
    order_by = "p.views DESC, p.id DESC" if featured else "p.id DESC"
    sql = (
        f"SELECT p.id, p.name, p.description, p.price, p.old_price, p.image, p.material, "
        f"p.sku, p.stock_quantity, p.size, p.color, p.product_features, p.care_instructions, "
        f"COALESCE(c.name, p.category) AS category "
        f"FROM products p LEFT JOIN categories c "
        f"  ON c.id = CASE WHEN p.category REGEXP '^[0-9]+$' THEN CAST(p.category AS UNSIGNED) ELSE 0 END "
        f"WHERE {' AND '.join(where)} ORDER BY {order_by} LIMIT %s"
    )
    params.append(limit)
    prods = await _fetch_all(sql, tuple(params))
    # attach ratings
    prods = await _attach_images(prods)
    if prods:
        placeholders = ",".join(["%s"] * len(prods))
        ratings = await _fetch_all(
            f"SELECT product_id, AVG(rating) as avg_rating, COUNT(*) as review_count "
            f"FROM product_reviews WHERE product_id IN ({placeholders}) GROUP BY product_id",
            tuple(p["id"] for p in prods),
        )
        rmap = {r["product_id"]: r for r in ratings}
        for p in prods:
            r = rmap.get(p["id"])
            p["rating"] = round(float(r["avg_rating"]), 1) if r else 0.0
            p["reviews_count"] = int(r["review_count"]) if r else 0
            # Convenience fields used by mobile app
            p["variants"] = [p["size"]] if p.get("size") else []
    return prods


async def get_product(pid: int) -> Optional[dict]:
    prods = await _fetch_all(
        "SELECT p.id, p.name, p.description, p.price, p.old_price, p.image, p.material, "
        "p.sku, p.stock_quantity, p.size, p.color, p.product_features, p.care_instructions, "
        "COALESCE(c.name, p.category) AS category "
        "FROM products p LEFT JOIN categories c "
        "  ON c.id = CASE WHEN p.category REGEXP '^[0-9]+$' THEN CAST(p.category AS UNSIGNED) ELSE 0 END "
        "WHERE p.id = %s AND p.is_active = 1",
        (pid,),
    )
    if not prods:
        return None
    prods = await _attach_images(prods)
    p = prods[0]
    r = await _fetch_one(
        "SELECT AVG(rating) as avg_rating, COUNT(*) as review_count FROM product_reviews WHERE product_id = %s",
        (pid,),
    )
    p["rating"] = round(float(r["avg_rating"] or 0), 1) if r else 0.0
    p["reviews_count"] = int(r["review_count"]) if r else 0
    p["variants"] = [p["size"]] if p.get("size") else []
    return p


async def list_categories() -> list[str]:
    """Return top-level category names that have at least one active product
    (directly or via a descendant sub-category)."""
    rows = await _fetch_all("SELECT id, parent_id, name FROM categories WHERE is_active = 1")
    by_id = {r["id"]: r for r in rows}

    def top_ancestor(cid: int) -> Optional[int]:
        seen = set()
        while cid in by_id and by_id[cid].get("parent_id") is not None and cid not in seen:
            seen.add(cid)
            cid = by_id[cid]["parent_id"]
        return cid if cid in by_id else None

    used = await _fetch_all(
        "SELECT DISTINCT category FROM products WHERE is_active = 1 AND category REGEXP '^[0-9]+$'"
    )
    top_ids = set()
    for u in used:
        try:
            cid = int(u["category"])
        except (TypeError, ValueError):
            continue
        top = top_ancestor(cid)
        if top is not None:
            top_ids.add(top)
    names = [by_id[i]["name"] for i in top_ids]
    names.sort()
    if not names:
        # fallback — first-level names regardless of product mapping
        names = [r["name"] for r in rows if r["parent_id"] is None]
    return ["All"] + names


# ==================== WISHLIST ====================
async def _ensure_wishlist(user_id: int) -> int:
    w = await _fetch_one("SELECT id FROM wishlists WHERE user_id = %s LIMIT 1", (user_id,))
    if w:
        return w["id"]
    token = secrets.token_hex(16)
    return await _execute(
        "INSERT INTO wishlists (user_id, share_token) VALUES (%s, %s)",
        (user_id, token),
    )


async def get_wishlist(user_id: int) -> list[dict]:
    wid = await _ensure_wishlist(user_id)
    prods = await _fetch_all(
        "SELECT p.id, p.name, p.description, p.price, p.image, p.material, p.size, "
        "COALESCE(c.name, p.category) AS category "
        "FROM wishlist_items wi JOIN products p ON p.id = wi.product_id "
        "LEFT JOIN categories c "
        "  ON c.id = CASE WHEN p.category REGEXP '^[0-9]+$' THEN CAST(p.category AS UNSIGNED) ELSE 0 END "
        "WHERE wi.wishlist_id = %s AND p.is_active = 1 ORDER BY wi.added_at DESC",
        (wid,),
    )
    return await _attach_images(prods)


async def add_wishlist(user_id: int, product_id: int):
    wid = await _ensure_wishlist(user_id)
    try:
        await _execute(
            "INSERT INTO wishlist_items (wishlist_id, product_id) VALUES (%s, %s)",
            (wid, product_id),
        )
    except aiomysql.IntegrityError:
        pass  # already there


async def remove_wishlist(user_id: int, product_id: int):
    wid = await _ensure_wishlist(user_id)
    await _execute(
        "DELETE FROM wishlist_items WHERE wishlist_id = %s AND product_id = %s",
        (wid, product_id),
    )


# ==================== CART ====================
async def get_cart(user_id: int) -> list[dict]:
    rows = await _fetch_all(
        "SELECT c.product_id, c.quantity, p.name, p.price, p.image, p.size "
        "FROM cart c JOIN products p ON p.id = c.product_id "
        "WHERE c.user_id = %s AND p.is_active = 1",
        (user_id,),
    )
    for r in rows:
        r["image"] = _img_url(r.get("image"))
    return rows


async def upsert_cart(user_id: int, product_id: int, quantity: int):
    if quantity <= 0:
        await _execute(
            "DELETE FROM cart WHERE user_id = %s AND product_id = %s",
            (user_id, product_id),
        )
        return
    await _execute(
        "INSERT INTO cart (user_id, product_id, quantity) VALUES (%s, %s, %s) "
        "ON DUPLICATE KEY UPDATE quantity = VALUES(quantity), updated_at = NOW()",
        (user_id, product_id, quantity),
    )


async def clear_cart(user_id: int):
    await _execute("DELETE FROM cart WHERE user_id = %s", (user_id,))


# ==================== ADDRESSES ====================
async def list_addresses(user_id: int) -> list[dict]:
    return await _fetch_all(
        "SELECT id, address_type, full_name, mobile_number, address_line1, address_line2, "
        "city, state, country, postal_code, is_default FROM user_addresses WHERE user_id = %s "
        "ORDER BY is_default DESC, id DESC",
        (user_id,),
    )


async def create_address(user_id: int, a: dict) -> dict:
    if a.get("is_default"):
        await _execute("UPDATE user_addresses SET is_default = 0 WHERE user_id = %s", (user_id,))
    aid = await _execute(
        "INSERT INTO user_addresses (user_id, address_type, full_name, mobile_number, "
        "address_line1, address_line2, city, state, country, postal_code, is_default) "
        "VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)",
        (
            user_id, a.get("address_type", "shipping"), a["full_name"], a["mobile_number"],
            a["address_line1"], a.get("address_line2"), a["city"], a["state"],
            a.get("country", "India"), a["postal_code"], 1 if a.get("is_default") else 0,
        ),
    )
    return await _fetch_one(
        "SELECT * FROM user_addresses WHERE id = %s", (aid,),
    )


# ==================== COUPONS ====================
async def validate_coupon(code: str, subtotal: float) -> dict:
    row = await _fetch_one(
        "SELECT id, code, discount_type, discount_value, min_order, expiry FROM coupons "
        "WHERE code = %s AND is_active = 1 AND expiry > NOW()",
        (code.upper(),),
    )
    if not row:
        return {"valid": False, "reason": "Invalid or expired coupon"}
    if subtotal < float(row["min_order"] or 0):
        return {"valid": False, "reason": f"Minimum order ${row['min_order']} required"}
    if row["discount_type"] == "percentage":
        discount = round(subtotal * float(row["discount_value"]) / 100, 2)
    else:
        discount = float(row["discount_value"])
    return {"valid": True, "code": row["code"], "discount": discount, "type": row["discount_type"]}


# ==================== LOYALTY ====================
async def loyalty_balance(user_id: int) -> int:
    r = await _fetch_one(
        "SELECT COALESCE(SUM(CASE WHEN transaction_type IN ('earned','signup_bonus','referral_bonus','refunded') THEN points "
        "WHEN transaction_type IN ('redeemed','expired') THEN -points ELSE 0 END), 0) as bal "
        "FROM loyalty_ledger WHERE user_id = %s",
        (user_id,),
    )
    return int(r["bal"] or 0)


# ==================== ORDERS ====================
async def create_order(
    user_id: int, items: list[dict], address: dict, payment_method: str,
    coupon_code: Optional[str] = None, loyalty_points_used: int = 0,
) -> dict:
    """items: [{product_id, quantity, price}]. address: dict serialized as JSON in TEXT columns."""
    if not items:
        raise ValueError("Cart is empty")
    subtotal = round(sum(i["price"] * i["quantity"] for i in items), 2)
    discount = 0.0
    if coupon_code:
        c = await validate_coupon(coupon_code, subtotal)
        if c["valid"]:
            discount = c["discount"]
    loyalty_discount = min(loyalty_points_used, await loyalty_balance(user_id)) / 10  # 10 points = $1
    shipping = 6.0 if subtotal < 100 else 0.0
    taxable = max(0.0, subtotal - discount - loyalty_discount)
    gst_rate = 0.18  # simplified 18%
    total_gst = round(taxable * gst_rate, 2)
    total = round(taxable + total_gst + shipping, 2)

    addr_json = json.dumps(address)
    now = datetime.utcnow()
    invoice = f"INV-{int(now.timestamp())}-{user_id}"
    oid = await _execute(
        "INSERT INTO orders (user_id, total_amount, subtotal, shipping_charge, discount_amount, "
        "coupon_code, payment_method, billing_address, shipping_address, status, order_dateonly, "
        "payment_status, taxable_amount, total_gst, sales_channel, loyalty_points_used, invoice_number) "
        "VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, 'Mobile', %s, %s)",
        (
            user_id, total, subtotal, shipping, discount + loyalty_discount,
            coupon_code, payment_method, addr_json, addr_json,
            "placed" if payment_method == "cod" else "awaiting_payment",
            now.date(), "pending", taxable, total_gst, loyalty_points_used, invoice,
        ),
    )
    for i in items:
        prod = await _fetch_one("SELECT name, hsn_code, gst_rate FROM products WHERE id = %s", (i["product_id"],))
        pname = prod["name"] if prod else None
        prate = float(prod["gst_rate"] or 18) if prod else 18
        taxable_value = round(i["price"] * i["quantity"], 2)
        cgst = round(taxable_value * prate / 200, 2)
        sgst = cgst
        await _execute(
            "INSERT INTO order_items (order_id, product_id, quantity, price, product_name, gst_rate, "
            "taxable_value, cgst_amount, sgst_amount, hsn_code) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)",
            (oid, i["product_id"], i["quantity"], i["price"], pname, prate, taxable_value, cgst, sgst,
             prod["hsn_code"] if prod else None),
        )
    if loyalty_points_used > 0:
        await _execute(
            "INSERT INTO loyalty_ledger (user_id, points, transaction_type, order_id) VALUES (%s, %s, 'redeemed', %s)",
            (user_id, loyalty_points_used, oid),
        )
    # Earn 1 point per dollar
    earned = int(total)
    if earned > 0:
        await _execute(
            "INSERT INTO loyalty_ledger (user_id, points, transaction_type, order_id) VALUES (%s, %s, 'earned', %s)",
            (user_id, earned, oid),
        )
    await clear_cart(user_id)
    return await get_order(user_id, oid)


async def list_orders(user_id: int) -> list[dict]:
    rows = await _fetch_all(
        "SELECT id, invoice_number, total_amount as total, subtotal, shipping_charge, "
        "discount_amount, coupon_code, payment_method, payment_status, status as order_status, "
        "order_date, taxable_amount, total_gst FROM orders WHERE user_id = %s ORDER BY id DESC",
        (user_id,),
    )
    for r in rows:
        # count items lightly
        c = await _fetch_one("SELECT COUNT(*) as n FROM order_items WHERE order_id = %s", (r["id"],))
        r["items_count"] = int(c["n"]) if c else 0
    return rows


async def get_order(user_id: int, oid: int) -> Optional[dict]:
    o = await _fetch_one(
        "SELECT id, invoice_number, total_amount as total, subtotal, shipping_charge, "
        "discount_amount, coupon_code, payment_method, payment_status, status as order_status, "
        "order_date, taxable_amount, total_gst, billing_address, shipping_address "
        "FROM orders WHERE id = %s AND user_id = %s",
        (oid, user_id),
    )
    if not o:
        return None
    items = await _fetch_all(
        "SELECT product_id, product_name, quantity, price FROM order_items WHERE order_id = %s",
        (oid,),
    )
    o["items"] = items
    # parse JSON address
    for k in ("billing_address", "shipping_address"):
        try:
            o[k] = json.loads(o[k]) if isinstance(o[k], str) else o[k]
        except Exception:
            pass
    return o


async def mark_order_paid(user_id: int, oid: int, status: str = "paid"):
    await _execute(
        "UPDATE orders SET payment_status = %s, status = 'confirmed' WHERE id = %s AND user_id = %s",
        (status, oid, user_id),
    )


# ==================== REVIEWS ====================
async def can_review(user_id: int, product_id: int) -> Optional[int]:
    """Returns a completed order_id containing the product for this user, else None."""
    r = await _fetch_one(
        "SELECT o.id FROM orders o JOIN order_items oi ON oi.order_id = o.id "
        "WHERE o.user_id = %s AND oi.product_id = %s AND o.status IN ('delivered','confirmed') "
        "LIMIT 1",
        (user_id, product_id),
    )
    return r["id"] if r else None


async def list_reviews(product_id: int) -> list[dict]:
    return await _fetch_all(
        "SELECT r.id, r.rating, r.title, r.review_text as comment, r.created_at, "
        "COALESCE(u.first_name, u.username) as user_name "
        "FROM product_reviews r JOIN users u ON u.id = r.user_id "
        "WHERE r.product_id = %s ORDER BY r.created_at DESC",
        (product_id,),
    )


async def create_review(user_id: int, product_id: int, rating: int, comment: str) -> dict:
    order_id = await can_review(user_id, product_id)
    if not order_id:
        raise PermissionError("You can only review products from your delivered orders.")
    try:
        rid = await _execute(
            "INSERT INTO product_reviews (user_id, product_id, order_id, rating, review_text) "
            "VALUES (%s, %s, %s, %s, %s)",
            (user_id, product_id, order_id, max(1, min(5, rating)), comment),
        )
    except aiomysql.IntegrityError:
        raise ValueError("You have already reviewed this product for this order.")
    return await _fetch_one(
        "SELECT r.id, r.rating, r.review_text as comment, r.created_at, "
        "COALESCE(u.first_name, u.username) as user_name "
        "FROM product_reviews r JOIN users u ON u.id = r.user_id WHERE r.id = %s",
        (rid,),
    )
