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
    .select("id, order_number, customer_name, customer_phone, delivery_address, items, total, status, created_at, stock_deducted, stock_restocked_at, payment_status, delivery_status, delivery_notes, paid_at")
    .order("created_at", { ascending: false }).limit(100);
  if (error) throw error;
  return data || [];
}

async function loadOrderPayments(orderIds) {
  if (!orderIds.length) return {};
  const { data, error } = await supabaseClient.from("payments")
    .select("id,order_id,amount,method,status,reference,notes,recorded_at,verified_at")
    .in("order_id", orderIds).order("recorded_at", { ascending: false });
  if (error) throw error;
  return (data || []).reduce((map, payment) => {
    (map[payment.order_id] ||= []).push(payment);
    return map;
  }, {});
}

async function updateOrderDelivery(id, delivery_status, delivery_notes) {
  const { error } = await supabaseClient.from("orders")
    .update({ delivery_status, delivery_notes, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) throw error;
}

async function addOrderPayment(orderId, amount, method, reference) {
  if (!Number.isFinite(amount) || amount <= 0) throw new Error("Enter a valid payment amount greater than zero.");
  const { data: { user }, error: authError } = await supabaseClient.auth.getUser();
  if (authError || !user) throw authError || new Error("Sign in again to record a payment.");
  const { error } = await supabaseClient.from("payments").insert({
    order_id: orderId, amount, method, reference: reference || null,
    status: "pending", recorded_by: user.id
  });
  if (error) throw error;
}

async function verifyOrderPayment(paymentId, status) {
  const { error } = await supabaseClient.from("payments").update({ status }).eq("id", paymentId);
  if (error) throw error;
}

async function updateOrderStatus(id, status) {
  const { data: current, error: readError } = await supabaseClient.from("orders")
    .select("status,stock_restocked_at").eq("id",id).single();
  if (readError) throw readError;
  if (current.status === "cancelled" && current.stock_restocked_at && status !== "cancelled") {
    throw new Error("This order has already returned its stock. Create a new order instead of reopening it.");
  }
  const { error } = await supabaseClient.from("orders").update({ status, updated_at:new Date().toISOString() }).eq("id", id);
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
    const paymentsByOrder = await loadOrderPayments(orders.map(order => order.id));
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

      const paymentBox = document.createElement("div");
      paymentBox.className = "order-payment-box";
      const paymentHeading = document.createElement("strong");
      paymentHeading.textContent = "Payment · " + (order.payment_status || "unpaid").replaceAll("_", " ");
      paymentBox.appendChild(paymentHeading);
      const orderPayments = paymentsByOrder[order.id] || [];
      const verifiedTotal = orderPayments.filter(p=>p.status==="verified").reduce((sum,p)=>sum+Number(p.amount||0),0);
      const outstanding = Math.max(0,Number(order.total||0)-verifiedTotal);
      const balance = document.createElement("p");
      balance.className = "order-payment-balance";
      balance.textContent = "Verified: ₦"+verifiedTotal.toLocaleString("en-NG")+" · Balance: ₦"+outstanding.toLocaleString("en-NG");
      paymentBox.appendChild(balance);
      orderPayments.forEach(payment => {
        const row = document.createElement("div");
        row.className = "order-payment-row";
        const detail = document.createElement("span");
        detail.textContent = "₦" + Number(payment.amount).toLocaleString("en-NG") + " · " + payment.method.replaceAll("_", " ") + " · " + payment.status + (payment.reference ? " · " + payment.reference : "");
        row.appendChild(detail);
        if (["owner","manager","finance_staff"].includes(CURRENT_STAFF_PROFILE?.role) && payment.status === "pending") {
          const verify = document.createElement("button");
          verify.type = "button"; verify.className = "btn btn-primary btn-small"; verify.textContent = "Verify";
          verify.addEventListener("click", async () => {
            verify.disabled = true;
            try { await verifyOrderPayment(payment.id, "verified"); await renderOrders(); }
            catch(error) { status.textContent = "Could not verify payment: " + error.message; verify.disabled = false; }
          });
          const reject = document.createElement("button");
          reject.type = "button"; reject.className = "btn btn-light btn-small"; reject.textContent = "Reject";
          reject.addEventListener("click", async () => {
            reject.disabled = true;
            try { await verifyOrderPayment(payment.id, "rejected"); await renderOrders(); }
            catch(error) { status.textContent = "Could not reject payment: " + error.message; reject.disabled = false; }
          });
          row.append(verify,reject);
        }
        paymentBox.appendChild(row);
      });
      if (["owner","manager","orders_staff"].includes(CURRENT_STAFF_PROFILE?.role)) {
        const paymentForm = document.createElement("form");
        paymentForm.className = "order-payment-form";
        const amount = document.createElement("input"); amount.type = "number"; amount.min = "0.01"; amount.max = String(Math.max(0.01,outstanding)); amount.step = "0.01"; amount.required = true; amount.placeholder = "Amount received (₦)"; amount.setAttribute("aria-label","Payment amount in naira");
        const method = document.createElement("select");
        [["bank_transfer","Bank transfer"],["cash","Cash"],["other","Other"]].forEach(([value,label])=>{const option=document.createElement("option");option.value=value;option.textContent=label;method.appendChild(option);});
        const reference = document.createElement("input"); reference.type = "text"; reference.maxLength = 120; reference.placeholder = "Transfer reference (optional)";
        const submit = document.createElement("button"); submit.type = "submit"; submit.className = "btn btn-outline btn-small"; submit.textContent = "Record payment";
        paymentForm.append(amount,method,reference,submit);
        paymentForm.addEventListener("submit", async event => {
          event.preventDefault(); submit.disabled = true;
          try { await addOrderPayment(order.id, Number(amount.value), method.value, reference.value.trim()); await renderOrders(); }
          catch(error) { status.textContent = "Could not record payment: " + error.message; submit.disabled = false; }
        });
        paymentBox.appendChild(paymentForm);
      }
      card.appendChild(paymentBox);

      const deliveryBox = document.createElement("div");
      deliveryBox.className = "order-delivery-box";
      const deliveryHeading = document.createElement("strong");
      deliveryHeading.textContent = "Manual delivery · " + (order.delivery_status || "not_arranged").replaceAll("_"," ");
      deliveryBox.appendChild(deliveryHeading);
      if (["owner","manager","orders_staff"].includes(CURRENT_STAFF_PROFILE?.role)) {
        const deliveryForm = document.createElement("form"); deliveryForm.className = "order-delivery-form";
        const delivery = document.createElement("select");
        [["not_arranged","Not arranged"],["arranged","Arranged"],["dispatched","Dispatched"],["delivered","Delivered"],["failed","Failed"],["returned","Returned"]].forEach(([value,label])=>{const option=document.createElement("option");option.value=value;option.textContent=label;option.selected=(order.delivery_status||"not_arranged")===value;delivery.appendChild(option);});
        const notes = document.createElement("input"); notes.type="text"; notes.maxLength=500; notes.placeholder="Delivery note"; notes.value=order.delivery_notes||"";
        const saveDelivery=document.createElement("button");saveDelivery.type="submit";saveDelivery.className="btn btn-outline btn-small";saveDelivery.textContent="Save delivery";
        deliveryForm.append(delivery,notes,saveDelivery);
        deliveryForm.addEventListener("submit",async event=>{event.preventDefault();saveDelivery.disabled=true;try{await updateOrderDelivery(order.id,delivery.value,notes.value.trim());await renderOrders();}catch(error){status.textContent="Could not update delivery: "+error.message;saveDelivery.disabled=false;}});
        deliveryBox.appendChild(deliveryForm);
      }
      card.appendChild(deliveryBox);

      const total = document.createElement("strong");
      total.textContent = "₦" + Number(order.total || 0).toLocaleString("en-NG");
      card.appendChild(total);

      const stockNote = document.createElement("p");
      stockNote.className = "order-stock-note";
      const canRestock = order.status === "cancelled" && order.stock_deducted && !order.stock_restocked_at;
      if (order.stock_restocked_at) stockNote.textContent = "Stock returned to inventory";
      else if (order.stock_deducted) stockNote.textContent = "Stock deducted";
      else stockNote.textContent = "Historical order — inventory was not adjusted when it was placed";
      card.appendChild(stockNote);

      if (canRestock && ["owner","manager"].includes(CURRENT_STAFF_PROFILE?.role)) {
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

      if (["owner","manager","orders_staff"].includes(CURRENT_STAFF_PROFILE?.role)) {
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
          const previousStatus = order.status;
          try {
            await updateOrderStatus(order.id, select.value);
            await renderOrders();
          } catch (error) {
            status.textContent = "Could not update order: " + error.message;
            select.value = previousStatus;
          } finally { select.disabled = false; }
        });
        controls.appendChild(select);
        card.appendChild(controls);
      }
      const details = document.createElement("div");
      details.className = "order-card-details";
      while (card.children.length > 1) details.appendChild(card.children[1]);
      card.appendChild(details);
      top.classList.add("order-card-toggle");
      top.setAttribute("role", "button");
      top.setAttribute("tabindex", "0");
      top.setAttribute("aria-expanded", "false");
      const toggleDetails = () => {
        const expanded = card.classList.toggle("expanded");
        top.setAttribute("aria-expanded", String(expanded));
      };
      top.addEventListener("click", toggleDetails);
      top.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") { event.preventDefault(); toggleDetails(); }
      });
      details.querySelectorAll(".order-restock-select").forEach(label => {
        label.addEventListener("click", event => event.stopPropagation());
      });
      details.querySelectorAll(".order-restock-select input").forEach(input => {
        input.addEventListener("click", event => event.stopPropagation());
      });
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
      heading.textContent = `${review.customer_name} - ${review.rating}/5 · Product: ${review.product_id}`;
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
  const role = CURRENT_STAFF_PROFILE?.role;
  const canViewOrders = ["owner","manager","orders_staff","finance_staff"].includes(role);
  const ordersSection = document.getElementById("orders-section");
  if (ordersSection) ordersSection.hidden = !canViewOrders;
  const heading = document.querySelector(".section-heading h1");
  if (heading && role === "content_staff") heading.textContent = "Reviews";
  if (canViewOrders) await renderOrders();
  if (["owner","manager","content_staff"].includes(role)) await renderReviews();
  else { document.getElementById("reviews-section")?.setAttribute("hidden",""); document.getElementById("reviews-status").textContent="Your role does not include review moderation."; }
  if (!["owner","manager"].includes(CURRENT_STAFF_PROFILE?.role)) document.getElementById("restock-selected-btn")?.setAttribute("hidden","");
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
