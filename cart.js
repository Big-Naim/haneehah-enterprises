function renderCartRow(product, qty, size = "", variant = "") {
  const row = document.createElement("div");
  row.className = "cart-item";

  const img = document.createElement("img");
  setOptimizedImage(img, product.image);
  img.alt = product.name;

  const info = document.createElement("div");
  info.className = "cart-item-info";
  const name = document.createElement("h4");
  name.textContent = product.name;
  const price = document.createElement("p");
  price.textContent = product.price ? formatPrice(product.price) : "Price on enquiry";
  const selectedSize = document.createElement("p");
  selectedSize.textContent = size ? "Size: " + size : "Size: Not selected";
  if (variant) selectedSize.textContent += " · Variant: " + variant;
  const subtotal = document.createElement("p");
  subtotal.className = "cart-item-subtotal";
  subtotal.textContent = `Subtotal: ${product.price ? formatPrice(product.price * qty) : "Price on enquiry"}`;
  info.append(name, price, selectedSize, subtotal);

  const qtyControl = document.createElement("div");
  qtyControl.className = "qty-control";
  const minus = document.createElement("button");
  minus.type = "button";
  minus.textContent = "−";
  minus.addEventListener("click", () => {
    updateCartQty(product.id, qty - 1, size, variant);
    renderCart();
  });
  const qtyLabel = document.createElement("span");
  qtyLabel.textContent = qty;
  const plus = document.createElement("button");
  plus.type = "button";
  plus.textContent = "+";
  const itemStock = getCartItemStock({ id: product.id, qty, size, variant }, product);
  plus.disabled = Number.isFinite(itemStock) && qty >= itemStock;
  plus.addEventListener("click", () => {
    updateCartQty(product.id, qty + 1, size, variant);
    renderCart();
  });
  qtyControl.append(minus, qtyLabel, plus);

  const removeBtn = document.createElement("button");
  removeBtn.type = "button";
  removeBtn.className = "remove-btn";
  removeBtn.textContent = "Remove";
  removeBtn.addEventListener("click", () => {
    removeFromCart(product.id, size, variant);
    renderCart();
  });

  row.append(img, info, qtyControl, removeBtn);
  return row;
}

function getCartItemStock(item, product) {
  if (Array.isArray(product.variant_inventory) && product.variant_inventory.length) {
    const combination = product.variant_inventory.find((entry) => {
      const attributes = entry.attributes || {};
      return (!attributes.size || attributes.size === (item.size || ""))
        && (!attributes.variant || attributes.variant === (item.variant || ""));
    });
    if (combination) return Number(combination.stock) || 0;
  }
  return Number.isInteger(product.stock) ? product.stock : Infinity;
}

function getCartIssues(cart, products) {
  const issues = [];
  cart.forEach((item) => {
    const product = products.find((candidate) => candidate.id === item.id);
    if (!product) {
      issues.push("One item is no longer available in the catalogue.");
      return;
    }
    if (!product.available || product.stock === 0) issues.push(`${product.name} is unavailable.`);
    if (Number.isInteger(product.stock) && item.qty > product.stock) issues.push(`${product.name} has only ${product.stock} available.`);
    if (Array.isArray(product.variant_inventory) && product.variant_inventory.length) {
      const combination = product.variant_inventory.find((entry) => {
        const attributes = entry.attributes || {};
        return (!attributes.size || attributes.size === (item.size || "")) && (!attributes.variant || attributes.variant === (item.variant || ""));
      });
      if (!combination) issues.push(`Please select a valid size or variant for ${product.name}.`);
      else if (combination.available === false || Number(combination.stock) <= 0) issues.push(`${product.name} (${combination.label}) is unavailable.`);
      else if (item.qty > Number(combination.stock)) issues.push(`${product.name} (${combination.label}) has only ${combination.stock} available.`);
    }
  });
  return [...new Set(issues)];
}

async function renderCart() {
  const products = await loadProducts();
  const cart = getCart();
  const container = document.getElementById("cart-items");
  const emptyEl = document.getElementById("cart-empty");
  const summaryEl = document.getElementById("cart-summary");
  const totalEl = document.getElementById("cart-total");
  const clearButton = document.getElementById("clear-cart");
  const validationEl = document.getElementById("cart-validation");

  container.innerHTML = "";

  const rows = cart
    .map((item) => ({ item, product: products.find((p) => p.id === item.id) }))
    .filter((r) => r.product);

  if (rows.length === 0) {
    emptyEl.hidden = false;
    summaryEl.hidden = true;
    clearButton.hidden = true;
    return;
  }

  emptyEl.hidden = true;
  summaryEl.hidden = false;
  clearButton.hidden = false;
  const issues = getCartIssues(cart, products);
  validationEl.textContent = issues.join(" ");
  validationEl.hidden = issues.length === 0;

  let total = 0;
  rows.forEach(({ item, product }) => {
    if (product.price) total += product.price * item.qty;
    container.appendChild(renderCartRow(product, item.qty, item.size || "", item.variant || ""));
  });

  totalEl.textContent = formatPrice(total);
}

function normalizeNigeriaPhone(value) {
  const digits = value.replace(/[^0-9+]/g, "");
  if (/^0[789][01]\d{8}$/.test(digits)) return "234" + digits.slice(1);
  if (/^234[789][01]\d{8}$/.test(digits)) return digits;
  if (/^\+234[789][01]\d{8}$/.test(digits)) return digits.slice(1);
  return "";
}

function validateCheckoutName(name) {
  return name.length >= 2 && /^[\p{L}][\p{L} .'-]*$/u.test(name);
}

async function buildOrderMessage(name, phone, address, orderNumber) {
  const products = await loadProducts();
  const cart = getCart();
  let total = 0;

  const lines = cart
    .map((item) => {
      const product = products.find((p) => p.id === item.id);
      if (!product) return null;
      const lineTotal = product.price ? product.price * item.qty : 0;
      total += lineTotal;
      const priceText = product.price ? formatPrice(product.price) : "price on enquiry";
      const sizeText = item.size ? `, Size: ${item.size}` : "";
      const variantText = item.variant ? `, Variant: ${item.variant}` : "";
      return `Product: ${product.name}\nQuantity: ${item.qty}\n${sizeText ? sizeText.slice(2) + "\n" : ""}${variantText ? variantText.slice(2) + "\n" : ""}Unit price: ${priceText}\nSubtotal: ${product.price ? formatPrice(lineTotal) : "Price on enquiry"}`;
    })
    .filter(Boolean);

  let message = "HANEEHAH ENTERPRISES ORDER\n\n";
  message += `Order number: ${orderNumber}\nCustomer name: ${name}\nPhone: ${phone}\nDelivery address: ${address}\n\n`;
  message += "ORDER ITEMS:\n\n";
  message += lines.join("\n\n");
  message += `\n\nTOTAL: ${formatPrice(total)}`;

  return message;
}

document.addEventListener("DOMContentLoaded", async () => {
  await renderCart();

  document.getElementById("clear-cart")?.addEventListener("click", () => {
    clearCart();
    renderCart();
  });

  const form = document.getElementById("checkout-form");
  if (form) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const submitButton = document.getElementById("checkout-submit");
      const name = document.getElementById("customer-name").value.trim();
      const phoneInput = document.getElementById("customer-phone").value.trim();
      const phone = normalizeNigeriaPhone(phoneInput);
      const address = document.getElementById("customer-address").value.trim();
      const consent = document.getElementById("checkout-consent").checked;
      const validationEl = document.getElementById("cart-validation");
      const products = await loadProducts();
      const cart = getCart();
      const issues = getCartIssues(cart, products);

      if (!cart.length) issues.unshift("Your cart is empty.");
      if (!validateCheckoutName(name)) issues.unshift("Enter a valid name.");
      if (!phone) issues.unshift("Enter a valid Nigerian phone number, such as 08012345678.");
      if (address.length < 10) issues.unshift("Enter a complete delivery address, including area and state.");
      if (!consent) issues.unshift("Confirm that the delivery details are correct.");

      if (issues.length) {
        validationEl.textContent = [...new Set(issues)].join(" ");
        validationEl.hidden = false;
        return;
      }

      submitButton.disabled = true;
      submitButton.textContent = "Recording order...";
      try {
        const total = cart.reduce((sum, item) => {
          const product = products.find((candidate) => candidate.id === item.id);
          return sum + (product?.price ? product.price * item.qty : 0);
        }, 0);
        const orderNumber = `HH-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
        await submitOrder({
          order_number: orderNumber,
          customer_name: name,
          customer_phone: phone,
          delivery_address: address,
          items: cart,
          total,
          status: "pending_whatsapp"
        });
        const message = await buildOrderMessage(name, phoneInput, address, orderNumber);
        const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
        window.open(url, "_blank", "noopener");
        validationEl.textContent = `Order ${orderNumber} recorded. Continue in WhatsApp to confirm availability and delivery.`;
        validationEl.hidden = false;
        clearCart();
        await renderCart();
      } catch (error) {
        validationEl.textContent = error.message;
        validationEl.hidden = false;
      } finally {
        submitButton.disabled = false;
        submitButton.textContent = "Confirm Order via WhatsApp";
      }
    });
  }
});
