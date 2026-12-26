let CURRENT_STAFF_PROFILE = null;
async function isOwner() {
  if (!supabaseClient) return false;
  const { data:{user}, error } = await supabaseClient.auth.getUser();
  if(error||!user)return false;
  const {data:profile}=await supabaseClient.from("staff_profiles").select("user_id,role,is_active").eq("user_id",user.id).maybeSingle();
  CURRENT_STAFF_PROFILE=profile;
  return !!profile?.is_active;
}

async function loadOrders() {
  const { data, error } = await supabaseClient.from("orders")
    .select("id, order_number, customer_name, customer_phone, delivery_address, items, total, status, created_at, stock_deducted, stock_restocked_at")
    .order("created_at", { ascending: false }).limit(100);
  if (error) throw error;
  return data || [];
}

async function updateOrderStatus(id, status) {
  const { error } = await supabaseClient.from("orders").update({ status }).eq("id", id);
  if (error) throw error;
}

async function restockSelectedOrders(ids) {
  const { data, error } = await supabaseClient.rpc("restock_orders", { p_order_ids: ids });
  if (error) throw error;
  return Number(data) || 0;
}

async function loadReviews() {
  const { data, error } = await supabaseClient.from("reviews")
    .select("id, product_id, customer_name, rating, comment, approved, created_at")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data || [];
}

async function setReviewApproval(id, approved) {
  const { error } = await supabaseClient.from("reviews").update({ approved }).eq("id", id);
  if (error) throw error;
}

async function deleteReview(id) {
  const { error } = await supabaseClient.from("reviews").delete().eq("id", id);
  if (error) throw error;
}

function formatOrderDate(value) {
  return value ? new Date(value).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" }) : "";
}

function renderOrderItems(items) {
  const list = document.createElement("ul");
  list.className = "order-items-list";
  (Array.isArray(items) ? items : []).forEach((item) => {
    const line = document.createElement("li");
    const options = [item.variant, item.size].filter(Boolean).join(" / ");
    line.textContent = `${item.qty} × ${item.name || item.id}${options ? ` — ${options}` : ""}`;
    list.appendChild(line);
  });
  return list;
}

async function renderOrders() {
  const container = document.getElementById("orders-list");
  const status = document.getElementById("orders-status");
  const restockButton = document.getElementById("restock-selected-btn");
  try {
    const orders = await loadOrders();
    status.textContent = orders.length ? `Showing ${orders.length} most recent order${orders.length === 1 ? "" : "s"}` : "No recorded orders yet.";
    container.innerHTML = "";
    if (restockButton) restockButton.disabled = true;

    orders.forEach((order) => {
      const card = document.createElement("article");
      card.className = "inventory-panel order-card";
      const top = document.createElement("div");
      top.className = "order-card-heading";
      const heading = document.createElement("strong");
      heading.textContent = order.order_number;
      const date = document.createElement("span");
      date.textContent = formatOrderDate(order.created_at);
      top.append(heading, date);
      card.appendChild(top);

      const customer = document.createElement("p");
      customer.textContent = `${order.customer_name} · ${order.customer_phone}`;
      const address = document.createElement("p");
      address.textContent = order.delivery_address;
      card.append(customer, address, renderOrderItems(order.items));

      const total = document.createElement("strong");
      total.textContent = "₦" + Number(order.total || 0).toLocaleString("en-NG");
      card.appendChild(total);

      const stockNote = document.createElement("p");
      stockNote.className = "order-stock-note";
      const canRestock = order.stock_deducted && !order.stock_restocked_at;
      if (order.stock_restocked_at) stockNote.textContent = "Stock returned to inventory";
      else if (order.stock_deducted) stockNote.textContent = "Stock deducted";
      else stockNote.textContent = "Historical order — inventory was not adjusted when it was placed";
      card.appendChild(stockNote);

      if (canRestock) {
        const selectLabel = document.createElement("label");
        selectLabel.className = "order-restock-select";
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.value = order.id;
        checkbox.className = "restock-order-checkbox";
        checkbox.addEventListener("change", updateRestockButton);
        selectLabel.append(checkbox, document.createTextNode(" Select to return these items to stock"));
        card.appendChild(selectLabel);
      }

      const controls = document.createElement("div");
      controls.className = "order-card-controls";
      const select = document.createElement("select");
      select.setAttribute("aria-label", `Status for ${order.order_number}`);
      ["pending_whatsapp", "confirmed", "processing", "completed", "cancelled"].forEach((value) => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = value.replaceAll("_", " ");
        option.selected = order.status === value;
        select.appendChild(option);
      });
      select.addEventListener("change", async () => {
        select.disabled = true;
        try { await updateOrderStatus(order.id, select.value); }
        catch (error) { status.textContent = "Could not update order: " + error.message; }
        finally { select.disabled = false; }
      });
      controls.appendChild(select);
      card.appendChild(controls);
      container.appendChild(card);
    });
    updateRestockButton();
  } catch (error) { status.textContent = error.message; }
}

function updateRestockButton() {
  const button = document.getElementById("restock-selected-btn");
  if (!button) return;
  const count = document.querySelectorAll(".restock-order-checkbox:checked").length;
  button.disabled = count === 0;
  button.textContent = count ? `Restock selected (${count})` : "Restock selected";
}

async function handleRestockSelected() {
  const status = document.getElementById("orders-status");
  const button = document.getElementById("restock-selected-btn");
  const ids = [...document.querySelectorAll(".restock-order-checkbox:checked")].map((input) => input.value);
  if (!ids.length) return;
  button.disabled = true;
  button.textContent = "Restocking...";
  try {
    const count = await restockSelectedOrders(ids);
    status.textContent = count
      ? `${count} order${count === 1 ? "" : "s"} returned to inventory.`
      : "No new stock changes were needed; selected orders may already have been restocked.";
    await renderOrders();
  } catch (error) {
    status.textContent = "Restock failed: " + error.message;
    updateRestockButton();
  }
}

async function renderReviews() {
  const container = document.getElementById("reviews-list");
  const status = document.getElementById("reviews-status");
  try {
    const reviews = await loadReviews();
    status.textContent = reviews.length ? `${reviews.length} review${reviews.length === 1 ? "" : "s"}` : "No submitted reviews yet.";
    container.innerHTML = "";
    reviews.forEach((review) => {
      const card = document.createElement("article");
      card.className = "inventory-panel";
      const heading = document.createElement("strong");
      heading.textContent = `${review.customer_name} - ${review.rating}/5`;
      const comment = document.createElement("p");
      comment.textContent = review.comment;
      const approve = document.createElement("button");
      approve.type = "button";
      approve.className = "btn btn-primary";
      approve.textContent = review.approved ? "Unapprove" : "Approve";
      approve.addEventListener("click", async () => {
        try { await setReviewApproval(review.id, !review.approved); await renderReviews(); }
        catch (error) { status.textContent = error.message; }
      });
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "btn btn-outline";
      remove.textContent = "Delete";
      remove.addEventListener("click", async () => {
        if (!confirm("Delete this review?")) return;
        try { await deleteReview(review.id); await renderReviews(); }
        catch (error) { status.textContent = error.message; }
      });
      card.append(heading, comment, approve, remove);
      container.appendChild(card);
    });
  } catch (error) { status.textContent = error.message; }
}

async function openDashboard() {
  document.getElementById("login-screen").hidden = true;
  document.getElementById("dashboard").hidden = false;
  await renderOrders();
  if (["owner","manager","content_staff"].includes(CURRENT_STAFF_PROFILE?.role)) await renderReviews();
  else { document.getElementById("reviews-section")?.setAttribute("hidden",""); document.getElementById("reviews-status").textContent="Your role does not include review moderation."; }
  if (!["owner","manager","inventory_staff"].includes(CURRENT_STAFF_PROFILE?.role)) document.getElementById("restock-selected-btn")?.setAttribute("hidden","");
}

document.addEventListener("DOMContentLoaded", async () => {
  if (await isOwner()) await openDashboard();
  document.getElementById("login-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const errorElement = document.getElementById("login-error");
    const result = await supabaseClient.auth.signInWithPassword({
      email: document.getElementById("admin-email").value.trim(),
      password: document.getElementById("admin-password").value
    });
    if (result.error || !(await isOwner())) {
      if (!result.error) await supabaseClient.auth.signOut({ scope: "local" });
      errorElement.hidden = false;
      errorElement.textContent = result.error?.message || "This account has no active staff access.";
      return;
    }
    await openDashboard();
  });
  document.getElementById("restock-selected-btn")?.addEventListener("click", handleRestockSelected);
  document.getElementById("logout-btn").addEventListener("click", async () => {
    await supabaseClient.auth.signOut({ scope: "local" });
    window.location.replace("index.html");
  });
});
