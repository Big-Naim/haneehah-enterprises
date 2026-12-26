async function isOwner() {
  if (!supabaseClient) return false;
  const {data:{user},error}=await supabaseClient.auth.getUser();
  if(error||!user)return false;
  const {data:profile}=await supabaseClient.from("staff_profiles").select("role,is_active").eq("user_id",user.id).maybeSingle();
  return !!profile?.is_active && ["owner","manager","content_staff"].includes(profile.role);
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
      email: document.getElementById("admin-email").value.trim(),
      password: document.getElementById("admin-password").value
    });
    if (result.error || !(await isOwner())) {
      if (!result.error) await supabaseClient.auth.signOut({ scope: "local" });
      errorElement.hidden = false;
      errorElement.textContent = result.error?.message || "This account does not have policy-management access.";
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
