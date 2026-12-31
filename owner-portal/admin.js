/* Owner dashboard. Supabase Auth verifies the owner account; Supabase RLS is the
   authority for catalogue and storage mutations. Products and homepage images are
   shared through the existing Supabase project. */
let legacyLocalProducts = [];
let pendingProductImage = null;

// The signed-in profile is a convenience for rendering. Supabase RLS is the authority.
let CURRENT_STAFF_PROFILE = null;

async function getCurrentStaffProfile() {
  if (!supabaseClient) return null;
  const { data: userData, error: userError } = await supabaseClient.auth.getUser();
  if (userError || !userData.user) return null;
  const { data: profile, error } = await supabaseClient
    .from("staff_profiles")
    .select("user_id,full_name,role,is_active")
    .eq("user_id", userData.user.id)
    .maybeSingle();
  if (error || !profile || !profile.is_active) return null;
  CURRENT_STAFF_PROFILE = profile;
  return profile;
}

async function isAuthed() {
  return !!(await getCurrentStaffProfile());
}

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

function showOwnerView(viewName) {
  document.querySelectorAll(".owner-workspace-view").forEach((view) => {
    view.hidden = view.id !== `owner-view-${viewName}`;
  });
  document.querySelectorAll(".owner-workspace-tab[data-owner-view]").forEach((tab) => {
    tab.classList.toggle("active", tab.dataset.ownerView === viewName);
  });
  if (window.location.hash !== `#${viewName}`) history.replaceState({}, "", `${window.location.pathname}${window.location.search}${viewName === "overview" ? "" : `#${viewName}`}`);
}

function productIsAvailable(product) {
  return hasProductStock(product);
}

function getVariantCombinations() {
  const sizes = document.getElementById("field-sizes").value.split(",").map((value) => value.trim()).filter(Boolean);
  const variants = document.getElementById("field-variants").value.split(",").map((value) => value.trim()).filter(Boolean);
  if (!sizes.length && !variants.length) return [];
  if (!sizes.length) return variants.map((variant) => ({ label: variant, attributes: { variant } }));
  if (!variants.length) return sizes.map((size) => ({ label: size, attributes: { size } }));
  return sizes.flatMap((size) => variants.map((variant) => ({ label: `${variant} / ${size}`, attributes: { variant, size } })));
}

let selectedColours = [];

function renderColourChips() {
  const container = document.getElementById("colour-chips");
  const field = document.getElementById("field-variants");
  if (!container || !field) return;
  field.value = selectedColours.join(", ");
  container.innerHTML = "";
  selectedColours.forEach((colour) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "colour-chip";
    chip.textContent = `${colour} ×`;
    chip.setAttribute("aria-label", `Remove ${colour}`);
    chip.addEventListener("click", () => { selectedColours = selectedColours.filter((item) => item !== colour); renderColourChips(); renderVariantInventoryEditor(); });
    container.appendChild(chip);
  });
}

function setColours(value) {
  selectedColours = value.split(",").map((item) => item.trim()).filter(Boolean).filter((item, index, list) => list.indexOf(item) === index);
  renderColourChips();
}

function renderExistingImagePreviews(images) {
  const container = document.getElementById("image-previews");
  if (!container) return;
  container.innerHTML = "";
  images.filter(Boolean).forEach((imagePath, index) => {
    const image = document.createElement("img");
    setOptimizedImage(image, imagePath);
    image.alt = `Product image ${index + 1}`;
    container.appendChild(image);
  });
}

function renderVariantInventoryEditor(existing = []) {
  const editor = document.getElementById("variant-inventory-editor");
  const fields = document.getElementById("variant-inventory-fields");
  const combinations = getVariantCombinations();
  editor.hidden = combinations.length === 0;
  fields.innerHTML = "";
  combinations.forEach((combination) => {
    const previous = existing.find((item) => item.label === combination.label || (item.attributes && item.attributes.size === combination.attributes.size && item.attributes.variant === combination.attributes.variant));
    const row = document.createElement("label");
    row.className = "variant-inventory-row";
    const name = document.createElement("span");
    name.textContent = combination.label;
    const input = document.createElement("input");
    input.type = "number";
    input.min = "0";
    input.step = "1";
    input.value = Number.isInteger(previous?.stock) ? previous.stock : "0";
    input.dataset.variantLabel = combination.label;
    input.dataset.variantAttributes = JSON.stringify(combination.attributes);
    input.addEventListener("input", () => {
      const total = variantInventoryTotal(readVariantInventory());
      document.getElementById("field-stock").value = total === null ? "" : total;
    });
    row.append(name, input);
    fields.appendChild(row);
  });
}

function readVariantInventory() {
  return [...document.querySelectorAll("#variant-inventory-fields input")].map((input) => ({
    label: input.dataset.variantLabel,
    attributes: JSON.parse(input.dataset.variantAttributes),
    stock: Math.max(0, Number(input.value) || 0),
    available: Number(input.value) > 0
  }));
}

function variantInventoryTotal(inventory) {
  return Array.isArray(inventory) && inventory.length ? inventory.reduce((total, item) => total + (Math.max(0, Number(item.stock) || 0)), 0) : null;
}

async function renderAdminSummary(products = null) {
  if (!products) {
    try { products = await loadProducts(); } catch (error) { return; }
  }
  const available = products.filter(productIsAvailable).length;
  document.getElementById("summary-total").textContent = products.length;
  document.getElementById("summary-available").textContent = available;
  document.getElementById("summary-unavailable").textContent = products.length - available;
  const recent = [...products]
    .sort((first, second) => new Date(second.created_at || 0) - new Date(first.created_at || 0))
    .slice(0, 3);
  const recentEl = document.getElementById("summary-recent");
  recentEl.innerHTML = "";
  if (!recent.length) {
    recentEl.textContent = "No products yet";
    return;
  }
  recent.forEach((product) => {
    const item = document.createElement("span");
    item.textContent = product.name;
    recentEl.appendChild(item);
  });
}

function inventoryRows(products) {
  return products.flatMap((product) => {
    const combinations = Array.isArray(product.variant_inventory) ? product.variant_inventory : [];
    if (!combinations.length) return [{ product, combination: null }];
    return combinations.map((combination) => ({ product, combination }));
  });
}

function renderInventoryTable(products = null) {
  const categoryFilter = document.getElementById("inventory-category-filter");
  const searchField = document.getElementById("inventory-search");
  const selectedCategory = categoryFilter?.value || "";
  const searchTerm = (searchField?.value || "").trim().toLowerCase();
  const body = document.getElementById("inventory-table-body");
  const empty = document.getElementById("inventory-empty");
  if (!body || !empty) return;
  body.innerHTML = "";
  if (!products || !products.length) {
    empty.hidden = false;
    return;
  }
  empty.hidden = true;
  const visibleRows = inventoryRows(products).filter(({ product, combination }) => {
    const categoryMatches = !selectedCategory || product.category === selectedCategory;
    const searchMatches = !searchTerm || `${product.name} ${product.category} ${combination?.label || "General stock"}`.toLowerCase().includes(searchTerm);
    return categoryMatches && searchMatches;
  });
  if (!visibleRows.length) { empty.hidden = false; empty.textContent = "No goods match this filter."; return; }
  visibleRows.forEach(({ product, combination }) => {
    const row = document.createElement("tr");
    row.dataset.productId = product.id;
    if (combination) row.dataset.variantLabel = combination.label;

    const productCell = document.createElement("td");
    productCell.textContent = product.name;
    const categoryCell = document.createElement("td");
    categoryCell.textContent = product.category || "Uncategorised";
    const optionCell = document.createElement("td");
    optionCell.textContent = combination ? combination.label : "General stock";
    const stockCell = document.createElement("td");
    const input = document.createElement("input");
    input.type = "number";
    input.min = "0";
    input.step = "1";
    input.inputMode = "numeric";
    input.className = "inventory-stock-input";
    input.value = combination ? Math.max(0, Number(combination.stock) || 0) : (Number.isInteger(product.stock) ? product.stock : 0);
    input.setAttribute("aria-label", `${product.name} ${optionCell.textContent} stock`);
    stockCell.appendChild(input);
    const statusCell = document.createElement("td");
    statusCell.className = "inventory-status";
    const setStatus = () => {
      const stock = Math.max(0, Number(input.value) || 0);
      const enabled = product.available && stock > 0;
      statusCell.textContent = enabled ? "Available" : "Unavailable";
      statusCell.className = `inventory-status ${enabled ? "is-available" : "is-unavailable"}`;
    };
    input.addEventListener("input", setStatus);
    setStatus();
    row.append(productCell, categoryCell, optionCell, stockCell, statusCell);
    body.appendChild(row);
  });
}

function applyInventoryTable(products) {
  const touchedProducts = new Set();
  document.querySelectorAll("#inventory-table-body tr").forEach((row) => {
    const product = products.find((item) => item.id === row.dataset.productId);
    const input = row.querySelector(".inventory-stock-input");
    const stock = Math.max(0, Number(input.value) || 0);
    if (!product) return;
    touchedProducts.add(product);
    if (row.dataset.variantLabel) {
      const combination = product.variant_inventory.find((item) => item.label === row.dataset.variantLabel);
      if (combination) {
        combination.stock = stock;
        combination.available = stock > 0;
      }
      product.stock = variantInventoryTotal(product.variant_inventory);
    } else {
      product.stock = stock;
    }
  });
  touchedProducts.forEach((product) => {
    if (product.variant_inventory?.length) {
      product.stock = variantInventoryTotal(product.variant_inventory);
      product.available = product.variant_inventory.some((item) => item.available !== false && Number(item.stock) > 0);
    } else if (Number.isInteger(product.stock)) {
      product.available = product.stock > 0;
    }
  });
}

async function saveInventory() {
  const button = document.getElementById("save-inventory-btn");
  button.disabled = true;
  button.textContent = "Saving...";
  try {
    const before = await loadProducts();
    const products = JSON.parse(JSON.stringify(before));
    applyInventoryTable(products);
    const changes = [];
    products.forEach(product => {
      const previous = before.find(item => item.id === product.id);
      const variants = Array.isArray(product.variant_inventory) ? product.variant_inventory : [];
      if (variants.length) {
        variants.forEach(item => {
          const old = (previous?.variant_inventory || []).find(candidate =>
            candidate.attributes?.size === item.attributes?.size &&
            candidate.attributes?.variant === item.attributes?.variant
          );
          if (Number(old?.stock || 0) !== Number(item.stock || 0)) {
            changes.push({
              product_id: product.id,
              size: item.attributes?.size || "",
              variant: item.attributes?.variant || "",
              stock: Number(item.stock || 0),
              reason: "Manual stock adjustment from admin"
            });
          }
        });
      } else if (Number(previous?.stock || 0) !== Number(product.stock || 0)) {
        changes.push({
          product_id: product.id,
          stock: Number(product.stock || 0),
          reason: "Manual stock adjustment from admin"
        });
      }
    });
    if (!changes.length) {
      showToast("No inventory changes to save");
      return;
    }
    const { error } = await supabaseClient.rpc("adjust_inventory", { p_changes: changes });
    if (error) throw error;
    const refreshed = await supabaseClient.from("products").select(PRODUCT_FIELDS).order("created_at", { ascending: true });
    if (refreshed.error) throw refreshed.error;
    saveProducts(normalizeProducts(refreshed.data));
    const current = getProducts();
    renderInventoryTable(current);
    await renderAdminList();
    showToast("Inventory saved and movement history recorded");
  } catch (error) {
    showToast("Could not save inventory: " + error.message);
  } finally {
    button.disabled = false;
    button.textContent = "Save stock changes";
  }
}

function splitInventoryValues(value) {
  return value.split(",").map((item) => item.trim()).filter(Boolean);
}

async function addInventoryProduct(event) {
  event.preventDefault();
  const name = document.getElementById("inventory-add-name").value.trim();
  const category = document.getElementById("inventory-add-category").value.trim();
  const sizes = splitInventoryValues(document.getElementById("inventory-add-sizes").value);
  const variants = splitInventoryValues(document.getElementById("inventory-add-colours").value);
  const stock = Math.max(0, Number(document.getElementById("inventory-add-stock").value) || 0);
  const available = document.getElementById("inventory-add-available").checked;
  const combinations = (() => {
    if (!sizes.length && !variants.length) return [];
    if (!sizes.length) return variants.map((variant) => ({ label: variant, attributes: { variant }, stock, available }));
    if (!variants.length) return sizes.map((size) => ({ label: size, attributes: { size }, stock, available }));
    return sizes.flatMap((size) => variants.map((variant) => ({ label: `${variant} / ${size}`, attributes: { variant, size }, stock, available })));
  })();
  const products = getProducts();
  const product = { id: genId(), name, category, price: 0, description: "", image: "https://haneehah-enterprises.vercel.app/assets/brand-flyer.jpg", images: [], sizes, variants, variant_inventory: combinations, stock: combinations.length ? variantInventoryTotal(combinations) : stock, available };
  product.available = combinations.length ? combinations.some((item) => item.stock > 0 && item.available !== false) : stock > 0 && available;
  const button = document.querySelector("#inventory-add-form button[type=submit]");
  button.disabled = true;
  try {
    products.push(product);
    await saveProductsRemote(products);
    event.target.reset();
    document.getElementById("inventory-add-available").checked = true;
    renderInventoryTable(products);
    await renderAdminList();
    await renderCategoryOptions();
    showToast("Inventory item added");
  } catch (error) {
    showToast("Could not add inventory item: " + error.message);
  } finally {
    button.disabled = false;
  }
}

async function renderCategoryOptions() {
  const list = document.getElementById("category-options");
  const inventoryFilter = document.getElementById("inventory-category-filter");
  if (!list) return;
  let products;
  try { products = await loadProducts(); } catch (error) { showToast(error.message); return; }
  const categories = [...new Set(products.map((p) => p.category))];
  list.innerHTML = "";
  categories.forEach((cat) => {
    const opt = document.createElement("option");
    opt.value = cat;
    list.appendChild(opt);
  });
  if (inventoryFilter) {
    const current = inventoryFilter.value;
    inventoryFilter.innerHTML = '<option value="">All product types</option>';
    categories.forEach(cat => {
      const option = document.createElement("option");
      option.value = cat;
      option.textContent = cat;
      inventoryFilter.appendChild(option);
    });
    inventoryFilter.value = categories.includes(current) ? current : "";
  }
}

async function renderAdminList() {
  const listEl = document.getElementById("admin-list");
  if (!listEl) return;
  listEl.innerHTML = "";
  let products;
  try { products = await loadProducts(); } catch (error) { showToast(error.message); return; }
  await renderAdminSummary(products);

  products.forEach((product) => {
    const row = document.createElement("div");
    row.className = "admin-row";

    const img = document.createElement("img");
    setOptimizedImage(img, product.image);
    img.alt = product.name;

    const info = document.createElement("div");
    info.className = "admin-row-info";
    const name = document.createElement("strong");
    name.textContent = product.name;
    const meta = document.createElement("span");
    const stockText = Number.isInteger(product.stock) ? ` · Stock: ${product.stock}` : "";
    const combinationTotal = variantInventoryTotal(product.variant_inventory);
    const displayedStock = combinationTotal === null ? product.stock : combinationTotal;
    const displayedStockText = Number.isInteger(displayedStock) ? ` · Stock: ${displayedStock}` : "";
    meta.textContent = `${product.category} · ${product.price ? formatPrice(product.price) : "Price on enquiry"}${displayedStockText}`;
    info.append(name, meta);

    const badge = document.createElement("span");
    const available = productIsAvailable(product);
    badge.className = "badge " + (available ? "badge-available" : "badge-soldout");
    badge.textContent = available ? "Available" : "Unavailable";

    const toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.className = "btn btn-outline btn-small";
    toggleBtn.textContent = available ? "Mark Unavailable" : "Mark Available";
    toggleBtn.addEventListener("click", async () => {
      product.available = !product.available;
      try {
        await saveProductsRemote(products);
        await renderAdminList();
        renderInventoryTable(products);
      } catch (error) { showToast("Could not update product"); }
    });

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "btn btn-outline btn-small";
    editBtn.textContent = "Edit";
    editBtn.addEventListener("click", () => loadProductIntoForm(product));

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "btn btn-light btn-small";
    deleteBtn.textContent = "Delete";
    deleteBtn.addEventListener("click", async () => {
      if (!confirm(`Delete "${product.name}"?`)) return;
      try {
        await deleteProductRemote(product.id, product.image);
        await saveProductsRemote(products.filter((p) => p.id !== product.id));
        await renderAdminList();
        await renderCategoryOptions();
        renderInventoryTable(products.filter((p) => p.id !== product.id));
      } catch (error) { showToast("Could not delete product"); }
    });

    row.append(img, info, badge, toggleBtn, editBtn, deleteBtn);
    listEl.appendChild(row);
  });
}

function loadProductIntoForm(product) {
  document.getElementById("product-id").value = product.id;
  document.getElementById("field-name").value = product.name || "";
  document.getElementById("field-category").value = product.category || "";
  document.getElementById("field-price").value = product.price === null || product.price === undefined ? "" : product.price;
  document.getElementById("field-description").value = product.description || "";
  document.getElementById("field-sizes").value = Array.isArray(product.sizes) ? product.sizes.join(", ") : "";
  document.getElementById("field-variants").value = Array.isArray(product.variants) ? product.variants.join(", ") : "";
  setColours(Array.isArray(product.variants) ? product.variants.join(", ") : "");
  const savedInventory = Array.isArray(product.variant_inventory) ? product.variant_inventory : [];
  const savedStock = savedInventory.length ? variantInventoryTotal(savedInventory) : product.stock;
  document.getElementById("field-stock").value = Number.isInteger(savedStock) ? savedStock : "";
  document.getElementById("field-available").checked = !!product.available;
  renderVariantInventoryEditor(savedInventory);

  const preview = document.getElementById("image-preview");
  if (product.image) {
    preview.src = resolveProductImage(product.image);
    preview.hidden = false;
  } else {
    preview.hidden = true;
  }
  preview.dataset.value = product.image || "";
  renderExistingImagePreviews([...new Set([product.image, ...(Array.isArray(product.images) ? product.images : [])].filter(Boolean))]);

  document.getElementById("save-btn").textContent = "Save Changes";
  document.getElementById("cancel-edit").hidden = false;
  document.getElementById("product-form").scrollIntoView({ behavior: "smooth" });
}

function resetForm() {
  document.getElementById("product-form").reset();
  document.getElementById("product-id").value = "";
  document.getElementById("field-variants").value = "";
  setColours("");
  document.getElementById("field-stock").value = "";
  renderVariantInventoryEditor([]);
  document.getElementById("field-available").checked = true;
  const preview = document.getElementById("image-preview");
  if (preview.dataset.objectUrl) URL.revokeObjectURL(preview.dataset.objectUrl);
  preview.hidden = true;
  preview.dataset.value = "";
  preview.dataset.objectUrl = "";
  document.getElementById("image-previews").innerHTML = "";
  pendingProductImage = null;
  document.getElementById("save-btn").textContent = "Add Product";
  document.getElementById("cancel-edit").hidden = true;
}

const HOMEPAGE_IMAGE_LABELS = {
  hero: "Hero Image",
  "collection-abayas": "Collection: Abayas",
  "collection-hijabs": "Collection: Hijabs",
  "collection-jalabiyas": "Collection: Jalabiyas",
  "collection-prayer": "Collection: Prayer Essentials",
  "collection-qurans": "Collection: Qurans",
  "collection-gifts": "Collection: Gifts",
  "moment-her": "Made for Every Moment: For Her",
  "moment-him": "Made for Every Moment: For Him",
  "moment-home": "Made for Every Moment: For the Home",
  story: "Brand Story",
  "instagram-1": "Instagram Post 1",
  "instagram-2": "Instagram Post 2",
  "instagram-3": "Instagram Post 3",
  "instagram-4": "Instagram Post 4",
  "instagram-5": "Instagram Post 5"
};

async function renderHomepageImageEditor() {
  const grid = document.getElementById("homepage-image-grid");
  if (!grid || typeof getHomeImages !== "function") return;
  let images;
  try { images = await loadHomeImages(); } catch (error) { showToast(error.message); return; }
  grid.innerHTML = "";

  const editorGroups = {
    hero: ["hero"],
    collections: ["collection-abayas","collection-hijabs","collection-jalabiyas","collection-prayer","collection-qurans","collection-gifts"],
    moments: ["moment-her","moment-him","moment-home"],
    story: ["story"],
    instagram: ["instagram-1","instagram-2","instagram-3","instagram-4","instagram-5"]
  };
  const groupTitles = {
    hero: ["01 · Hero banner","The first impression of your storefront."],
    collections: ["02 · Featured collections","Keep the six Haneehah shopping categories visually consistent."],
    moments: ["03 · Made for every moment","Lifestyle imagery for her, him and the home."],
    story: ["04 · Brand story","The image that introduces the Haneehah story."],
    instagram: ["05 · Social gallery","The visual strip that connects the store to Instagram."]
  };
  const groupFor = key => Object.keys(editorGroups).find(group => editorGroups[group].includes(key));
  let renderedGroup = "";
  Object.entries(HOMEPAGE_IMAGE_LABELS).forEach(([key, label]) => {
    const group = groupFor(key);
    if (group !== renderedGroup) {
      renderedGroup = group;
      const heading = document.createElement("div");
      heading.className = "homepage-image-group-heading";
      const title = document.createElement("strong");
      title.textContent = groupTitles[group][0];
      const description = document.createElement("span");
      description.textContent = groupTitles[group][1];
      heading.append(title, description);
      grid.appendChild(heading);
    }
    const card = document.createElement("div");
    card.className = "homepage-image-card";

    const preview = document.createElement("img");
    setOptimizedImage(preview, images[key], { loading: "lazy", fallback: DEFAULT_HOME_IMAGES[key] });
    preview.alt = label;

    const title = document.createElement("strong");
    title.textContent = label;

    const inputLabel = document.createElement("label");
    inputLabel.className = "image-upload-label";
    inputLabel.textContent = "Choose image";
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.addEventListener("change", async () => {
      const file = input.files[0];
      if (!file) return;
      try {
        validateProductImage(file);
        const imagePath = await uploadHomepageImage(key, file);
        await saveHomeImageRemote(key, imagePath);
        images[key] = resolveHomepageImage(imagePath);
        setOptimizedImage(preview, images[key], { loading: "lazy", fallback: DEFAULT_HOME_IMAGES[key] });
        showToast("Homepage image updated");
      } catch (error) {
        showToast("Could not save homepage image: " + error.message);
      }
      input.value = "";
    });
    inputLabel.appendChild(input);
    card.append(preview, title, inputLabel);
    grid.appendChild(card);
  });
}

async function initDashboard() {
  const productForm = document.getElementById("product-form");
  const isProductDashboard = !!productForm;
  legacyLocalProducts = getProducts();

  const role = CURRENT_STAFF_PROFILE?.role || "";
  if (role === "content_staff") {
    document.querySelectorAll('a[href="manage.html"]').forEach(link => { link.textContent = "Reviews"; });
  }
  const canManageProducts = ["owner","manager"].includes(role);
  const canManageInventory = ["owner","manager","inventory_staff"].includes(role);
  document.querySelectorAll('[data-owner-view="goods"]').forEach(el => { if (!canManageProducts) el.hidden = true; });
  document.querySelectorAll('[data-owner-view="inventory"]').forEach(el => { if (!canManageInventory) el.hidden = true; });
  const goodsView = document.getElementById("owner-view-goods");
  const inventoryView = document.getElementById("owner-view-inventory");
  if (goodsView && !canManageProducts) goodsView.hidden = true;
  if (inventoryView && !canManageInventory) inventoryView.hidden = true;
  if (!canManageProducts) {
    document.getElementById("product-form")?.setAttribute("hidden", "");
    document.getElementById("admin-list")?.setAttribute("hidden", "");
    document.getElementById("inventory-add-form")?.setAttribute("hidden", "");
  }
  if (role === "inventory_staff") document.getElementById("inventory-add-form")?.setAttribute("hidden", "");
  if (role !== "owner") {
    document.getElementById("staff-nav-link")?.setAttribute("hidden", "");
    document.getElementById("staff-overview-link")?.setAttribute("hidden", "");
  }

  const logoutButton = document.getElementById("logout-btn");
  const topLogoutButton = document.getElementById("logout-top-btn");
  const logoutButtons = [logoutButton, topLogoutButton].filter(Boolean);
  if (logoutButtons.length && !logoutButtons[0].dataset.bound) {
    logoutButtons.forEach((button) => { button.dataset.bound = "true"; });
    logoutButtons.forEach((button) => button.addEventListener("click", async () => {
      logoutButtons.forEach((item) => { item.disabled = true; item.textContent = "Logging out..."; });
      try {
        if (supabaseClient) await supabaseClient.auth.signOut({ scope: "local" });
      } catch (error) {
        console.warn("Supabase local sign-out failed; clearing the local session.", error);
      } finally {
        sessionStorage.removeItem("hh_admin_auth");
        Object.keys(localStorage).filter((key) => key.startsWith("sb-")).forEach((key) => localStorage.removeItem(key));
        window.location.replace("index.html");
      }
    }));
  }

  if (isProductDashboard) {
    document.querySelectorAll("[data-owner-view]").forEach((control) => {
      if (!control.dataset.bound) {
        control.dataset.bound = "true";
        control.addEventListener("click", () => showOwnerView(control.dataset.ownerView));
      }
    });
    showOwnerView("overview");
    const initialView = window.location.hash.slice(1);
    if (["goods", "inventory"].includes(initialView)) showOwnerView(initialView);
  }

  if (isProductDashboard) {
    await renderCategoryOptions();
    await renderAdminList();
    renderInventoryTable(getProducts());
  }
  await renderHomepageImageEditor();

  if (isProductDashboard) document.getElementById("save-inventory-btn")?.addEventListener("click", saveInventory);
  if (isProductDashboard) {
    document.getElementById("inventory-category-filter")?.addEventListener("change", () => renderInventoryTable(getProducts()));
    document.getElementById("inventory-search")?.addEventListener("input", () => renderInventoryTable(getProducts()));
  }

  const imageField = document.getElementById("field-image");
  if (isProductDashboard) {
    document.getElementById("field-sizes").addEventListener("input", () => renderVariantInventoryEditor());
    document.getElementById("add-colour").addEventListener("click", () => { const select = document.getElementById("common-colour"); const custom = document.getElementById("custom-colour"); const value = custom.value.trim() || select.value; if (value && !selectedColours.includes(value)) selectedColours.push(value); custom.value = ""; select.value = ""; renderColourChips(); renderVariantInventoryEditor(); });
    renderColourChips();
    renderVariantInventoryEditor();
  }
  if (imageField) imageField.addEventListener("change", (e) => {
    const files = [...e.target.files];
    if (!files.length) return;
    const preview = document.getElementById("image-preview");
    try {
      files.forEach(validateProductImage);
      if (preview.dataset.objectUrl) URL.revokeObjectURL(preview.dataset.objectUrl);
      preview.dataset.objectUrl = URL.createObjectURL(files[0]);
      preview.src = preview.dataset.objectUrl;
      preview.hidden = false;
      pendingProductImage = files;
      const previews = document.getElementById("image-previews");
      previews.innerHTML = "";
      files.forEach((file) => {
        const image = document.createElement("img");
        image.src = URL.createObjectURL(file);
        image.alt = file.name;
        previews.appendChild(image);
      });
      showToast(`${files.length} image${files.length === 1 ? "" : "s"} ready to upload`);
    } catch (error) {
      imageField.value = "";
      pendingProductImage = null;
      showToast(error.message);
    }
  });

  if (productForm) productForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const products = getProducts();
    const id = document.getElementById("product-id").value;
    const existing = id ? products.find((p) => p.id === id) : null;
    const productId = id || genId();
    const saveButton = document.getElementById("save-btn");
    let image = existing ? existing.image : "https://haneehah-enterprises.vercel.app/assets/brand-flyer.jpg";
    let images = existing && Array.isArray(existing.images) ? existing.images : [];

    const data = {
      name: document.getElementById("field-name").value.trim(),
      category: document.getElementById("field-category").value.trim(),
      price: Number(document.getElementById("field-price").value) || 0,
      description: document.getElementById("field-description").value.trim(),
      sizes: document.getElementById("field-sizes").value.split(",").map((size) => size.trim()).filter(Boolean),
      variants: document.getElementById("field-variants").value.split(",").map((variant) => variant.trim()).filter(Boolean),
      variant_inventory: readVariantInventory(),
      stock: readVariantInventory().length ? variantInventoryTotal(readVariantInventory()) : (document.getElementById("field-stock").value === "" ? null : Math.max(0, Number(document.getElementById("field-stock").value) || 0)),
      available: document.getElementById("field-available").checked,
      image,
      images
    };

    saveButton.disabled = true;
    saveButton.textContent = pendingProductImage ? "Processing images..." : "Saving...";
    let oldImage = "";
    let oldImages = [];
    let uploadedImages = [];
    try {
      if (pendingProductImage) {
        uploadedImages = await uploadProductImages(productId, pendingProductImage);
        image = uploadedImages[0];
        images = uploadedImages;
        data.image = image;
        data.images = images;
      } else if (existing) {
        data.image = image;
      } else {
        data.image = "https://haneehah-enterprises.vercel.app/assets/brand-flyer.jpg";
      }
      if (existing) {
        oldImage = existing.image;
        oldImages = [existing.image, ...(Array.isArray(existing.images) ? existing.images : [])];
        Object.assign(existing, data);
      } else {
        products.push({ id: productId, ...data });
      }
      await saveProductsRemote(products);
      for (const oldPath of oldImages) {
        if (oldPath && !images.includes(oldPath)) await deleteProductImageIfUnused(oldPath, productId);
      }
      resetForm();
      await renderAdminList();
      await renderCategoryOptions();
      renderInventoryTable(products);
      showToast("Product saved");
    } catch (error) {
      for (const uploadedImage of uploadedImages) await deleteProductImageIfUnused(uploadedImage, productId);
      showToast("Could not publish product: " + error.message);
    } finally {
      saveButton.disabled = false;
      saveButton.textContent = document.getElementById("product-id").value ? "Save Changes" : "Add Product";
    }
  });

  const cancelEdit = document.getElementById("cancel-edit");
  if (cancelEdit) cancelEdit.addEventListener("click", resetForm);

  const resetHomeImages = document.getElementById("reset-home-images");
  if (resetHomeImages) resetHomeImages.addEventListener("click", async () => {
    if (!confirm("Reset all homepage images to the original defaults?")) return;
    try {
      await resetHomeImagesRemote();
      await renderHomepageImageEditor();
      showToast("Homepage images reset");
    } catch (error) { showToast("Could not reset homepage images"); }
  });

  const exportButton = document.getElementById("export-btn");
  if (exportButton) exportButton.addEventListener("click", () => {
    const backup = { products: getProducts(), homeImages: getHomeImages() };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "haneehah-full-backup.json";
    a.click();
    URL.revokeObjectURL(url);
  });

  const migrateProductsButton = document.getElementById("migrate-products-btn");
  if (migrateProductsButton) migrateProductsButton.addEventListener("click", async () => {
    const localProducts = legacyLocalProducts;
    if (!Array.isArray(localProducts) || localProducts.length === 0) {
      showToast("No local goods found to publish");
      return;
    }
    if (!confirm(`Publish ${localProducts.length} local goods to the shared catalogue?`)) return;
    try {
      await saveProductsRemote(localProducts);
      await renderAdminList();
      await renderCategoryOptions();
      renderInventoryTable(localProducts);
      showToast("Goods published to shared catalogue");
    } catch (error) {
      showToast("Could not publish goods: " + error.message);
    }
  });

  const importInput = document.getElementById("import-input");
  if (importInput) importInput.addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = JSON.parse(reader.result);
        const products = Array.isArray(imported) ? imported : imported.products;
        if (!Array.isArray(products)) throw new Error("Invalid file");
        saveProducts(products);
        if (imported.homeImages && typeof imported.homeImages === "object") saveHomeImages(imported.homeImages);
        renderAdminList();
        renderCategoryOptions();
        renderHomepageImageEditor();
        showToast("Catalogue imported");
      } catch {
        showToast("Could not read that file");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  });

}

document.addEventListener("DOMContentLoaded", async () => {
  const loginScreen = document.getElementById("login-screen");
  const dashboard = document.getElementById("dashboard");
  const isMainDashboard = !!document.getElementById("product-form");
  if (new URLSearchParams(window.location.search).get("embed") === "1") {
    const embeddedView = window.location.hash.slice(1);
    if (embeddedView === "goods" || embeddedView === "inventory") {
      document.body.classList.add(embeddedView === "goods" ? "admin-embed-goods" : "admin-embed-inventory");
    }
  }

  const openDashboard = async () => {
    if (isMainDashboard && new URLSearchParams(window.location.search).get("embed") !== "1") {
      window.location.replace("workspace.html");
      return;
    }
    loginScreen.hidden = true;
    dashboard.hidden = false;
    await initDashboard();
  };

  if (await isAuthed()) {
    await openDashboard();
    return;
  }

  document.getElementById("login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("admin-email").value.trim();
    const value = document.getElementById("admin-password").value;
    let valid = false;
    if (supabaseClient) {
      const result = await supabaseClient.auth.signInWithPassword({ email, password: value });
      if (!result.error) {
        const profile = await getCurrentStaffProfile();
        valid = !!profile;
        if (!valid) await supabaseClient.auth.signOut({ scope: "local" });
      }
      if (!valid) {
        document.getElementById("login-error").textContent = result.error?.message || "This account has no active Haneehah staff access.";
      }
    }
    if (valid) {
      await openDashboard();
    } else {
      document.getElementById("login-error").hidden = false;
    }
  });
});
