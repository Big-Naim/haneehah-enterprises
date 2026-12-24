document.addEventListener("DOMContentLoaded", async () => {
  const grid = document.getElementById("wishlist-grid");
  const empty = document.getElementById("wishlist-empty");
  try {
    const products = await loadProducts();
    const saved = new Set(getWishlist());
    const items = products.filter((product) => saved.has(product.id));
    empty.hidden = items.length > 0;
    items.forEach((product) => grid.appendChild(renderProductCard(product)));
  } catch {
    empty.hidden = false;
    empty.textContent = "Saved products are temporarily unavailable. Please try again shortly.";
  }
});
