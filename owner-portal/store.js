/* Shared data layer: products and homepage images sync through Supabase; cart and
   wishlist preferences remain local to the customer's browser. */
const STORE_KEYS = { PRODUCTS: "hh_products", CART: "hh_cart", HOME_IMAGES: "hh_home_images", WISHLIST: "hh_wishlist", RECENT: "hh_recent" };
const WHATSAPP_NUMBER = "2348055369585";
const PRODUCT_IMAGE_BUCKET = "product-images";
const HOMEPAGE_IMAGE_BUCKET = "homepage-images";
const MAX_PRODUCT_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_PRODUCT_IMAGE_WIDTH = 1200;
const PRODUCT_FIELDS = "id, name, category, price, description, image, images, available, stock, sizes, variants, variant_inventory, created_at";
const LEGACY_PRODUCT_FIELDS = "id, name, category, price, description, image, available, sizes, created_at";
let productsRequest = null;
let cachedProducts = null;
let homeImagesRequest = null;
let cachedHomeImages = null;
const supabaseClient = window.supabase && window.SUPABASE_CONFIG && window.SUPABASE_CONFIG.url && !window.SUPABASE_CONFIG.url.includes("PASTE_")
  ? window.supabase.createClient(window.SUPABASE_CONFIG.url, window.SUPABASE_CONFIG.anonKey)
  : null;

const DEFAULT_HOME_IMAGES = {
  hero: "https://haneehah-enterprises.vercel.app/assets/IMG-20260817-WA0158.jpg",
  "collection-abayas": "https://haneehah-enterprises.vercel.app/assets/IMG-20260817-WA0159.jpg",
  "collection-hijabs": "https://haneehah-enterprises.vercel.app/assets/IMG-20260817-WA0162.jpg",
  "collection-jalabiyas": "https://haneehah-enterprises.vercel.app/assets/IMG-20260817-WA0150.jpg",
  "collection-prayer": "https://haneehah-enterprises.vercel.app/assets/IMG-20260817-WA0155.jpg",
  "collection-qurans": "https://haneehah-enterprises.vercel.app/assets/IMG-20260817-WA0156.jpg",
  "collection-gifts": "https://haneehah-enterprises.vercel.app/assets/IMG-20260817-WA0163.jpg",
  "moment-her": "https://haneehah-enterprises.vercel.app/assets/IMG-20260817-WA0161.jpg",
  "moment-him": "https://haneehah-enterprises.vercel.app/assets/IMG-20260817-WA0151.jpg",
  "moment-home": "https://haneehah-enterprises.vercel.app/assets/IMG-20260817-WA0154.jpg",
  story: "https://haneehah-enterprises.vercel.app/assets/brand-flyer.jpg",
  "instagram-1": "https://haneehah-enterprises.vercel.app/assets/IMG-20260817-WA0159.jpg",
  "instagram-2": "https://haneehah-enterprises.vercel.app/assets/IMG-20260817-WA0155.jpg",
  "instagram-3": "https://haneehah-enterprises.vercel.app/assets/IMG-20260817-WA0163.jpg",
  "instagram-4": "https://haneehah-enterprises.vercel.app/assets/IMG-20260817-WA0150.jpg",
  "instagram-5": "https://haneehah-enterprises.vercel.app/assets/IMG-20260817-WA0161.jpg"
};

const LOCAL_PRODUCT_IMAGES = [
  "https://haneehah-enterprises.vercel.app/assets/IMG-20260817-WA0159.jpg", "https://haneehah-enterprises.vercel.app/assets/IMG-20260817-WA0161.jpg", "https://haneehah-enterprises.vercel.app/assets/IMG-20260817-WA0150.jpg",
  "https://haneehah-enterprises.vercel.app/assets/IMG-20260817-WA0151.jpg", "https://haneehah-enterprises.vercel.app/assets/IMG-20260817-WA0162.jpg", "https://haneehah-enterprises.vercel.app/assets/IMG-20260817-WA0163.jpg",
  "https://haneehah-enterprises.vercel.app/assets/IMG-20260817-WA0156.jpg", "https://haneehah-enterprises.vercel.app/assets/IMG-20260817-WA0157.jpg", "https://haneehah-enterprises.vercel.app/assets/IMG-20260817-WA0155.jpg",
  "https://haneehah-enterprises.vercel.app/assets/IMG-20260817-WA0152.jpg", "https://haneehah-enterprises.vercel.app/assets/IMG-20260817-WA0153.jpg", "https://haneehah-enterprises.vercel.app/assets/IMG-20260817-WA0158.jpg"
];

const DEFAULT_PRODUCTS = [
  { id: "p1", name: "Classic Black Abaya", category: "Abayas", price: 25000, image: LOCAL_PRODUCT_IMAGES[0], description: "Flowy everyday abaya with soft finish.", available: true },
  { id: "p2", name: "Embroidered Occasion Abaya", category: "Abayas", price: 38000, image: LOCAL_PRODUCT_IMAGES[1], description: "Premium embroidered abaya for special events.", available: true },
  { id: "p3", name: "Men's Jalabiya", category: "Jalabiyas", price: 20000, image: LOCAL_PRODUCT_IMAGES[2], description: "Comfortable traditional wear for men.", available: false },
  { id: "p4", name: "Boys' Jalabiya", category: "Jalabiyas", price: 12000, image: LOCAL_PRODUCT_IMAGES[3], description: "Kids' size traditional wear.", available: true },
  { id: "p5", name: "Premium Chiffon Hijab", category: "Hijabs", price: 6000, image: LOCAL_PRODUCT_IMAGES[4], description: "Soft chiffon hijab, various colours.", available: true },
  { id: "p6", name: "Instant Hijab", category: "Hijabs", price: 4500, image: LOCAL_PRODUCT_IMAGES[5], description: "Easy no-pin instant hijab.", available: true },
  { id: "p7", name: "Standard Quran (Medium)", category: "Qurans", price: 8000, image: LOCAL_PRODUCT_IMAGES[6], description: "Clear print, durable cover.", available: true },
  { id: "p8", name: "Pocket Quran", category: "Qurans", price: 5000, image: LOCAL_PRODUCT_IMAGES[7], description: "Compact travel-size Quran.", available: false },
  { id: "p9", name: "Prayer Mat", category: "Prayer Essentials", price: 7000, image: LOCAL_PRODUCT_IMAGES[8], description: "Cushioned prayer mat.", available: true },
  { id: "p10", name: "Digital Tasbih Counter", category: "Prayer Essentials", price: 3500, image: LOCAL_PRODUCT_IMAGES[9], description: "Digital dhikr counter.", available: true },
  { id: "p11", name: "Islamic Wall Art", category: "Gifts & More", price: 9500, image: LOCAL_PRODUCT_IMAGES[10], description: "Elegant calligraphy wall decoration.", available: true },
  { id: "p12", name: "Gift Set Bundle", category: "Gifts & More", price: 15000, image: LOCAL_PRODUCT_IMAGES[11], description: "Curated Islamic gift bundle.", available: false }
];

function normalizeProducts(products) {
  return products.map((product, index) => {
    const image = typeof product.image === "string" ? product.image : "";
    return {
    ...product,
    category: typeof product.category === "string" ? product.category.trim() : "Uncategorised",
    sizes: Array.isArray(product.sizes) ? product.sizes : defaultSizesForCategory(product.category),
    variants: Array.isArray(product.variants) ? product.variants : [],
    variant_inventory: Array.isArray(product.variant_inventory) ? product.variant_inventory : [],
    image: !image || image.includes("brand-flyer") || image.includes("unsplash")
      ? LOCAL_PRODUCT_IMAGES[index % LOCAL_PRODUCT_IMAGES.length]
      : image
    };
  });
}

function getWishlist() {
  try { const saved = JSON.parse(localStorage.getItem(STORE_KEYS.WISHLIST)); return Array.isArray(saved) ? saved : []; } catch { return []; }
}

function isWishlisted(productId) { return getWishlist().includes(productId); }

function hasProductStock(product) {
  const combinations = Array.isArray(product.variant_inventory) ? product.variant_inventory : [];
  return !!product.available && product.stock !== 0 && (!combinations.length || combinations.some((item) => item.available !== false && Number(item.stock) > 0));
}

function toggleWishlist(productId) {
  const wishlist = getWishlist();
  const next = wishlist.includes(productId) ? wishlist.filter((id) => id !== productId) : [...wishlist, productId];
  localStorage.setItem(STORE_KEYS.WISHLIST, JSON.stringify(next));
  return next.includes(productId);
}

function getRecentProductIds() {
  try { const saved = JSON.parse(localStorage.getItem(STORE_KEYS.RECENT)); return Array.isArray(saved) ? saved : []; } catch { return []; }
}

function recordRecentProduct(productId) {
  const recent = [productId, ...getRecentProductIds().filter((id) => id !== productId)].slice(0, 8);
  localStorage.setItem(STORE_KEYS.RECENT, JSON.stringify(recent));
}

function resolveProductImage(image) {
  if (!image) return "https://haneehah-enterprises.vercel.app/assets/brand-flyer.jpg";
  if (image.startsWith("data:") || image.startsWith("http") || image.startsWith("https://haneehah-enterprises.vercel.app/assets/")) return image;
  if (supabaseClient) return supabaseClient.storage.from(PRODUCT_IMAGE_BUCKET).getPublicUrl(image).data.publicUrl;
  return "https://haneehah-enterprises.vercel.app/assets/brand-flyer.jpg";
}

function resolveHomepageImage(image) {
  if (!image) return "https://haneehah-enterprises.vercel.app/assets/brand-flyer.jpg";
  if (image.startsWith("data:") || image.startsWith("http") || image.startsWith("https://haneehah-enterprises.vercel.app/assets/")) return image;
  if (supabaseClient) return supabaseClient.storage.from(HOMEPAGE_IMAGE_BUCKET).getPublicUrl(image).data.publicUrl;
  return "https://haneehah-enterprises.vercel.app/assets/brand-flyer.jpg";
}

function setOptimizedImage(imageElement, source, options = {}) {
  const fallback = options.fallback || "https://haneehah-enterprises.vercel.app/assets/brand-flyer.jpg";
  imageElement.loading = options.loading || "lazy";
  imageElement.decoding = "async";
  imageElement.src = resolveProductImage(source);
  imageElement.onerror = () => {
    imageElement.onerror = null;
    imageElement.src = resolveProductImage(fallback);
  };
}

function validateProductImage(file) {
  if (!file || !file.type.startsWith("image/")) throw new Error("Please choose a valid image file.");
  if (file.size > MAX_PRODUCT_IMAGE_BYTES) throw new Error("That image is too large. Please choose an image under 10 MB.");
}

async function optimizeProductImage(file) {
  validateProductImage(file);
  const sourceUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = sourceUrl;
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error("The selected image could not be read."));
    });

    const scale = Math.min(1, MAX_PRODUCT_IMAGE_WIDTH / image.naturalWidth);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);

    const webpBlob = await new Promise((resolve) => canvas.toBlob(resolve, "image/webp", 0.82));
    const supportsWebp = webpBlob && webpBlob.type === "image/webp";
    const blob = supportsWebp
      ? webpBlob
      : await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
    if (!blob) throw new Error("The selected image could not be processed.");
    return { blob, extension: supportsWebp ? "webp" : "jpg" };
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }
}

async function uploadProductImage(productId, file) {
  const paths = await uploadProductImages(productId, [file]);
  return paths[0];
}

async function uploadProductImages(productId, files) {
  if (!supabaseClient) throw new Error("Image uploads require the Supabase connection.");
  const paths = [];
  try {
    for (const file of files) {
      const optimized = await optimizeProductImage(file);
      const uniqueName = window.crypto && typeof window.crypto.randomUUID === "function"
        ? window.crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      const path = `products/${productId}/${uniqueName}.${optimized.extension}`;
      const { error } = await supabaseClient.storage.from(PRODUCT_IMAGE_BUCKET).upload(path, optimized.blob, {
        cacheControl: "31536000",
        contentType: optimized.blob.type,
        upsert: false
      });
      if (error) throw new Error("Could not upload image: " + error.message);
      paths.push(path);
    }
    return paths;
  } catch (error) {
    if (paths.length) await supabaseClient.storage.from(PRODUCT_IMAGE_BUCKET).remove(paths);
    throw error;
  }
}

async function uploadHomepageImage(imageKey, file) {
  if (!supabaseClient) throw new Error("Image uploads require the Supabase connection.");
  const optimized = await optimizeProductImage(file);
  const uniqueName = window.crypto && typeof window.crypto.randomUUID === "function"
    ? window.crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const path = `homepage/${imageKey}/${uniqueName}.${optimized.extension}`;
  const { error } = await supabaseClient.storage.from(HOMEPAGE_IMAGE_BUCKET).upload(path, optimized.blob, {
    cacheControl: "31536000",
    contentType: optimized.blob.type,
    upsert: false
  });
  if (error) throw new Error("Could not upload homepage image: " + error.message);
  return path;
}

async function deleteProductImageIfUnused(imagePath, productId) {
  if (!supabaseClient || !imagePath || imagePath.startsWith("data:") || imagePath.startsWith("http") || imagePath.startsWith("https://haneehah-enterprises.vercel.app/assets/")) return;
  if (!imagePath.startsWith(`products/${productId}/`)) return;
  const { data, error } = await supabaseClient.from("products").select("id, image, images").neq("id", productId);
  if (error || data.some((product) => product.image === imagePath || (Array.isArray(product.images) && product.images.includes(imagePath)))) return;
  await supabaseClient.storage.from(PRODUCT_IMAGE_BUCKET).remove([imagePath]);
}

function defaultSizesForCategory(category) {
  if (category === "Abayas" || category === "Jalabiyas") return ["S", "M", "L", "XL", "XXL"];
  if (category === "Hijabs") return ["One Size"];
  if (category === "Qurans") return ["Small", "Medium", "Large"];
  if (category === "Prayer Essentials") return ["Standard"];
  return [];
}

function getProducts() {
  const raw = localStorage.getItem(STORE_KEYS.PRODUCTS);
  if (!raw) {
    const products = normalizeProducts(DEFAULT_PRODUCTS);
    saveProducts(products);
    return products;
  }
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? normalizeProducts(parsed) : normalizeProducts(DEFAULT_PRODUCTS);
  } catch {
    return normalizeProducts(DEFAULT_PRODUCTS);
  }
}

async function loadProducts() {
  if (cachedProducts) return cachedProducts;
  if (!supabaseClient) {
    cachedProducts = getProducts();
    return cachedProducts;
  }
  if (!productsRequest) {
    const localProducts = getProducts();
    const remoteRequest = supabaseClient.from("products").select(PRODUCT_FIELDS).order("created_at", { ascending: true })
      .then(({ data, error }) => {
        if (error) throw error;
        cachedProducts = normalizeProducts(data);
        saveProducts(cachedProducts);
        return cachedProducts;
      }).catch(async (error) => {
        const legacy = await supabaseClient.from("products").select(LEGACY_PRODUCT_FIELDS).order("created_at", { ascending: true });
        if (legacy.error) throw new Error("Could not load shared products: " + error.message);
        cachedProducts = normalizeProducts(legacy.data);
        saveProducts(cachedProducts);
        return cachedProducts;
      });
    productsRequest = remoteRequest.catch((error) => {
      productsRequest = null;
      if (localProducts.length) return localProducts;
      throw error;
    });
  }
  return Promise.race([
    productsRequest,
    new Promise((resolve) => setTimeout(() => resolve(getProducts()), 1200))
  ]);
}

function saveProducts(products) {
  cachedProducts = normalizeProducts(products);
  localStorage.setItem(STORE_KEYS.PRODUCTS, JSON.stringify(products));
}

async function saveProductsRemote(products) {
  if (!supabaseClient) {
    saveProducts(products);
    return;
  }
  const { error } = await supabaseClient.from("products").upsert(products);
  if (error) throw error;
  saveProducts(products);
}

async function deleteProductRemote(productId, imagePath = "") {
  removeFromCart(productId);
  if (!supabaseClient) return;
  const { error } = await supabaseClient.from("products").delete().eq("id", productId);
  if (error) throw error;
  await deleteProductImageIfUnused(imagePath, productId);
}

function getHomeImages() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEYS.HOME_IMAGES)) || {};
    Object.keys(DEFAULT_HOME_IMAGES).forEach((key) => {
      if (!saved[key] || saved[key].includes("unsplash")) saved[key] = DEFAULT_HOME_IMAGES[key];
    });
    return { ...DEFAULT_HOME_IMAGES, ...saved };
  } catch {
    return { ...DEFAULT_HOME_IMAGES };
  }
}

async function loadHomeImages() {
  if (cachedHomeImages) return cachedHomeImages;
  if (!supabaseClient) {
    cachedHomeImages = getHomeImages();
    return cachedHomeImages;
  }
  if (!homeImagesRequest) {
    const remoteRequest = supabaseClient.from("homepage_images").select("image_key, image_url")
      .then(({ data, error }) => {
        if (error) throw new Error("Could not load shared homepage images: " + error.message);
        const images = { ...DEFAULT_HOME_IMAGES };
        data.forEach((row) => {
          if (row.image_url && !row.image_url.includes("unsplash")) images[row.image_key] = resolveHomepageImage(row.image_url);
        });
        cachedHomeImages = images;
        saveHomeImages(images);
        return images;
      });
    homeImagesRequest = remoteRequest.catch((error) => {
      homeImagesRequest = null;
      throw error;
    });
  }
  return Promise.race([
    homeImagesRequest,
    new Promise((resolve) => setTimeout(() => resolve(getHomeImages()), 2500))
  ]);
}

function saveHomeImages(images) {
  cachedHomeImages = { ...DEFAULT_HOME_IMAGES, ...images };
  localStorage.setItem(STORE_KEYS.HOME_IMAGES, JSON.stringify(cachedHomeImages));
}

async function saveHomeImageRemote(imageKey, imageUrl) {
  const images = getHomeImages();
  images[imageKey] = imageUrl;
  saveHomeImages(images);
  if (!supabaseClient) return;
  const { error } = await supabaseClient.from("homepage_images").upsert({ image_key: imageKey, image_url: imageUrl, updated_at: new Date().toISOString() });
  if (error) throw error;
}

async function loadCommercePages() {
  if (!supabaseClient) throw new Error("Store configuration is unavailable.");
  const { data, error } = await supabaseClient
    .from("commerce_pages")
    .select("slug, title, content, updated_at")
    .order("slug", { ascending: true });
  if (error) throw error;
  return data || [];
}

async function saveCommercePage(page) {
  if (!supabaseClient) throw new Error("Store configuration is unavailable.");
  const { error } = await supabaseClient
    .from("commerce_pages")
    .upsert({ ...page, updated_at: new Date().toISOString() }, { onConflict: "slug" });
  if (error) throw error;
}

async function resetHomeImagesRemote() {
  localStorage.removeItem(STORE_KEYS.HOME_IMAGES);
  cachedHomeImages = null;
  homeImagesRequest = null;
  if (!supabaseClient) return;
  const { error } = await supabaseClient.from("homepage_images").delete().neq("image_key", "__none__");
  if (error) throw error;
}

function getCart() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORE_KEYS.CART));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCart(cart) {
  localStorage.setItem(STORE_KEYS.CART, JSON.stringify(cart));
  updateCartBadge();
}

function addToCart(productId, qty = 1, size = "", variant = "") {
  const cart = getCart();
  const existing = cart.find((i) => i.id === productId && (i.size || "") === size && (i.variant || "") === variant);
  if (existing) existing.qty += qty;
  else cart.push({ id: productId, qty, ...(size ? { size } : {}), ...(variant ? { variant } : {}) });
  saveCart(cart);
}

function removeFromCart(productId, size = null, variant = null) {
  saveCart(getCart().filter((i) => i.id !== productId || (size !== null && (i.size || "") !== size) || (variant !== null && (i.variant || "") !== variant)));
}

function updateCartQty(productId, qty, size = "", variant = "") {
  const cart = getCart();
  const item = cart.find((i) => i.id === productId && (i.size || "") === size && (i.variant || "") === variant);
  if (!item) return;
  if (qty <= 0) {
    removeFromCart(productId, size, variant);
    return;
  }
  item.qty = qty;
  saveCart(cart);
}

function clearCart() {
  saveCart([]);
}

function cartCount() {
  return getCart().reduce((sum, i) => sum + i.qty, 0);
}

function updateCartBadge() {
  document.querySelectorAll("[data-cart-count]").forEach((el) => {
    el.textContent = cartCount();
  });
}

function formatPrice(amount) {
  return "₦" + Number(amount || 0).toLocaleString("en-NG");
}

function genId() {
  return "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

document.addEventListener("DOMContentLoaded", updateCartBadge);
