const OWNER_USER_ID = "5f20ebe5-3441-4a5d-98d2-40490303221c";

async function isOwner() {
  if (!supabaseClient) return false;
  const { data } = await supabaseClient.auth.getSession();
  return data.session?.user?.id === OWNER_USER_ID;
}

async function loadOrders() {
  const { data, error } = await supabaseClient.from("orders").select("id, order_number, customer_name, customer_phone, delivery_address, items, total, status, created_at").order("created_at", { ascending: false });
  if (error) throw error;
  return data || [];
}

async function updateOrderStatus(id, status) {
  const { error } = await supabaseClient.from("orders").update({ status }).eq("id", id);
  if (error) throw error;
}

async function loadReviews() {
  const { data, error } = await supabaseClient.from("reviews").select("id, product_id, customer_name, rating, comment, approved, created_at").order("created_at", { ascending: false });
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

async function renderOrders() {
  const container = document.getElementById("orders-list");
  const status = document.getElementById("orders-status");
  try {
    const orders = await loadOrders();
    status.textContent = orders.length ? `${orders.length} order${orders.length === 1 ? "" : "s"}` : "No recorded orders yet.";
    container.innerHTML = "";
    orders.forEach((order) => {
      const card = document.createElement("article");
      card.className = "inventory-panel";
      const items = Array.isArray(order.items) ? order.items.map((item) => `${item.qty} x ${item.id}${item.size ? ` - ${item.size}` : ""}${item.variant ? ` - ${item.variant}` : ""}`).join("<br>") : "";
      card.innerHTML = `<strong>${order.order_number}</strong><p>${order.customer_name} · ${order.customer_phone}</p><p>${order.delivery_address}</p><p>${items}</p><p>${"₦" + Number(order.total || 0).toLocaleString("en-NG")}</p>`;
      const select = document.createElement("select");
      ["pending_whatsapp", "confirmed", "processing", "completed", "cancelled"].forEach((value) => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = value.replaceAll("_", " ");
        option.selected = order.status === value;
        select.appendChild(option);
      });
      select.addEventListener("change", async () => {
        try { await updateOrderStatus(order.id, select.value); } catch (error) { alert(error.message); }
      });
      card.appendChild(select);
      container.appendChild(card);
    });
  } catch (error) { status.textContent = error.message; }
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
        try { await setReviewApproval(review.id, !review.approved); await renderReviews(); } catch (error) { alert(error.message); }
      });
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "btn btn-outline";
      remove.textContent = "Delete";
      remove.addEventListener("click", async () => {
        if (!confirm("Delete this review?")) return;
        try { await deleteReview(review.id); await renderReviews(); } catch (error) { alert(error.message); }
      });
      card.append(heading, comment, approve, remove);
      container.appendChild(card);
    });
  } catch (error) { status.textContent = error.message; }
}

async function openDashboard() {
  document.getElementById("login-screen").hidden = true;
  document.getElementById("dashboard").hidden = false;
  await Promise.all([renderOrders(), renderReviews()]);
}

document.addEventListener("DOMContentLoaded", async () => {
  if (await isOwner()) await openDashboard();
  document.getElementById("login-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const errorElement = document.getElementById("login-error");
    const result = await supabaseClient.auth.signInWithPassword({ email: window.SUPABASE_CONFIG.adminEmail, password: document.getElementById("admin-password").value });
    if (result.error || result.data.user?.id !== OWNER_USER_ID) {
      if (!result.error) await supabaseClient.auth.signOut({ scope: "local" });
      errorElement.hidden = false;
      errorElement.textContent = result.error?.message || "This account is not authorised.";
      return;
    }
    await openDashboard();
  });
  document.getElementById("logout-btn").addEventListener("click", async () => {
    await supabaseClient.auth.signOut({ scope: "local" });
    window.location.replace("index.html");
  });
});
