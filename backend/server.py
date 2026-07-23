from fastapi import FastAPI, APIRouter, HTTPException, Depends, status, Header, Request
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os, logging, uuid, jwt, bcrypt, stripe
from pathlib import Path
from pydantic import BaseModel, EmailStr, Field
from typing import List, Optional
from datetime import datetime, timedelta, timezone

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

MONGO_URL = os.environ['MONGO_URL']
DB_NAME = os.environ['DB_NAME']
JWT_SECRET = os.environ['JWT_SECRET']
JWT_ALGO = os.environ.get('JWT_ALGORITHM', 'HS256')
JWT_EXPIRE_DAYS = int(os.environ.get('JWT_EXPIRE_DAYS', 30))
STRIPE_API_KEY = os.environ.get('STRIPE_API_KEY', '')
FRONTEND_URL = os.environ.get('FRONTEND_URL', '')

stripe.api_key = STRIPE_API_KEY

client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

app = FastAPI(title="ArtisanAura API")
api = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

USE_MYSQL = os.environ.get("USE_MYSQL", "false").lower() == "true"

# ---------- Models ----------
class UserCreate(BaseModel):
    email: EmailStr
    password: str
    name: str

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class UserPublic(BaseModel):
    id: str
    email: str
    name: str

class TokenResponse(BaseModel):
    token: str
    user: UserPublic

class Product(BaseModel):
    id: str
    name: str
    description: str
    price: float
    category: str
    images: List[str]
    variants: List[str] = []
    material: str
    stock: int = 20
    rating: float = 0.0
    reviews_count: int = 0
    featured: bool = False

class ReviewCreate(BaseModel):
    product_id: str
    rating: int
    comment: str

class Review(BaseModel):
    id: str
    product_id: str
    user_id: str
    user_name: str
    rating: int
    comment: str
    created_at: str

class CartItem(BaseModel):
    product_id: str
    quantity: int
    variant: Optional[str] = None
    price: float

class Address(BaseModel):
    full_name: str
    line1: str
    city: str
    postal_code: str
    country: str = "US"
    phone: str

class OrderCreate(BaseModel):
    items: List[CartItem]
    address: Address
    payment_method: str  # 'stripe' or 'cod'

class Order(BaseModel):
    id: str
    user_id: str
    items: List[CartItem]
    address: Address
    total: float
    payment_method: str
    payment_status: str
    order_status: str
    stripe_session_id: Optional[str] = None
    stripe_session_url: Optional[str] = None
    created_at: str

# ---------- Helpers ----------
def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()

def verify_password(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode(), hashed.encode())
    except Exception:
        return False

def create_token(user_id: str) -> str:
    payload = {
        "sub": user_id,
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
        user_id = payload["sub"]
    except Exception:
        raise HTTPException(401, "Invalid token")
    user = await db.users.find_one({"id": user_id}, {"_id": 0, "password": 0})
    if not user:
        raise HTTPException(401, "User not found")
    return user

def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()

# ---------- Auth Routes ----------
@api.post("/auth/register", response_model=TokenResponse)
async def register(body: UserCreate):
    existing = await db.users.find_one({"email": body.email.lower()})
    if existing:
        raise HTTPException(400, "Email already registered")
    uid = str(uuid.uuid4())
    doc = {
        "id": uid,
        "email": body.email.lower(),
        "name": body.name,
        "password": hash_password(body.password),
        "created_at": now_iso(),
    }
    await db.users.insert_one(doc)
    return TokenResponse(token=create_token(uid), user=UserPublic(id=uid, email=doc["email"], name=doc["name"]))

@api.post("/auth/login", response_model=TokenResponse)
async def login(body: UserLogin):
    user = await db.users.find_one({"email": body.email.lower()})
    if not user or not verify_password(body.password, user["password"]):
        raise HTTPException(401, "Invalid credentials")
    return TokenResponse(token=create_token(user["id"]), user=UserPublic(id=user["id"], email=user["email"], name=user["name"]))

@api.get("/auth/me", response_model=UserPublic)
async def me(user=Depends(get_current_user)):
    return UserPublic(id=user["id"], email=user["email"], name=user["name"])

# ---------- Product Routes ----------
@api.get("/products", response_model=List[Product])
async def list_products(category: Optional[str] = None, q: Optional[str] = None, featured: Optional[bool] = None):
    query = {}
    if category and category != "All":
        query["category"] = category
    if featured is not None:
        query["featured"] = featured
    if q:
        query["$or"] = [
            {"name": {"$regex": q, "$options": "i"}},
            {"description": {"$regex": q, "$options": "i"}},
            {"material": {"$regex": q, "$options": "i"}},
        ]
    docs = await db.products.find(query, {"_id": 0}).to_list(500)
    return docs

@api.get("/products/categories")
async def categories():
    return ["All", "Necklaces", "Earrings", "Rings", "Bracelets", "Accessories"]

@api.get("/products/{pid}", response_model=Product)
async def get_product(pid: str):
    doc = await db.products.find_one({"id": pid}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "Product not found")
    return doc

# ---------- Reviews ----------
@api.get("/products/{pid}/reviews", response_model=List[Review])
async def product_reviews(pid: str):
    docs = await db.reviews.find({"product_id": pid}, {"_id": 0}).sort("created_at", -1).to_list(200)
    return docs

@api.post("/reviews", response_model=Review)
async def create_review(body: ReviewCreate, user=Depends(get_current_user)):
    rid = str(uuid.uuid4())
    doc = {
        "id": rid, "product_id": body.product_id, "user_id": user["id"],
        "user_name": user["name"], "rating": max(1, min(5, body.rating)),
        "comment": body.comment, "created_at": now_iso(),
    }
    await db.reviews.insert_one(doc)
    # Recalculate product rating
    reviews = await db.reviews.find({"product_id": body.product_id}, {"_id": 0, "rating": 1}).to_list(1000)
    if reviews:
        avg = sum(r["rating"] for r in reviews) / len(reviews)
        await db.products.update_one({"id": body.product_id}, {"$set": {"rating": round(avg, 1), "reviews_count": len(reviews)}})
    doc.pop("_id", None)
    return doc

# ---------- Wishlist ----------
@api.get("/wishlist")
async def get_wishlist(user=Depends(get_current_user)):
    w = await db.wishlists.find_one({"user_id": user["id"]}, {"_id": 0})
    ids = w.get("product_ids", []) if w else []
    if not ids:
        return []
    products = await db.products.find({"id": {"$in": ids}}, {"_id": 0}).to_list(500)
    return products

@api.post("/wishlist/{pid}")
async def add_wishlist(pid: str, user=Depends(get_current_user)):
    await db.wishlists.update_one(
        {"user_id": user["id"]},
        {"$addToSet": {"product_ids": pid}, "$setOnInsert": {"user_id": user["id"]}},
        upsert=True,
    )
    return {"ok": True}

@api.delete("/wishlist/{pid}")
async def remove_wishlist(pid: str, user=Depends(get_current_user)):
    await db.wishlists.update_one({"user_id": user["id"]}, {"$pull": {"product_ids": pid}})
    return {"ok": True}

# ---------- Orders ----------
@api.post("/orders", response_model=Order)
async def create_order(body: OrderCreate, user=Depends(get_current_user)):
    if not body.items:
        raise HTTPException(400, "Cart is empty")
    total = round(sum(i.price * i.quantity for i in body.items), 2)
    oid = str(uuid.uuid4())
    order = {
        "id": oid,
        "user_id": user["id"],
        "items": [i.model_dump() for i in body.items],
        "address": body.address.model_dump(),
        "total": total,
        "payment_method": body.payment_method,
        "payment_status": "pending",
        "order_status": "placed" if body.payment_method == "cod" else "awaiting_payment",
        "stripe_session_id": None,
        "stripe_session_url": None,
        "created_at": now_iso(),
    }

    if body.payment_method == "stripe":
        try:
            line_items = []
            for i in body.items:
                prod = await db.products.find_one({"id": i.product_id}, {"_id": 0})
                name = prod["name"] if prod else "Jewelry Item"
                line_items.append({
                    "price_data": {
                        "currency": "usd",
                        "product_data": {"name": name},
                        "unit_amount": int(round(i.price * 100)),
                    },
                    "quantity": i.quantity,
                })
            success_url = f"{FRONTEND_URL}/checkout-success?order_id={oid}"
            cancel_url = f"{FRONTEND_URL}/checkout-cancel?order_id={oid}"
            session = stripe.checkout.Session.create(
                payment_method_types=["card"],
                line_items=line_items,
                mode="payment",
                success_url=success_url,
                cancel_url=cancel_url,
                customer_email=user["email"],
                metadata={"order_id": oid, "user_id": user["id"]},
            )
            order["stripe_session_id"] = session.id
            order["stripe_session_url"] = session.url
        except Exception as e:
            logger.error(f"Stripe error: {e}")
            # Fallback: mark as pending; user can still see order
            order["payment_status"] = "stripe_unavailable"

    await db.orders.insert_one(order)
    order.pop("_id", None)
    return order

@api.get("/orders", response_model=List[Order])
async def list_orders(user=Depends(get_current_user)):
    docs = await db.orders.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(200)
    return docs

@api.get("/orders/{oid}", response_model=Order)
async def get_order(oid: str, user=Depends(get_current_user)):
    doc = await db.orders.find_one({"id": oid, "user_id": user["id"]}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "Order not found")
    return doc

@api.post("/orders/{oid}/verify")
async def verify_order(oid: str, user=Depends(get_current_user)):
    order = await db.orders.find_one({"id": oid, "user_id": user["id"]}, {"_id": 0})
    if not order:
        raise HTTPException(404, "Order not found")
    if order.get("stripe_session_id"):
        try:
            sess = stripe.checkout.Session.retrieve(order["stripe_session_id"])
            if sess.payment_status == "paid":
                await db.orders.update_one({"id": oid}, {"$set": {"payment_status": "paid", "order_status": "confirmed"}})
                return {"paid": True}
        except Exception as e:
            logger.error(f"verify error: {e}")
    return {"paid": order.get("payment_status") == "paid"}

# ---------- Seed ----------
SEED_PRODUCTS = [
    {"name": "Terracotta Sunset Necklace", "category": "Necklaces", "price": 68.00, "material": "Brass & Clay", "featured": True,
     "description": "Hand-shaped terracotta pendant on a hammered brass chain. Each piece is fired and glazed by our lead artisan in small batches.",
     "images": ["https://images.unsplash.com/photo-1644292954997-b3f09acc4c1e?w=900&q=80", "https://images.pexels.com/photos/10474291/pexels-photo-10474291.jpeg?w=900"],
     "variants": ["16 inch", "18 inch", "20 inch"]},
    {"name": "Moonstone Whisper Necklace", "category": "Necklaces", "price": 94.50, "material": "Sterling Silver & Moonstone", "featured": True,
     "description": "A single raw moonstone cradled in oxidized sterling silver. A quiet piece with soft iridescence.",
     "images": ["https://images.unsplash.com/photo-1611652022419-a9419f74343d?w=900&q=80"],
     "variants": ["18 inch"]},
    {"name": "Ochre Beaded Choker", "category": "Necklaces", "price": 42.00, "material": "Ceramic Beads",
     "description": "Hand-strung ceramic beads in warm ochre tones. Adjustable brass clasp.",
     "images": ["https://images.pexels.com/photos/9704263/pexels-photo-9704263.jpeg?w=900"], "variants": []},
    {"name": "Golden Fern Earrings", "category": "Earrings", "price": 52.00, "material": "Brass", "featured": True,
     "description": "Delicate fern silhouettes cast in solid brass. Featherweight and hypoallergenic posts.",
     "images": ["https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?w=900&q=80"], "variants": []},
    {"name": "Clay Bloom Drops", "category": "Earrings", "price": 34.00, "material": "Polymer Clay",
     "description": "Hand-sculpted floral drops in a warm palette of terracotta and cream.",
     "images": ["https://images.unsplash.com/photo-1630019852942-f89202989a59?w=900&q=80"], "variants": []},
    {"name": "Copper Crescent Hoops", "category": "Earrings", "price": 46.00, "material": "Copper", "featured": True,
     "description": "Hand-hammered copper crescents with a subtle patina. Sterling silver ear wires.",
     "images": ["https://images.unsplash.com/photo-1631982690223-8aa4be0a2497?w=900&q=80"], "variants": []},
    {"name": "Amber Signet Ring", "category": "Rings", "price": 78.00, "material": "Brass & Amber",
     "description": "A chunky signet crowned with a warm amber cabochon. Substantial and grounding.",
     "images": ["https://images.pexels.com/photos/7167019/pexels-photo-7167019.jpeg?w=900"],
     "variants": ["6", "7", "8", "9"]},
    {"name": "Twisted Vine Ring", "category": "Rings", "price": 58.00, "material": "Sterling Silver", "featured": True,
     "description": "A slender band twisted like a climbing vine. Handmade to order.",
     "images": ["https://images.unsplash.com/photo-1603561596112-db542e9b6d4d?w=900&q=80"],
     "variants": ["5", "6", "7", "8"]},
    {"name": "Stacking Trio Set", "category": "Rings", "price": 88.00, "material": "Mixed Metals",
     "description": "Three complementary bands designed to be worn together — brass, silver, and copper.",
     "images": ["https://images.unsplash.com/photo-1605100804763-247f67b3557e?w=900&q=80"],
     "variants": ["6", "7", "8"]},
    {"name": "River Stone Bracelet", "category": "Bracelets", "price": 48.00, "material": "Natural Stone",
     "description": "Smooth river stones threaded on hand-waxed linen. A grounding everyday piece.",
     "images": ["https://images.pexels.com/photos/37129473/pexels-photo-37129473.jpeg?w=900"], "variants": []},
    {"name": "Brass Cuff No. 4", "category": "Bracelets", "price": 72.00, "material": "Brass", "featured": True,
     "description": "A sculptural brass cuff, hand-forged and finished with a soft matte polish.",
     "images": ["https://images.unsplash.com/photo-1611591437281-460bfbe1220a?w=900&q=80"], "variants": []},
    {"name": "Wax Cord Wrap Bracelet", "category": "Bracelets", "price": 28.00, "material": "Waxed Cord & Bone",
     "description": "A minimal wrap in warm chestnut with a carved bone toggle closure.",
     "images": ["https://images.unsplash.com/photo-1620921586573-9bfbc5c8fe70?w=900&q=80"], "variants": []},
    {"name": "Silk Hair Ribbon", "category": "Accessories", "price": 22.00, "material": "Hand-dyed Silk",
     "description": "A long ribbon of hand-dyed silk in soft clay tones. Wear in your hair or as a choker.",
     "images": ["https://images.unsplash.com/photo-1584917865442-de89df76afd3?w=900&q=80"], "variants": []},
    {"name": "Leather Pouch", "category": "Accessories", "price": 38.00, "material": "Vegetable-tanned Leather",
     "description": "A hand-stitched leather pouch to hold your daily talismans.",
     "images": ["https://images.unsplash.com/photo-1590874103328-eac38a683ce7?w=900&q=80"], "variants": []},
    {"name": "Beaded Hair Pin Set", "category": "Accessories", "price": 26.00, "material": "Brass & Glass Beads",
     "description": "Three hand-beaded hair pins in warm sunset tones.",
     "images": ["https://images.unsplash.com/photo-1583292650898-7d22cd27ca6f?w=900&q=80"], "variants": []},
]

@app.on_event("startup")
async def seed():
    if USE_MYSQL:
        # MySQL portal DB is the source of truth — no seeding on our side.
        try:
            import mysql_backend as ms
            await ms.init_pool()
            logger.info("MySQL pool initialized")
        except Exception as e:
            logger.error(f"MySQL init failed (endpoints will 500 until reachable): {e}")
        return
    count = await db.products.count_documents({})
    if count == 0:
        docs = []
        for p in SEED_PRODUCTS:
            docs.append({
                "id": str(uuid.uuid4()),
                "name": p["name"], "description": p["description"], "price": p["price"],
                "category": p["category"], "images": p["images"], "variants": p.get("variants", []),
                "material": p["material"], "stock": 20, "rating": 0.0, "reviews_count": 0,
                "featured": p.get("featured", False),
            })
        await db.products.insert_many(docs)
        logger.info(f"Seeded {len(docs)} products")

    # Seed demo user
    demo = await db.users.find_one({"email": "demo@artisanaura.com"})
    if not demo:
        await db.users.insert_one({
            "id": str(uuid.uuid4()),
            "email": "demo@artisanaura.com",
            "name": "Demo User",
            "password": hash_password("Demo@1234"),
            "created_at": now_iso(),
        })
        logger.info("Seeded demo user")

@app.on_event("shutdown")
async def shutdown():
    client.close()
    try:
        import mysql_backend as ms
        await ms.close_pool()
    except Exception:
        pass

@api.get("/")
async def root():
    return {"message": "ArtisanAura API", "ok": True, "backend": "mysql" if USE_MYSQL else "mongo"}

if USE_MYSQL:
    from mysql_router import router as mysql_router
    app.include_router(mysql_router)
    logger.info("USE_MYSQL=true → mobile API is served from MySQL (portal DB)")
else:
    app.include_router(api)
    logger.info("USE_MYSQL=false → mobile API is served from MongoDB (demo data)")
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)
