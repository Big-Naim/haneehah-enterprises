const OWNER_USER_ID = "5f20ebe5-3441-4a5d-98d2-40490303221c";

async function isOwner() {
  if (!supabaseClient) return false;
  const { data } = await supabaseClient.auth.getSession();
  return data.session?.user?.id === OWNER_USER_ID;
}

async function openDashboard() {
  document.getElementById("login-screen").hidden = true;
  document.getElementById("dashboard").hidden = false;
  const status = document.getElementById("pages-status");
  try {
    const pages = await loadCommercePages();
    const values = Object.fromEntries(pages.map((page) => [page.slug, page.content]));
    document.getElementById("privacy-content").value = values.privacy || "";
    document.getElementById("returns-content").value = values.returns || "";
    document.getElementById("terms-content").value = values.terms || "";
  } catch (error) {
    status.hidden = false;
    status.textContent = error.message;
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  if (await isOwner()) {
    await openDashboard();
  }

  document.getElementById("login-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const errorElement = document.getElementById("login-error");
    const result = await supabaseClient.auth.signInWithPassword({
      email: window.SUPABASE_CONFIG.adminEmail,
      password: document.getElementById("admin-password").value
    });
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

  document.getElementById("pages-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const status = document.getElementById("pages-status");
    const button = document.getElementById("save-pages");
    button.disabled = true;
    button.textContent = "Saving...";
    try {
      await saveCommercePage({ slug: "privacy", title: "Privacy Policy", content: document.getElementById("privacy-content").value.trim() });
      await saveCommercePage({ slug: "returns", title: "Returns & Refunds", content: document.getElementById("returns-content").value.trim() });
      await saveCommercePage({ slug: "terms", title: "Terms & Conditions", content: document.getElementById("terms-content").value.trim() });
      status.hidden = false;
      status.textContent = "Policies saved.";
    } catch (error) {
      status.hidden = false;
      status.textContent = error.message;
    } finally {
      button.disabled = false;
      button.textContent = "Save Policies";
    }
  });
});
