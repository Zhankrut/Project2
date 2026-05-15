import { PrismaClient, Role, OtpType } from "@prisma/client";
import bcrypt from "bcryptjs";
import prisma from "../src/db/prisma.js";

// const prisma = new PrismaClient();

// ─── Helpers ────────────────────────────────────────────────────────────────

function randomBetween(min: number, max: number) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pickRandom<T>(arr: T[]): T {
    return arr[Math.floor(Math.random() * arr.length)];
}

function pickMultiple<T>(arr: T[], count: number): T[] {
    const shuffled = [...arr].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, count);
}

function futureDate(minutesFromNow: number) {
    return new Date(Date.now() + minutesFromNow * 60 * 1000);
}

// ─── Static Data ────────────────────────────────────────────────────────────

const CATEGORIES = [
    { name: "Electronics", image: "https://images.unsplash.com/photo-1519389950473-47ba0277781c?w=400" },
    { name: "Clothing & Apparel", image: "https://images.unsplash.com/photo-1512436991641-6745cdb1723f?w=400" },
    { name: "Books", image: "https://images.unsplash.com/photo-1512820790803-83ca734da794?w=400" },
    { name: "Home & Kitchen", image: "https://images.unsplash.com/photo-1556909114-f6e7ad7d3136?w=400" },
    { name: "Sports & Outdoors", image: "https://images.unsplash.com/photo-1517649763962-0c623066013b?w=400" },
    { name: "Toys & Games", image: "https://images.unsplash.com/photo-1558060370-d644479cb6f7?w=400" },
    { name: "Beauty & Personal Care", image: "https://images.unsplash.com/photo-1522338242992-e1a54906a8da?w=400" },
    { name: "Automotive", image: "https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?w=400" },
    { name: "Garden & Outdoor", image: "https://images.unsplash.com/photo-1416879595882-3373a0480b5b?w=400" },
    { name: "Food & Grocery", image: "https://images.unsplash.com/photo-1542838132-92c53300491e?w=400" },
];

const PRODUCTS_BY_CATEGORY: Record<
    string,
    { name: string; description: string; price: number; stock: number; image: string }[]
> = {
    "Electronics": [
        { name: "Samsung 65\" 4K QLED TV", description: "Stunning 4K QLED display with Quantum HDR and built-in Alexa.", price: 999.99, stock: 45, image: "https://images.unsplash.com/photo-1593359677879-a4bb92f829d1?w=400" },
        { name: "Apple MacBook Pro 14\"", description: "M3 Pro chip, 18GB RAM, 512GB SSD. Power meets portability.", price: 1999.00, stock: 30, image: "https://images.unsplash.com/photo-1611186871525-eab3ef34c8a5?w=400" },
        { name: "Sony WH-1000XM5 Headphones", description: "Industry-leading noise cancellation with 30-hour battery life.", price: 349.99, stock: 80, image: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=400" },
        { name: "iPhone 15 Pro Max", description: "Titanium design, A17 Pro chip, 48MP camera system.", price: 1199.00, stock: 60, image: "https://images.unsplash.com/photo-1695048133142-1a20484d2569?w=400" },
        { name: "iPad Air 11\" M2", description: "M2 chip, Liquid Retina display, all-day battery, Apple Pencil Pro support.", price: 749.00, stock: 50, image: "https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?w=400" },
        { name: "Dell XPS 15 Laptop", description: "Intel Core i9, 32GB RAM, RTX 4070, InfinityEdge OLED display.", price: 2499.99, stock: 20, image: "https://images.unsplash.com/photo-1593642632559-0c6d3fc62b89?w=400" },
        { name: "Canon EOS R6 Mark II", description: "24.2 MP full-frame mirrorless camera with Dual Pixel CMOS AF II.", price: 2499.00, stock: 25, image: "https://images.unsplash.com/photo-1510127034890-ba27508e9f1c?w=400" },
        { name: "Logitech MX Master 3S Mouse", description: "8K DPI sensor, silent clicks, MagSpeed scrolling, multi-device.", price: 99.99, stock: 150, image: "https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?w=400" },
        { name: "Samsung Galaxy S24 Ultra", description: "200MP camera, Snapdragon 8 Gen 3, built-in S Pen, 5000mAh battery.", price: 1299.00, stock: 55, image: "https://images.unsplash.com/photo-1711506991604-26a92f65e669?w=400" },
        { name: "Apple Watch Series 9", description: "Advanced health sensors, Double Tap gesture, Always-On Retina display.", price: 399.00, stock: 90, image: "https://images.unsplash.com/photo-1546868871-7041f2a55e12?w=400" },
        { name: "ASUS ROG Zephyrus G14", description: "AMD Ryzen 9, RTX 4070, 16GB RAM, 14-inch QHD+ 165Hz gaming laptop.", price: 1799.00, stock: 18, image: "https://images.unsplash.com/photo-1593642632559-0c6d3fc62b89?w=400" },
        { name: "Bose SoundLink Max Speaker", description: "Portable Bluetooth speaker with 20-hour battery and IP67 waterproofing.", price: 399.00, stock: 70, image: "https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?w=400" },
    ],
    "Clothing & Apparel": [
        { name: "Levi's 511 Slim Jeans", description: "Classic slim-fit jeans in stretch denim for all-day comfort.", price: 59.99, stock: 200, image: "https://images.unsplash.com/photo-1542272604-787c3835535d?w=400" },
        { name: "Nike Air Force 1 '07", description: "Iconic basketball shoe with durable leather upper and Air cushioning.", price: 110.00, stock: 150, image: "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=400" },
        { name: "Adidas Ultraboost 23", description: "Premium running shoe with responsive BOOST midsole and Primeknit upper.", price: 190.00, stock: 120, image: "https://images.unsplash.com/photo-1551107696-a4b0c5a0d9a2?w=400" },
        { name: "The North Face Fleece Jacket", description: "100% recycled fleece, full-zip, perfect for layering in cold weather.", price: 129.00, stock: 85, image: "https://images.unsplash.com/photo-1544441893-675973e31985?w=400" },
        { name: "Ralph Lauren Polo Shirt", description: "Classic fit polo in soft cotton piqué with iconic embroidered logo.", price: 89.50, stock: 180, image: "https://images.unsplash.com/photo-1581655353564-df123a1eb820?w=400" },
        { name: "Zara Floral Midi Dress", description: "Elegant floral-print midi dress with wrap front and flutter sleeves.", price: 49.99, stock: 95, image: "https://images.unsplash.com/photo-1572804013309-59a88b7e92f1?w=400" },
        { name: "H&M Slim-Fit Chinos", description: "Stretch cotton chinos with slim fit and five-pocket design.", price: 34.99, stock: 220, image: "https://images.unsplash.com/photo-1506629082955-511b1aa562c8?w=400" },
        { name: "Uniqlo Ultra Light Down Jacket", description: "Lightweight, packable puffer jacket with superior warmth-to-weight ratio.", price: 89.90, stock: 140, image: "https://images.unsplash.com/photo-1551028719-00167b16eac5?w=400" },
    ],
    "Books": [
        { name: "Atomic Habits by James Clear", description: "Tiny changes, remarkable results. The definitive guide to building good habits.", price: 16.99, stock: 300, image: "https://images.unsplash.com/photo-1543002588-bfa74002ed7e?w=400" },
        { name: "The Psychology of Money", description: "Morgan Housel on timeless lessons about wealth, greed, and happiness.", price: 14.99, stock: 280, image: "https://images.unsplash.com/photo-1554244933-d876deb6b2ff?w=400" },
        { name: "Dune by Frank Herbert", description: "The epic science-fiction saga set on the desert planet Arrakis.", price: 12.99, stock: 200, image: "https://images.unsplash.com/photo-1532012197267-da84d127e765?w=400" },
        { name: "Deep Work by Cal Newport", description: "Rules for focused success in a distracted world.", price: 15.99, stock: 250, image: "https://images.unsplash.com/photo-1497633762265-9d179a990aa6?w=400" },
        { name: "The Lean Startup", description: "Eric Ries' revolutionary approach to building businesses and products.", price: 18.99, stock: 160, image: "https://images.unsplash.com/photo-1589829085413-56de8ae18c73?w=400" },
        { name: "Clean Code by Robert Martin", description: "A handbook of agile software craftsmanship every developer must read.", price: 39.99, stock: 120, image: "https://images.unsplash.com/photo-1461360370896-922624d12aa1?w=400" },
        { name: "Sapiens: A Brief History", description: "Yuval Noah Harari's sweeping narrative of human history.", price: 17.99, stock: 310, image: "https://images.unsplash.com/photo-1507842217343-583bb7270b66?w=400" },
        { name: "Zero to One by Peter Thiel", description: "Notes on startups, or how to build the future.", price: 13.99, stock: 190, image: "https://images.unsplash.com/photo-1481627834876-b7833e8f5570?w=400" },
    ],
    "Home & Kitchen": [
        { name: "Instant Pot Duo 7-in-1", description: "7-in-1 electric pressure cooker: pressure cooker, slow cooker, rice cooker, and more.", price: 79.95, stock: 100, image: "https://images.unsplash.com/photo-1585515320310-259814833e62?w=400" },
        { name: "Dyson V15 Detect Vacuum", description: "Laser reveals invisible dust. Intelligent suction optimized automatically.", price: 749.99, stock: 40, image: "https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=400" },
        { name: "KitchenAid Stand Mixer", description: "5-quart tilt-head stand mixer with 10 speeds and 59-point planetary mixing.", price: 449.99, stock: 35, image: "https://images.unsplash.com/photo-1556909114-f6e7ad7d3136?w=400" },
        { name: "Nespresso Vertuo Next", description: "Brew 5 cup sizes of centrifusion-extracted coffee with one touch.", price: 179.00, stock: 75, image: "https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=400" },
        { name: "Philips Hue Starter Kit", description: "3 smart white & colour ambiance bulbs with Hue Bridge for full smart control.", price: 149.99, stock: 90, image: "https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=400" },
        { name: "Roomba j9+ Robot Vacuum", description: "Self-empties, auto-refills mopping pad, obstacle avoidance, smart mapping.", price: 899.99, stock: 22, image: "https://images.unsplash.com/photo-1518640467707-6811f4a6ab73?w=400" },
        { name: "Le Creuset Dutch Oven 5.5 Qt", description: "Enameled cast iron for superior heat distribution and retention.", price: 399.95, stock: 48, image: "https://images.unsplash.com/photo-1596040033229-a9821ebd058d?w=400" },
    ],
    "Sports & Outdoors": [
        { name: "Peloton Bike+", description: "Premium indoor cycling bike with 24\" rotating HD touchscreen.", price: 2495.00, stock: 15, image: "https://images.unsplash.com/photo-1534438327276-14e5300c3a48?w=400" },
        { name: "Garmin Forerunner 965", description: "Premium GPS running smartwatch with AMOLED display and full-color maps.", price: 599.99, stock: 45, image: "https://images.unsplash.com/photo-1575311373937-040b8e1fd5b6?w=400" },
        { name: "Yeti Tundra 45 Cooler", description: "Rotomolded cooler with up to 10-day ice retention and bear-proof construction.", price: 325.00, stock: 60, image: "https://images.unsplash.com/photo-1622260614153-03223fb72052?w=400" },
        { name: "Hydro Flask 32oz Water Bottle", description: "TempShield insulation keeps drinks cold 24 hrs, hot 12 hrs.", price: 44.95, stock: 200, image: "https://images.unsplash.com/photo-1602143407151-7111542de6e8?w=400" },
        { name: "Manduka PRO Yoga Mat", description: "6mm dense cushioning, lifetime guarantee, eco-certified rubber.", price: 120.00, stock: 110, image: "https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?w=400" },
        { name: "TRX All-in-One Suspension Trainer", description: "Full-body workout system using bodyweight and gravity. Includes anchor.", price: 169.95, stock: 85, image: "https://images.unsplash.com/photo-1571019614242-c5c5dee9f50b?w=400" },
    ],
    "Toys & Games": [
        { name: "LEGO Technic Bugatti Bolide", description: "3625-piece replica of the iconic Bugatti Bolide hypercar.", price: 179.99, stock: 55, image: "https://images.unsplash.com/photo-1615510624-73k4c7a3b6d?w=400" },
        { name: "Hasbro Monopoly Classic", description: "The classic trading and property board game for the whole family.", price: 19.99, stock: 300, image: "https://images.unsplash.com/photo-1632501641765-e568d28b0015?w=400" },
        { name: "Nintendo Switch OLED", description: "Vivid 7-inch OLED screen, enhanced audio, 64GB internal storage.", price: 349.99, stock: 70, image: "https://images.unsplash.com/photo-1578303512597-81e6cc155b3e?w=400" },
        { name: "Play-Doh Ultimate Color Collection", description: "65 cans of non-toxic modeling compound in 65 different colors.", price: 29.99, stock: 180, image: "https://images.unsplash.com/photo-1558060370-d644479cb6f7?w=400" },
        { name: "Barbie Dreamhouse", description: "3-story dollhouse with 75+ furniture and accessories, elevator, and pool.", price: 199.99, stock: 40, image: "https://images.unsplash.com/photo-1585366119957-e9730b6d0f60?w=400" },
        { name: "Hot Wheels 20-Car Gift Pack", description: "20 die-cast vehicles in 1:64 scale with exclusive designs.", price: 24.99, stock: 250, image: "https://images.unsplash.com/photo-1581235720704-06d3acfcb36f?w=400" },
    ],
    "Beauty & Personal Care": [
        { name: "Dyson Airwrap Multi-Styler", description: "Styles, waves, curls, and dries hair simultaneously with no extreme heat.", price: 599.99, stock: 35, image: "https://images.unsplash.com/photo-1522338242992-e1a54906a8da?w=400" },
        { name: "CeraVe Moisturizing Cream", description: "Developed with dermatologists, with 3 essential ceramides and hyaluronic acid.", price: 19.99, stock: 400, image: "https://images.unsplash.com/photo-1556228841-a3c527ebefe5?w=400" },
        { name: "Oral-B Pro 1000 Electric Toothbrush", description: "Removes 100% more plaque than a manual brush with 3D cleaning action.", price: 49.99, stock: 150, image: "https://images.unsplash.com/photo-1559591935-c84a4bbe5d30?w=400" },
        { name: "Fenty Beauty Pro Filt'r Foundation", description: "50 shades, long-wear, soft matte finish, oil-free formula.", price: 38.00, stock: 200, image: "https://images.unsplash.com/photo-1522338242992-e1a54906a8da?w=400" },
        { name: "Philips Norelco Shaver 9000", description: "SenseIQ technology adapts to beard density; flexible heads follow facial contours.", price: 269.99, stock: 60, image: "https://images.unsplash.com/photo-1585747860715-2ba37e788b70?w=400" },
    ],
    "Automotive": [
        { name: "NOCO Boost Plus GB40 Jump Starter", description: "1000A jump starter for up to 6-litre gasoline and 3-litre diesel engines.", price: 99.95, stock: 90, image: "https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?w=400" },
        { name: "Garmin DriveSmart 66 GPS", description: "6-inch GPS navigator with live traffic, voice-activated assistant, and driver alerts.", price: 199.99, stock: 70, image: "https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?w=400" },
        { name: "Chemical Guys Car Wash Kit", description: "Complete 16-piece car wash and detailing kit with foam cannon.", price: 89.99, stock: 100, image: "https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=400" },
        { name: "Michelin Pilot Sport 4S (225/40R18)", description: "Ultra-high performance summer tire with excellent wet and dry grip.", price: 219.00, stock: 48, image: "https://images.unsplash.com/photo-1558979158-65a1eaa08691?w=400" },
        { name: "BlackVue DR970X-2CH Dashcam", description: "4K front + Full HD rear dashcam with built-in Wi-Fi, GPS, and parking mode.", price: 499.00, stock: 35, image: "https://images.unsplash.com/photo-1603584173870-7f23fdae1b7a?w=400" },
    ],
    "Garden & Outdoor": [
        { name: "Weber Spirit II E-310 Gas Grill", description: "3-burner gas grill with porcelain-enameled cast-iron grates and side tables.", price: 549.00, stock: 28, image: "https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=400" },
        { name: "Husqvarna 450 Chainsaw", description: "Professional-grade 50.2cc X-Torq engine with LowVib anti-vibration system.", price: 499.95, stock: 20, image: "https://images.unsplash.com/photo-1416879595882-3373a0480b5b?w=400" },
        { name: "Miracle-Gro Garden Soil (2 cu ft)", description: "Feeds plants for up to 3 months; improved soil structure for stronger roots.", price: 12.98, stock: 500, image: "https://images.unsplash.com/photo-1416879595882-3373a0480b5b?w=400" },
        { name: "Fiskars 9884 Bypass Pruning Shears", description: "Fully hardened, precision-ground steel blade stays sharp longer.", price: 29.99, stock: 175, image: "https://images.unsplash.com/photo-1416879595882-3373a0480b5b?w=400" },
    ],
    "Food & Grocery": [
        { name: "Organic Green Tea (100 bags)", description: "Premium Japanese sencha green tea, certified organic, individually wrapped.", price: 14.99, stock: 350, image: "https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=400" },
        { name: "Kirkland Signature Olive Oil 2L", description: "Extra virgin, cold-pressed olive oil from the Mediterranean.", price: 21.99, stock: 200, image: "https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=400" },
        { name: "Kind Dark Chocolate Variety Pack", description: "24 bars of assorted Dark Chocolate flavors, gluten-free and non-GMO.", price: 26.99, stock: 300, image: "https://images.unsplash.com/photo-1548907040-4baa42d10919?w=400" },
        { name: "Lavazza Super Crema Espresso Beans 1kg", description: "Medium roast Italian espresso beans with notes of hazelnut and brown sugar.", price: 29.99, stock: 180, image: "https://images.unsplash.com/photo-1447933601403-0c6688de566e?w=400" },
        { name: "Himalayan Pink Salt Grinder", description: "Coarse-ground Himalayan pink salt with adjustable ceramic grinder.", price: 8.99, stock: 400, image: "https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=400" },
    ],
};

const FIRST_NAMES = [
    "Aarav", "Priya", "Rohan", "Sneha", "Vikram", "Ananya", "Arjun", "Kavya", "Rahul",
    "Pooja", "Amit", "Neha", "Sanjay", "Divya", "Kiran", "Meera", "Rajesh", "Sunita",
    "Deepak", "Riya", "Manish", "Shreya", "Suresh", "Anjali", "Nikhil", "Swati",
    "Aditya", "Kritika", "Gaurav", "Simran", "James", "Sarah", "Michael", "Emma",
    "David", "Olivia", "Daniel", "Sophia", "Robert", "Isabella", "William", "Mia",
    "Liang", "Yuki", "Aiko", "Chen", "Min", "Fatima", "Omar", "Leila",
];

const LAST_NAMES = [
    "Sharma", "Patel", "Singh", "Kumar", "Verma", "Gupta", "Joshi", "Mehta", "Shah",
    "Yadav", "Chaudhary", "Mishra", "Pandey", "Tiwari", "Rao", "Reddy", "Nair", "Menon",
    "Smith", "Johnson", "Williams", "Brown", "Jones", "Miller", "Davis", "Wilson",
    "Taylor", "Anderson", "Thomas", "Jackson", "White", "Harris", "Martin", "Thompson",
    "Wang", "Li", "Zhang", "Chen", "Liu", "Park", "Kim", "Lee", "Tanaka", "Sato",
];

const REVIEW_COMMENTS = [
    "Absolutely love this product! Exceeded my expectations in every way.",
    "Great value for money. Works exactly as described.",
    "Decent product but the packaging was damaged on arrival.",
    "Highly recommend! My friends are already asking where I bought it.",
    "Quality is top-notch. Will definitely buy again.",
    "Arrived quickly and in perfect condition. Very happy.",
    "Okay product but I expected better build quality at this price.",
    "Five stars without hesitation. Game changer for my daily routine.",
    "A bit disappointed with the performance. Not as advertised.",
    "Excellent craftsmanship and attention to detail. Worth every rupee.",
    "Good but not great. There are better options out there.",
    "Delivery was fast and product is exactly what I wanted!",
    "Not bad, but the color looks different from the photos.",
    "Amazing product! Using it every single day now.",
    "Build quality feels cheap for the price. Disappointed.",
    "Works perfectly. Setup was easy and instructions are clear.",
    "Bought this as a gift and the recipient absolutely loved it!",
    "Very durable. Been using it for months with no issues.",
    "Solid product. Does what it says on the tin.",
    "Excellent purchase! Fast delivery, great packaging.",
];

const ORDER_STATUSES = ["pending", "confirmed", "processing", "shipped", "delivered", "cancelled", "refunded"];
const PAYMENT_METHODS = ["credit_card", "debit_card", "upi", "net_banking", "wallet", "cod"];
const PAYMENT_STATUSES = ["pending", "completed", "failed", "refunded"];

// ─── Main Seed Function ─────────────────────────────────────────────────────

async function main() {
    console.log("🌱 Starting seed...\n");

    // ── 1. Categories ──────────────────────────────────────────────────────────
    console.log("📂 Seeding categories...");
    const categoryRecords = await Promise.all(
        CATEGORIES.map((cat) =>
            prisma.category.upsert({
                where: { categoryId: 0 }, // force create; adjust if you add unique on name
                update: {},
                create: cat,
            }).catch(() =>
                prisma.category.create({ data: cat })
            )
        )
    );

    // Fallback: just create all
    const categories = await prisma.category.findMany();
    console.log(`   ✅ ${categories.length} categories created`);

    // ── 2. Products ────────────────────────────────────────────────────────────
    console.log("📦 Seeding products...");
    for (const category of categories) {
        const prods = PRODUCTS_BY_CATEGORY[category.name] ?? [];
        for (const p of prods) {
            await prisma.product.create({
                data: {
                    name: p.name,
                    description: p.description,
                    price: p.price,
                    stockQuantity: p.stock,
                    image: p.image,
                    categoryId: category.categoryId,
                },
            });
        }
    }
    const products = await prisma.product.findMany();
    console.log(`   ✅ ${products.length} products created`);

    // ── 3. Users ───────────────────────────────────────────────────────────────
    console.log("👤 Seeding users...");
    const passwordHash = await bcrypt.hash("Password123!", 10);

    // Admin
    const admin = await prisma.user.create({
        data: {
            username: "admin_superuser",
            email: "admin@shopease.com",
            passwordHash,
            firstName: "Super",
            lastName: "Admin",
            profileImage: "https://i.pravatar.cc/150?img=1",
            isVerified: true,
            role: Role.ADMIN,
        },
    });

    // Sellers
    const sellerData = Array.from({ length: 10 }, (_, i) => {
        const fn = pickRandom(FIRST_NAMES);
        const ln = pickRandom(LAST_NAMES);
        return {
            username: `seller_${fn.toLowerCase()}${i + 1}`,
            email: `seller${i + 1}@shopease.com`,
            passwordHash,
            firstName: fn,
            lastName: ln,
            profileImage: `https://i.pravatar.cc/150?img=${i + 10}`,
            isVerified: true,
            role: Role.SELLER,
        };
    });
    await prisma.user.createMany({ data: sellerData });

    // Regular users
    const userData = Array.from({ length: 80 }, (_, i) => {
        const fn = FIRST_NAMES[i % FIRST_NAMES.length];
        const ln = LAST_NAMES[i % LAST_NAMES.length];
        return {
            username: `${fn.toLowerCase()}_${ln.toLowerCase()}${i + 1}`,
            email: `user${i + 1}@example.com`,
            passwordHash,
            firstName: fn,
            lastName: ln,
            profileImage: i % 3 !== 0 ? `https://i.pravatar.cc/150?img=${(i % 70) + 1}` : null,
            isVerified: i % 5 !== 0,
            role: Role.USER,
        };
    });
    await prisma.user.createMany({ data: userData });

    const allUsers = await prisma.user.findMany({ where: { role: Role.USER } });
    console.log(`   ✅ ${allUsers.length + 11} users created (1 admin, 10 sellers, ${allUsers.length} customers)`);

    // ── 4. OTPs ────────────────────────────────────────────────────────────────
    console.log("🔐 Seeding OTPs...");
    const otpSamples = allUsers.slice(0, 20).map((u, i) => ({
        userId: u.userId,
        code: String(randomBetween(100000, 999999)),
        type: [OtpType.REGISTER, OtpType.RESET_PASSWORD, OtpType.LOGIN_VERIFY][i % 3],
        expiresAt: futureDate(i % 2 === 0 ? -5 : 15), // some expired, some valid
        verified: i % 3 === 0,
    }));
    await prisma.otp.createMany({ data: otpSamples });
    console.log(`   ✅ ${otpSamples.length} OTPs created`);

    // ── 5. Cart Items ──────────────────────────────────────────────────────────
    console.log("🛒 Seeding cart items...");
    const cartUsers = allUsers.slice(0, 40);
    const cartItemsData: { userId: number; productId: number; quantity: number }[] = [];
    for (const user of cartUsers) {
        const cartProducts = pickMultiple(products, randomBetween(1, 5));
        for (const product of cartProducts) {
            cartItemsData.push({
                userId: user.userId,
                productId: product.productId,
                quantity: randomBetween(1, 4),
            });
        }
    }
    await prisma.cartItem.createMany({ data: cartItemsData });
    console.log(`   ✅ ${cartItemsData.length} cart items created`);

    // ── 6. Orders + OrderItems + Payments ─────────────────────────────────────
    console.log("📋 Seeding orders...");
    let orderCount = 0;
    let orderItemCount = 0;
    let paymentCount = 0;

    for (const user of allUsers) {
        const numOrders = randomBetween(0, 6);
        for (let o = 0; o < numOrders; o++) {
            const orderProducts = pickMultiple(products, randomBetween(1, 6));
            let total = 0;
            const items = orderProducts.map((p) => {
                const qty = randomBetween(1, 3);
                const price = Number(p.price);
                total += price * qty;
                return { productId: p.productId, quantity: qty, price };
            });

            const status = pickRandom(ORDER_STATUSES);
            const daysAgo = randomBetween(1, 365);
            const createdAt = new Date(Date.now() - daysAgo * 86400000);

            const order = await prisma.order.create({
                data: {
                    userId: user.userId,
                    status,
                    total: parseFloat(total.toFixed(2)),
                    createdAt,
                    items: {
                        createMany: {
                            data: items.map((it) => ({
                                productId: it.productId,
                                quantity: it.quantity,
                                price: it.price,
                            })),
                        },
                    },
                },
            });
            orderCount++;
            orderItemCount += items.length;

            // Payment (most orders have one, some have none yet)
            if (Math.random() > 0.1) {
                const payStatus =
                    status === "delivered" ? "completed" :
                        status === "cancelled" ? pickRandom(["failed", "refunded"]) :
                            status === "refunded" ? "refunded" :
                                pickRandom(["pending", "completed"]);

                await prisma.payment.create({
                    data: {
                        orderId: order.orderId,
                        paymentMethod: pickRandom(PAYMENT_METHODS),
                        amount: parseFloat(total.toFixed(2)),
                        status: payStatus,
                        createdAt,
                    },
                });
                paymentCount++;
            }
        }
    }
    console.log(`   ✅ ${orderCount} orders, ${orderItemCount} order items, ${paymentCount} payments created`);

    // ── 7. Reviews ─────────────────────────────────────────────────────────────
    console.log("⭐ Seeding reviews...");
    const reviewsData: {
        userId: number; productId: number; rating: number; comment: string; createdAt: Date;
    }[] = [];
    const reviewSet = new Set<string>(); // prevent duplicate (userId, productId)

    for (const user of allUsers.slice(0, 60)) {
        const reviewProducts = pickMultiple(products, randomBetween(1, 8));
        for (const product of reviewProducts) {
            const key = `${user.userId}-${product.productId}`;
            if (reviewSet.has(key)) continue;
            reviewSet.add(key);
            reviewsData.push({
                userId: user.userId,
                productId: product.productId,
                rating: randomBetween(1, 5),
                comment: Math.random() > 0.15 ? pickRandom(REVIEW_COMMENTS) : "",
                createdAt: new Date(Date.now() - randomBetween(1, 300) * 86400000),
            });
        }
    }
    await prisma.review.createMany({ data: reviewsData });
    console.log(`   ✅ ${reviewsData.length} reviews created`);

    // ── Summary ─────────────────────────────────────────────────────────────────
    console.log("\n✨ Seed complete!\n");
    console.log("📊 Summary:");
    console.log(`   Categories : ${categories.length}`);
    console.log(`   Products   : ${products.length}`);
    console.log(`   Users      : ${allUsers.length + 11}`);
    console.log(`   OTPs       : ${otpSamples.length}`);
    console.log(`   Cart Items : ${cartItemsData.length}`);
    console.log(`   Orders     : ${orderCount}`);
    console.log(`   OrderItems : ${orderItemCount}`);
    console.log(`   Payments   : ${paymentCount}`);
    console.log(`   Reviews    : ${reviewsData.length}`);
    console.log("\n🔑 Default password for all seeded users: Password123!");
}

main()
    .catch((e) => {
        console.error("❌ Seed failed:", e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });