const menuToggle = document.querySelector(".menu-toggle");
const nav = document.querySelector(".nav");

document.querySelectorAll(".logo-image").forEach((image) => {
  image.src = "https://haneehah-enterprises.vercel.app/assets/haneehah-logo-transparent.png";
});

if (menuToggle && nav) {
  menuToggle.addEventListener("click", () => {
    const open = nav.classList.toggle("open");
    menuToggle.setAttribute("aria-expanded", open);
    if (open) nav.querySelector("a")?.focus();
  });

  document.querySelectorAll(".nav a").forEach(link => {
    link.addEventListener("click", () => nav.classList.remove("open"));
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && nav.classList.contains("open")) {
      nav.classList.remove("open");
      menuToggle.setAttribute("aria-expanded", "false");
      menuToggle.focus();
    }
  });
}

const yearEl = document.getElementById("year");
if (yearEl) yearEl.textContent = new Date().getFullYear();
