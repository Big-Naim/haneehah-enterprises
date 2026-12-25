let detailProduct = null;
let detailQuantity = 1;
let detailSize = "";
let detailVariant = "";
let gallerySources = [];
let galleryIndex = 0;

function productImageSources(product) {
  const images = Array.isArray(product.images) ? product.images : [];
  return [...new Set([product.image, ...images].filter(Boolean))];
}

function productStockLabel(product) {
  if (Number.isInteger(product.stock)) return product.stock > 0 ? `${product.stock} available` : "Unavailable";
  return hasProductStock(product) ? "Available to order" : "Unavailable";
}

function selectedVariantInventory() {
  if (!detailProduct || !Array.isArray(detailProduct.variant_inventory) || !detailProduct.variant_inventory.length) return null;
  return detailProduct.variant_inventory.find((item) => {
    const attributes = item.attributes || {};
    return (!attributes.size || attributes.size === detailSize) && (!attributes.variant || attributes.variant === detailVariant);
  }) || null;
}

function selectedStock() {
  const combination = selectedVariantInventory();
  return combination ? Number(combination.stock) || 0 : detailProduct?.stock;
}

function refreshProductAvailability() {
  if (!detailProduct) return;
  const stock = selectedStock();
  const available = detailProduct.available && stock !== 0 && (!selectedVariantInventory() || selectedVariantInventory().available !== false);
  const availability = document.getElementById("product-availability");
  availability.textContent = available ? "Available to order" : "Unavailable";
  availability.className = `product-detail-availability ${available ? "is-available" : "is-sold-out"}`;
  const addButton = document.getElementById("add-product-to-cart");
  addButton.disabled = !available;
  addButton.textContent = available ? "Add to Cart" : "Unavailable";
  detailQuantity = Math.min(Number.isInteger(stock) && stock > 0 ? stock : Infinity, detailQuantity);
  document.getElementById("product-quantity").textContent = Math.max(1, detailQuantity);
}

function showProductError(message) {
  document.getElementById("product-loading").hidden = true;
  document.getElementById("product-detail").hidden = true;
  document.getElementById("related-section").hidden = true;
  document.getElementById("product-error-message").textContent = message;
  document.getElementById("product-error").hidden = false;
}

function selectProductImage(source, index) {
  galleryIndex = index;
  const mainImage = document.getElementById("product-main-image");
  setOptimizedImage(mainImage, source, { loading: index === 0 ? "eager" : "lazy" });
  mainImage.alt = detailProduct.name;
  document.querySelectorAll(".product-thumbnail").forEach((thumbnail, thumbnailIndex) => {
    thumbnail.classList.toggle("active", thumbnailIndex === index);
  });
  document.getElementById("gallery-counter").textContent = `${index + 1} / ${gallerySources.length}`;
}

function renderProductGallery(product) {
  const sources = productImageSources(product);
  gallerySources = sources.length ? sources : ["assets/brand-flyer.jpg"];
  document.querySelector(".gallery-controls").hidden = gallerySources.length < 2;
  document.getElementById("product-thumbnails").hidden = gallerySources.length < 2;
  const thumbnails = document.getElementById("product-thumbnails");
  thumbnails.innerHTML = "";
  gallerySources.forEach((source, index) => {
    const thumbnail = document.createElement("button");
    thumbnail.type = "button";
    thumbnail.className = "product-thumbnail";
    thumbnail.setAttribute("aria-label", `View product image ${index + 1}`);
    const image = document.createElement("img");
    setOptimizedImage(image, source, { loading: index === 0 ? "eager" : "lazy" });
    image.alt = `${product.name} image ${index + 1}`;
    thumbnail.appendChild(image);
    thumbnail.addEventListener("click", () => selectProductImage(source, index));
    thumbnails.appendChild(thumbnail);
  });
  selectProductImage(gallerySources[0], 0);
}

function renderProductOptions(product) {
  const options = document.getElementById("product-options");
  options.innerHTML = "";
  const inventory = Array.isArray(product.variant_inventory) ? product.variant_inventory : [];
  const combinationHasStock = (type, value) => {
    if (!inventory.length) return true;
    return inventory.some((item) => {
      const attributes = item.attributes || {};
      const matchesValue = type === "size" ? attributes.size === value : attributes.variant === value;
      const matchesOther = type === "size"
        ? (!detailVariant || attributes.variant === detailVariant)
        : (!detailSize || attributes.size === detailSize);
      return matchesValue && matchesOther && item.available !== false && Number(item.stock) > 0;
    });
  };
  const renderOptionGroup = (labelText, values, type) => {
    if (!Array.isArray(values) || !values.length) return;
    const group = document.createElement("fieldset");
    group.className = "product-option-group";
    const legend = document.createElement("legend");
    legend.textContent = labelText;
    group.appendChild(legend);
    const buttons = document.createElement("div");
    buttons.className = "option-buttons";
    values.forEach((value) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "option-button";
      button.textContent = value;
      button.setAttribute("aria-label", `Choose ${labelText.toLowerCase()} ${value}`);
      button.setAttribute("aria-pressed", "false");
      button.addEventListener("click", () => {
        if (!combinationHasStock(type, value)) return;
        if (type === "size") detailSize = value;
        else detailVariant = value;
        renderProductOptions(product);
        refreshProductAvailability();
      });
      if ((type === "size" ? detailSize : detailVariant) === value) {
        button.classList.add("selected");
        button.setAttribute("aria-pressed", "true");
      }
      if (!combinationHasStock(type, value)) {
        button.disabled = true;
        button.classList.add("unavailable");
      }
      buttons.appendChild(button);
    });
    group.appendChild(buttons);
    options.appendChild(group);
  };
  renderOptionGroup("Colour", product.variants, "variant");
  renderOptionGroup("Size", product.sizes, "size");
}

async function renderProductReviews() {
  const grid = document.getElementById("product-review-grid");
  const empty = document.getElementById("product-reviews-empty");
  if (!grid || typeof loadApprovedReviews !== "function" || !detailProduct) return;
  try {
    const reviews = await loadApprovedReviews(detailProduct.id);
    if (!reviews.length) return;
    empty.hidden = true;
    grid.innerHTML = "";
    reviews.forEach((review) => {
      const article = document.createElement("article");
      const stars = document.createElement("div");
      stars.className = "stars";
      stars.textContent = "★★★★★".slice(0, review.rating);
      const comment = document.createElement("p");
      comment.textContent = review.comment;
      const name = document.createElement("strong");
      name.textContent = review.customer_name;
      article.append(stars, comment, name);
      grid.appendChild(article);
    });
  } catch (error) {
    console.error(error);
  }
}

function renderRelatedProducts(products) {
  const related = products.filter((product) => product.id !== detailProduct.id && product.category === detailProduct.category).slice(0, 4);
  const section = document.getElementById("related-section");
  section.hidden = related.length === 0;
  const grid = document.getElementById("related-products");
  grid.innerHTML = "";
  related.forEach((product) => grid.appendChild(renderProductCard(product)));
}

function buildWhatsAppUrl(product) {
  const sizeText = detailSize ? `, Size: ${detailSize}` : "";
  const variantText = detailVariant ? `, Variant: ${detailVariant}` : "";
  const message = `Hello Haneehah Enterprises, I'd like to order ${product.name} x${detailQuantity}${sizeText}${variantText}. Estimated total: ${formatPrice((Number(product.price) || 0) * detailQuantity)}.`;
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

function renderProductDetail(products) {
  const params = new URLSearchParams(window.location.search);
  const productId = params.get("id");
  detailProduct = products.find((product) => product.id === productId);
  if (!detailProduct) {
    showProductError("We could not find that product. It may have been removed or is no longer available.");
    return;
  }
  recordRecentProduct(detailProduct.id);
  detailSize = "";
  detailVariant = "";

  document.title = `${detailProduct.name} | Haneehah Enterprises`;
  document.querySelector('meta[name="description"]').content = `${detailProduct.name} — ${detailProduct.description || "Shop from Haneehah Enterprises."}`;
  document.querySelector('meta[property="og:title"]').content = `${detailProduct.name} | Haneehah Enterprises`;
  document.querySelector('meta[property="og:description"]').content = detailProduct.description || "Shop from Haneehah Enterprises.";
  document.querySelector('meta[property="og:image"]')?.setAttribute("content", resolveProductImage(detailProduct.image));
  const canonicalUrl = `https://haneehah-enterprises.vercel.app/product.html?id=${encodeURIComponent(detailProduct.id)}`;
  let canonical = document.querySelector('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement("link");
    canonical.rel = "canonical";
    document.head.appendChild(canonical);
  }
  canonical.href = canonicalUrl;
  document.querySelector('script[data-product-schema]')?.remove();
  const schema = document.createElement("script");
  schema.type = "application/ld+json";
  schema.dataset.productSchema = "true";
  schema.textContent = JSON.stringify({ "@context": "https://schema.org", "@type": "Product", name: detailProduct.name, description: detailProduct.description || "Shop from Haneehah Enterprises.", image: resolveProductImage(detailProduct.image), sku: detailProduct.id, brand: { "@type": "Brand", name: "Haneehah Enterprises" }, offers: { "@type": "Offer", priceCurrency: "NGN", price: Number(detailProduct.price) || 0, availability: hasProductStock(detailProduct) ? "https://schema.org/InStock" : "https://schema.org/OutOfStock", url: canonicalUrl } });
  document.head.appendChild(schema);
  document.getElementById("breadcrumb-name").textContent = detailProduct.name;
  document.getElementById("product-category").textContent = detailProduct.category;
  document.getElementById("product-name").textContent = detailProduct.name;
  document.getElementById("product-price").textContent = detailProduct.price ? formatPrice(detailProduct.price) : "Price on enquiry";
  const stockEl = document.getElementById("product-stock");
  stockEl.textContent = productStockLabel(detailProduct);
  stockEl.hidden = !Number.isInteger(detailProduct.stock);
  document.getElementById("product-description").textContent = detailProduct.description || "A thoughtfully selected piece from Haneehah Enterprises.";
  renderProductGallery(detailProduct);
  renderProductOptions(detailProduct);
  refreshProductAvailability();
  document.getElementById("product-detail").hidden = false;
  document.getElementById("product-loading").hidden = true;

  const addButton = document.getElementById("add-product-to-cart");
  refreshProductAvailability();
  addButton.onclick = () => {
    if (!detailProduct.available || selectedStock() === 0) return;
    if (Array.isArray(detailProduct.sizes) && detailProduct.sizes.length > 0 && !detailSize) {
      showToast("Please choose a size first");
      document.getElementById("product-size").focus();
      return;
    }
    if (Array.isArray(detailProduct.variants) && detailProduct.variants.length > 0 && !detailVariant) {
      showToast("Please choose a colour first");
      document.querySelector(".product-option-group .option-button")?.focus();
      return;
    }
    addToCart(detailProduct.id, detailQuantity, detailSize, detailVariant);
    showToast(`${detailProduct.name} added to cart`);
  };
  document.getElementById("product-whatsapp").href = buildWhatsAppUrl(detailProduct);
  renderRelatedProducts(products);
  renderProductReviews();
}

function updateDetailQuantity(amount) {
  const stock = selectedStock();
  const maxStock = Number.isInteger(stock) && stock > 0 ? stock : Infinity;
  detailQuantity = Math.min(maxStock, Math.max(1, detailQuantity + amount));
  document.getElementById("product-quantity").value = detailQuantity;
  document.getElementById("product-quantity").textContent = detailQuantity;
  if (detailProduct) document.getElementById("product-whatsapp").href = buildWhatsAppUrl(detailProduct);
}

document.addEventListener("DOMContentLoaded", async () => {
  try {
    const products = await loadProducts();
    renderProductDetail(products);
  } catch (error) {
    showProductError("The product is temporarily unavailable. Please return to the shop and try again.");
    console.error(error);
  }
  document.getElementById("quantity-minus").addEventListener("click", () => updateDetailQuantity(-1));
  document.getElementById("quantity-plus").addEventListener("click", () => updateDetailQuantity(1));
  document.getElementById("gallery-prev").addEventListener("click", () => selectProductImage(gallerySources[(galleryIndex - 1 + gallerySources.length) % gallerySources.length], (galleryIndex - 1 + gallerySources.length) % gallerySources.length));
  document.getElementById("gallery-next").addEventListener("click", () => selectProductImage(gallerySources[(galleryIndex + 1) % gallerySources.length], (galleryIndex + 1) % gallerySources.length));
  document.getElementById("product-review-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const name = document.getElementById("review-name").value.trim();
    const rating = Number(document.getElementById("review-rating").value);
    const comment = document.getElementById("review-comment").value.trim();
    const status = document.getElementById("review-status");
    const submit = document.getElementById("review-submit");
    status.hidden = false;
    if (name.length < 2 || !rating || comment.length < 10) {
      status.textContent = "Add your name, a rating, and a review of at least 10 characters.";
      return;
    }
    if (!detailProduct) {
      status.textContent = "Load a product before submitting a review.";
      return;
    }
    submit.disabled = true;
    submit.textContent = "Submitting...";
    try {
      await submitReview({ product_id: detailProduct.id, customer_name: name, rating, comment });
      status.textContent = "Thank you. Your review has been submitted for approval.";
      event.target.reset();
    } catch (error) {
      status.textContent = error.message;
    } finally {
      submit.disabled = false;
      submit.textContent = "Submit Review";
    }
  });
  let touchStartX = 0;
  const gallery = document.querySelector(".product-main-image");
  gallery.addEventListener("touchstart", (event) => { touchStartX = event.changedTouches[0].clientX; }, { passive: true });
  gallery.addEventListener("touchend", (event) => {
    const distance = event.changedTouches[0].clientX - touchStartX;
    if (Math.abs(distance) < 40 || gallerySources.length < 2) return;
    document.getElementById(distance < 0 ? "gallery-next" : "gallery-prev").click();
  }, { passive: true });
  document.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft") document.getElementById("gallery-prev").click();
    if (event.key === "ArrowRight") document.getElementById("gallery-next").click();
  });
});
