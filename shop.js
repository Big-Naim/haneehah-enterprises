function showToast(message) {
  const toast = document.getElementById("toast");
  if (!toast) return;
  toast.textContent = message;
  toast.hidden = false;
  toast.classList.add("show");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => {
    toast.classList.remove("show");
    toast.hidden = true;
  }, 2200);
}

let allProducts = [];
let activeCategory = "All";
let controlsInitialized = false;

function getCatalogueState() {
  const params = new URLSearchParams(window.location.search);
  const searchInput = document.getElementById("product-search");
  if (searchInput && !searchInput.value && params.get("search")) searchInput.value = params.get("search");
  return {
    search: document.getElementById("product-search").value.trim().toLowerCase(),
    availability: document.getElementById("availability-filter").value,
    minPrice: Number(document.getElementById("min-price").value) || 0,
    maxPrice: Number(document.getElementById("max-price").value) || 0,
    sort: document.getElementById("sort-products").value
  };
}

function initCatalogueControls() {
  if (controlsInitialized) return;
  controlsInitialized = true;
  ["product-search", "availability-filter", "min-price", "max-price", "sort-products"].forEach((id) => {
    const control = document.getElementById(id);
    control.addEventListener("input", renderCatalogue);
    control.addEventListener("change", renderCatalogue);
  });
  document.getElementById("clear-filters").addEventListener("click", () => {
    document.getElementById("product-search").value = "";
    document.getElementById("availability-filter").value = "all";
    document.getElementById("min-price").value = "";
    document.getElementById("max-price").value = "";
    document.getElementById("sort-products").value = "newest";
    activeCategory = "All";
    updateCategoryUrl();
    renderFilterTabs(allProducts, activeCategory);
    renderCatalogue();
  });
}

function updateCategoryUrl() {
  const url = new URL(window.location.href);
  if (activeCategory === "All") url.searchParams.delete("category");
  else url.searchParams.set("category", activeCategory);
  window.history.replaceState({}, "", url);
}

function renderFilterTabs(products, selectedCategory) {
  const tabsEl = document.getElementById("filter-tabs");
  const categories = ["All", ...new Set(products.map((p) => p.category.trim()))];

  tabsEl.innerHTML = "";
  categories.forEach((cat) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "filter-tab" + (cat === selectedCategory ? " active" : "");
    btn.textContent = cat;
    btn.addEventListener("click", () => {
      activeCategory = cat;
      updateCategoryUrl();
      renderFilterTabs(allProducts, activeCategory);
      renderCatalogue();
    });
    tabsEl.appendChild(btn);
  });
}

function renderProductCard(product) {
  const card = document.createElement("article");
  card.className = "product-card";

  const imgWrap = document.createElement("div");
  imgWrap.className = "product-image";
  const img = document.createElement("img");
  setOptimizedImage(img, product.image);
  img.alt = product.name;
  img.loading = "lazy";
  img.decoding = "async";
  img.sizes = "(max-width: 800px) 50vw, (max-width: 1200px) 33vw, 240px";
  imgWrap.appendChild(img);
  imgWrap.addEventListener("click", () => { window.location.href = `product.html?id=${encodeURIComponent(product.id)}`; });

  const badge = document.createElement("span");
  const inStock = hasProductStock(product);
  badge.className = "badge " + (inStock ? "badge-available" : "badge-soldout");
  badge.textContent = inStock ? "Available" : "Unavailable";
  imgWrap.appendChild(badge);

  const wishlistButton = document.createElement("button");
  wishlistButton.type = "button";
  wishlistButton.className = "wishlist-button";
  wishlistButton.setAttribute("aria-label", `${isWishlisted(product.id) ? "Remove" : "Save"} ${product.name} ${isWishlisted(product.id) ? "from" : "to"} favourites`);
  wishlistButton.textContent = isWishlisted(product.id) ? "♥" : "♡";
  wishlistButton.addEventListener("click", (event) => {
    event.stopPropagation();
    const saved = toggleWishlist(product.id);
    wishlistButton.textContent = saved ? "♥" : "♡";
    wishlistButton.setAttribute("aria-label", `${saved ? "Remove" : "Save"} ${product.name} ${saved ? "from" : "to"} favourites`);
    wishlistButton.classList.toggle("saved", saved);
    showToast(saved ? "Added to favourites ✓" : "Removed from favourites");
  });
  wishlistButton.classList.toggle("saved", isWishlisted(product.id));
  imgWrap.appendChild(wishlistButton);

  const body = document.createElement("div");
  body.className = "product-body";

  const name = document.createElement("h3");
  name.textContent = product.name;

  const category = document.createElement("p");
  category.className = "product-category";
  category.textContent = product.category;

  const price = document.createElement("p");
  price.className = "product-price";
  price.textContent = product.price ? formatPrice(product.price) : "Price on enquiry";
  let sizeSummary;

  const variants = document.createElement("p");
  variants.className = "product-variants-summary";
  if (Array.isArray(product.variants) && product.variants.length) {
    const label = document.createElement("strong");
    label.textContent = "Colours";
    variants.appendChild(label);
    product.variants.forEach((variant) => {
      const chip = document.createElement("span");
      chip.className = "colour-chip-mini";
      chip.textContent = variant;
      chip.title = variant;
      variants.appendChild(chip);
    });
  }

  const detailLink = document.createElement("a");
  detailLink.className = "product-card-link";
  detailLink.href = `product.html?id=${encodeURIComponent(product.id)}`;
  detailLink.textContent = "View details";

  const availability = document.createElement("p");
  availability.textContent = Number.isInteger(product.stock)
    ? (product.stock > 0 ? `${product.stock} available` : "Unavailable")
    : (inStock ? "Ready to order" : "Unavailable");
  if (Array.isArray(product.sizes) && product.sizes.length > 0) {
    const sizes = document.createElement("p");
    sizes.className = "product-sizes";
    const sizesLabel = document.createElement("strong");
    sizesLabel.textContent = "Sizes:";
    sizes.appendChild(sizesLabel);
    product.sizes.forEach((size) => {
      const sizeBadge = document.createElement("span");
      sizeBadge.textContent = size;
      sizes.appendChild(sizeBadge);
    });
    sizeSummary = sizes;
  }

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "btn btn-primary btn-block";
  const needsOptions = (Array.isArray(product.sizes) && product.sizes.length > 0) || (Array.isArray(product.variants) && product.variants.length > 0);
  if (inStock) {
    btn.textContent = needsOptions ? "Choose options" : "Add to Cart";
    btn.addEventListener("click", () => {
      if (needsOptions) { window.location.href = `product.html?id=${encodeURIComponent(product.id)}`; return; }
      addToCart(product.id, 1, "", "");
      showToast(product.name + " added to cart ✓");
    });
  } else {
    btn.textContent = "Unavailable";
    btn.disabled = true;
  }

  body.append(name, category, price, availability);
  if (variants.childElementCount) body.appendChild(variants);
  body.append(detailLink);
  if (sizeSummary) body.appendChild(sizeSummary);
  body.appendChild(btn);
  card.append(imgWrap, body);
  return card;
}

function getFilteredProducts() {
  const state = getCatalogueState();
  const filtered = allProducts.filter((product) => {
    const searchable = [product.name, product.category, product.description, ...(Array.isArray(product.sizes) ? product.sizes : [])]
      .filter(Boolean).join(" ").toLowerCase();
    const price = Number(product.price) || 0;
    const matchesSearch = !state.search || searchable.includes(state.search);
    const matchesCategory = activeCategory === "All" || product.category.trim().toLowerCase() === activeCategory.trim().toLowerCase();
    const inStock = hasProductStock(product);
    const matchesAvailability = state.availability === "all"
      || (state.availability === "available" && inStock)
      || (state.availability === "sold-out" && !inStock);
    const matchesMin = !state.minPrice || price >= state.minPrice;
    const matchesMax = !state.maxPrice || price <= state.maxPrice;
    return matchesSearch && matchesCategory && matchesAvailability && matchesMin && matchesMax;
  });

  return filtered.sort((first, second) => {
    if (state.sort === "price-low") return (Number(first.price) || 0) - (Number(second.price) || 0);
    if (state.sort === "price-high") return (Number(second.price) || 0) - (Number(first.price) || 0);
    if (state.sort === "name") return String(first.name).localeCompare(String(second.name));
    return new Date(second.created_at || 0) - new Date(first.created_at || 0);
  });
}

function renderCatalogue() {
  const grid = document.getElementById("product-grid");
  const emptyState = document.getElementById("empty-state");
  const count = document.getElementById("catalogue-count");
  const filtered = getFilteredProducts();
  grid.innerHTML = "";
  count.textContent = `Showing ${filtered.length} of ${allProducts.length} product${allProducts.length === 1 ? "" : "s"}`;

  if (filtered.length === 0) {
    const state = getCatalogueState();
    const hasOtherFilters = state.search || state.availability !== "all" || state.minPrice || state.maxPrice;
    emptyState.textContent = allProducts.length === 0
      ? "There are no products available yet. Please check back soon."
      : activeCategory !== "All" && !hasOtherFilters
        ? `There are no products in ${activeCategory} yet.`
        : "No products match your current search and filters.";
    emptyState.hidden = false;
    return;
  }
  emptyState.hidden = true;
  filtered.forEach((product) => grid.appendChild(renderProductCard(product)));
}

async function renderShop() {
  if (!document.getElementById("product-grid") || !document.getElementById("filter-tabs")) return;
  const emptyState = document.getElementById("empty-state");
  const loadingState = document.getElementById("loading-state");
  const retryButton = document.getElementById("retry-products");
  const retryState = document.getElementById("retry-state");
  loadingState.hidden = false;
  retryButton.hidden = true;
  retryState.hidden = true;
  emptyState.hidden = true;
  retryButton.hidden = true;
  let products;
  try {
    products = await loadProducts();
  } catch (error) {
    loadingState.hidden = true;
    retryState.hidden = false;
    console.error(error);
    return;
  }
  loadingState.hidden = true;
  const params = new URLSearchParams(window.location.search);
  const requestedCategory = params.get("category") || "All";
  activeCategory = products.find((product) => product.category.toLowerCase() === requestedCategory.toLowerCase())?.category || requestedCategory;
  allProducts = products;
  initCatalogueControls();

  renderFilterTabs(products, activeCategory);
  renderCatalogue();
}

document.addEventListener("DOMContentLoaded", renderShop);

document.getElementById("retry-products")?.addEventListener("click", () => {
  const retryButton = document.getElementById("retry-products");
  retryButton.hidden = true;
  renderShop();
});
