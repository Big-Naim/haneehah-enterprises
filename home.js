async function renderPopularPicks() {
  const grid = document.getElementById("popular-grid");
  const loading = document.getElementById("popular-loading");
  if (!grid || typeof getProducts !== "function") return;

  try {
    const products = (typeof loadProducts === "function" ? await loadProducts() : getProducts()).filter((product) => product.available).slice(0, 4);
    renderPopularProducts(grid, products);
  } catch (error) {
    if (loading) loading.textContent = "Popular picks are temporarily unavailable. Visit the shop to browse all products.";
    console.error(error);
  } finally {
    if (loading) loading.hidden = true;
  }
}

async function renderRecentlyViewed() {
  const section = document.getElementById("recent-section");
  const grid = document.getElementById("recent-grid");
  if (!section || !grid || typeof loadProducts !== "function") return;
  const products = await loadProducts();
  const recent = getRecentProductIds().map((id) => products.find((product) => product.id === id)).filter(Boolean).slice(0, 4);
  section.hidden = recent.length === 0;
  renderPopularProducts(grid, recent);
}

function applyAvailableHomepageCategories(products) {
  const categoryKey = (value) => {
    const key = value.trim().toLowerCase().replace(/[^a-z0-9]/g, "").replace(/s$/, "");
    return { jalabiyas: "jalabia", jalabiya: "jalabia", prayeressential: "prayingessentials", prayeressentials: "prayingessentials" }[key] || key;
  };
  const categoryMap = new Map(products.map((product) => [categoryKey(product.category), product.category]));
  document.querySelectorAll("a[href^=\"shop.html?category=\"]").forEach((link) => {
    const category = decodeURIComponent(link.search.slice(10)).replace(/\+/g, " ").trim().toLowerCase();
    const actualCategory = categoryMap.get(categoryKey(category));
    link.hidden = !actualCategory;
    if (actualCategory) link.href = `shop.html?category=${encodeURIComponent(actualCategory)}`;
  });
}

function renderPopularProducts(grid, products) {
  const editorialImages = LOCAL_PRODUCT_IMAGES;
  grid.innerHTML = "";

  products.forEach((product, index) => {
    const card = document.createElement("article");
    card.className = "popular-card";

    const image = document.createElement("img");
    setOptimizedImage(image, product.image && !product.image.includes("brand-flyer") ? product.image : editorialImages[index % editorialImages.length], { fallback: editorialImages[index % editorialImages.length] });
    image.alt = product.name;
    image.sizes = "(max-width: 800px) 50vw, 25vw";

    const details = document.createElement("div");
    details.className = "popular-details";

    const category = document.createElement("span");
    category.textContent = product.category;

    const name = document.createElement("h3");
    name.textContent = product.name;

    const price = document.createElement("strong");
    price.textContent = product.price ? formatPrice(product.price) : "Price on enquiry";

    const actions = document.createElement("div");
    actions.className = "popular-actions";

    const view = document.createElement("a");
    view.className = "text-link";
    view.href = "product.html?id=" + encodeURIComponent(product.id);
    view.textContent = "View Product";

    const order = document.createElement("a");
    order.className = "whatsapp-link";
    order.target = "_blank";
    order.rel = "noopener";
    order.href = "https://wa.me/" + WHATSAPP_NUMBER + "?text=" + encodeURIComponent("Hello Haneehah Enterprises, I am interested in " + product.name + ".");
    order.textContent = "Order on WhatsApp";

    actions.append(view, order);
    details.append(category, name, price, actions);
    card.append(image, details);
    grid.appendChild(card);
  });
}

async function applyHomeImages() {
  if (typeof loadHomeImages !== "function") return;
  let images;
  try { images = await loadHomeImages(); } catch (error) { console.error(error); return; }
  document.querySelectorAll("[data-home-image]").forEach((image) => {
    const source = images[image.dataset.homeImage];
    const isHero = image.dataset.homeImage === "hero";
    image.loading = isHero ? "eager" : "lazy";
    image.decoding = "async";
    image.sizes = isHero ? "(max-width: 800px) 100vw, 55vw" : "(max-width: 800px) 50vw, 33vw";
    if (source) image.src = resolveHomepageImage(source);
    image.addEventListener("error", () => {
      image.src = DEFAULT_HOME_IMAGES[image.dataset.homeImage] || "assets/brand-flyer.jpg";
      image.classList.add("image-failed");
    }, { once: true });
  });
}

async function renderHomepageReviews() {
  const grid = document.getElementById("homepage-review-grid");
  const empty = document.getElementById("homepage-reviews-empty");
  if (!grid || typeof loadApprovedReviews !== "function") return;
  try {
    const reviews = await loadApprovedReviews();
    if (!reviews.length) return;
    if (empty) empty.hidden = true;
    grid.innerHTML = "";
    reviews.slice(0, 6).forEach((review) => {
      const article = document.createElement("article");
      const stars = document.createElement("div");
      stars.className = "stars";
      stars.textContent = "★★★★★".slice(0, review.rating);
      const comment = document.createElement("p");
      comment.textContent = review.comment;
      const name = document.createElement("strong");
      name.textContent = review.customer_name;
      const verified = document.createElement("span");
      verified.textContent = "Customer review";
      article.append(stars, comment, name, verified);
      grid.appendChild(article);
    });
  } catch (error) {
    console.error(error);
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  await applyHomeImages();
  await renderPopularPicks();
  await renderHomepageReviews();
  await renderRecentlyViewed();
  try { applyAvailableHomepageCategories(await loadProducts()); } catch {}
  document.getElementById("home-search-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const query = document.getElementById("home-search-input").value.trim();
    window.location.href = `shop.html${query ? `?search=${encodeURIComponent(query)}` : ""}`;
  });
});
