const API_URL = "https://inkspace-backend-epy5.onrender.com/api";
const AUTH_URL = `${API_URL}/auth`;
const BLOG_URL = `${API_URL}/blogs`;

const DEFAULT_IMAGE =
  "https://images.unsplash.com/photo-1455390582262-044cdead277a?auto=format&fit=crop&w=900&q=85";

let currentPage = "home";
let authMode = "login";
let editingBlogId = null;
let blogs = [];

// ================= HELPERS =================

const $ = (id) => document.getElementById(id);

function getToken() {
  return localStorage.getItem("token");
}

function getUser() {
  try {
    return JSON.parse(localStorage.getItem("user"));
  } catch {
    return null;
  }
}

function isLoggedIn() {
  return Boolean(getToken());
}

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function showToast(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.classList.add("show");

  setTimeout(() => toast.classList.remove("show"), 2800);
}

function showMessage(id, message, success = false) {
  const element = $(id);
  element.textContent = message;
  element.style.color = success ? "#16834a" : "#d43d52";
}

function formatDate(date) {
  if (!date) return "";
  return new Date(date).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}

// ================= API REQUEST =================

async function apiRequest(url, options = {}) {
  const headers = {
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...(options.headers || {})
  };

  if (getToken()) {
    headers.Authorization = `Bearer ${getToken()}`;
  }

  const response = await fetch(url, {
    ...options,
    headers
  });

  let data;

  try {
    data = await response.json();
  } catch {
    throw new Error("Invalid server response");
  }

  if (!response.ok || data.success === false) {
    throw new Error(data.message || "Something went wrong");
  }

  return data;
}

// ================= HEADER =================

function updateHeader() {
  const user = getUser();

  $("loginBtn").classList.toggle("hidden", isLoggedIn());
  $("registerBtn").classList.toggle("hidden", isLoggedIn());
  $("userArea").classList.toggle("hidden", !isLoggedIn());
  $("myBlogsLink").classList.toggle("hidden", !isLoggedIn());

  $("userName").textContent = user?.name || "";

  $("createBlogBtn").classList.toggle(
    "hidden",
    !isLoggedIn()
  );
}

// ================= MODALS =================

function openModal(id) {
  $(id).classList.remove("hidden");
}

function closeModal(id) {
  $(id).classList.add("hidden");
}

document.querySelectorAll("[data-close]").forEach((button) => {
  button.addEventListener("click", () => {
    closeModal(button.dataset.close);
  });
});

document.querySelectorAll(".modal").forEach((modal) => {
  modal.addEventListener("click", (event) => {
    if (event.target === modal) {
      modal.classList.add("hidden");
    }
  });
});

// ================= AUTHENTICATION =================

function openAuth(mode = "login") {
  authMode = mode;

  $("authForm").reset();
  showMessage("authMessage", "");

  $("authTitle").textContent =
    mode === "login" ? "Login" : "Create Account";

  $("authSubtitle").textContent =
    mode === "login"
      ? "Continue your writing journey."
      : "Join InkSpace and share your stories.";

  $("authSubmit").textContent =
    mode === "login" ? "Login" : "Register";

  $("nameGroup").classList.toggle(
    "hidden",
    mode === "login"
  );

  $("authName").required = mode === "register";

  $("switchText").innerHTML =
    mode === "login"
      ? `Don't have an account? <a href="#" id="switchAuth">Register</a>`
      : `Already have an account? <a href="#" id="switchAuth">Login</a>`;

  $("switchAuth").addEventListener("click", (event) => {
    event.preventDefault();
    openAuth(authMode === "login" ? "register" : "login");
  });

  openModal("authModal");
}

$("loginBtn").addEventListener("click", () => openAuth("login"));
$("registerBtn").addEventListener("click", () => openAuth("register"));

$("authForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  const name = $("authName").value.trim();
  const email = $("authEmail").value.trim().toLowerCase();
  const password = $("authPassword").value;

  const endpoint =
    authMode === "login" ? "/login" : "/register";

  const body =
    authMode === "login"
      ? { email, password }
      : { name, email, password };

  $("authSubmit").disabled = true;
  $("authSubmit").textContent = "Please wait...";

  try {
    const data = await apiRequest(`${AUTH_URL}${endpoint}`, {
      method: "POST",
      body: JSON.stringify(body)
    });

    if (authMode === "register") {
      showMessage(
        "authMessage",
        "Registration successful! Please login.",
        true
      );

      $("authForm").reset();

      setTimeout(() => openAuth("login"), 1000);
      return;
    }

    if (!data.token) {
      throw new Error("Login token was not received");
    }

    localStorage.setItem("token", data.token);
    localStorage.setItem("user", JSON.stringify(data.user));

    closeModal("authModal");
    updateHeader();

    showToast("Login successful!");

    await loadBlogs();

  } catch (error) {
    showMessage("authMessage", error.message);
  } finally {
    $("authSubmit").disabled = false;
    $("authSubmit").textContent =
      authMode === "login" ? "Login" : "Register";
  }
});

// ================= LOGOUT =================

$("logoutBtn").addEventListener("click", () => {
  localStorage.removeItem("token");
  localStorage.removeItem("user");

  updateHeader();
  showPage("home");

  showToast("Logged out successfully!");
});

// ================= PAGE NAVIGATION =================

async function showPage(page) {
  if (page === "myblogs" && !isLoggedIn()) {
    openAuth("login");
    return;
  }

  currentPage = page;

  $("hero").classList.toggle("hidden", page !== "home");
  document.querySelector(".features").classList.toggle(
    "hidden",
    page !== "home"
  );

  $("sectionTitle").textContent =
    page === "myblogs"
      ? "My Blogs"
      : page === "blogs"
        ? "Explore Blogs"
        : "Latest Stories";

  $("statusFilter").classList.toggle(
    "hidden",
    page !== "myblogs"
  );

  document.querySelectorAll(".nav-link").forEach((link) => {
    link.classList.toggle(
      "active",
      link.dataset.page === page
    );
  });

  $("statusFilter").value = "";

  await loadBlogs();
}

document.querySelectorAll(".nav-link").forEach((link) => {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    showPage(link.dataset.page);
  });
});

$("exploreBtn").addEventListener("click", () => showPage("blogs"));

$("writeHeroBtn").addEventListener("click", () => {
  if (!isLoggedIn()) {
    openAuth("login");
    return;
  }

  openBlogModal();
});

$("createBlogBtn").addEventListener("click", () => {
  openBlogModal();
});

// ================= LOAD BLOGS =================

async function loadBlogs() {
  $("blogContainer").innerHTML =
    `<div class="loading">Loading articles...</div>`;

  try {
    const endpoint =
      currentPage === "myblogs"
        ? `${BLOG_URL}/my`
        : BLOG_URL;

    const data = await apiRequest(endpoint);

    blogs = Array.isArray(data.blogs) ? data.blogs : [];

    renderBlogs();

  } catch (error) {
    $("blogContainer").innerHTML = `
      <div class="empty-state">
        ${escapeHTML(error.message)}
      </div>
    `;
  }
}

// ================= RENDER BLOGS =================

function renderBlogs() {
  const search = $("searchInput").value.toLowerCase().trim();
  const category = $("categoryFilter").value;
  const status = $("statusFilter").value;

  let filteredBlogs = blogs.filter((blog) => {
    const matchesSearch =
      (blog.title || "").toLowerCase().includes(search) ||
      (blog.description || "").toLowerCase().includes(search) ||
      (blog.content || "").toLowerCase().includes(search);

    const matchesCategory =
      !category || blog.category === category;

    const matchesStatus =
      !status || blog.status === status;

    return matchesSearch && matchesCategory && matchesStatus;
  });

  if (!filteredBlogs.length) {
    $("blogContainer").innerHTML = `
      <div class="empty-state">
        <h3>No blogs found</h3>
        <p>Try another search or create a new story.</p>
      </div>
    `;
    return;
  }

  $("blogContainer").innerHTML = filteredBlogs.map((blog) => {
    const image = escapeHTML(blog.image || DEFAULT_IMAGE);
    const title = escapeHTML(blog.title);
    const description = escapeHTML(blog.description);
    const category = escapeHTML(blog.category);
    const author = escapeHTML(blog.author || "Anonymous");
    const date = formatDate(blog.createdAt);

    const actions = currentPage === "myblogs"
      ? `
        <div class="card-actions">
          <button class="small-btn" data-action="edit" data-id="${escapeHTML(blog._id)}">Edit</button>
          <button class="small-btn delete" data-action="delete" data-id="${escapeHTML(blog._id)}">Delete</button>
        </div>
      `
      : "";

    return `
      <article class="blog-card">
        <img
          class="blog-cover"
          src="${image}"
          alt="${title}"
          onerror="this.src='${DEFAULT_IMAGE}'"
        >

        <div class="blog-card-body">
          <span class="blog-category">${category}</span>

          <h3>${title}</h3>

          <p>${description}</p>

          <div class="blog-meta">
            <span>${author}</span>
            <span>${date}</span>
          </div>

          <div class="card-actions">
            <button class="small-btn" data-action="view" data-id="${escapeHTML(blog._id)}">
              Read More
            </button>
            ${actions}
          </div>

          ${currentPage === "myblogs" ? `
            <span class="blog-category ${blog.status === "Draft" ? "status-draft" : ""}">
              ${escapeHTML(blog.status)}
            </span>
          ` : ""}
        </div>
      </article>
    `;
  }).join("");
}

$("searchInput").addEventListener("input", renderBlogs);
$("categoryFilter").addEventListener("change", renderBlogs);
$("statusFilter").addEventListener("change", renderBlogs);

// ================= BLOG DETAILS =================

function viewBlog(id) {
  const blog = blogs.find((item) => item._id === id);

  if (!blog) return;

  $("detailImage").src = blog.image || DEFAULT_IMAGE;
  $("detailCategory").textContent = blog.category || "";
  $("detailTitle").textContent = blog.title || "";
  $("detailMeta").textContent =
    `By ${blog.author || "Anonymous"} • ${formatDate(blog.createdAt)}`;

  $("detailDescription").textContent = blog.description || "";
  $("detailContent").textContent = blog.content || "";

  openModal("detailModal");
}

// ================= CREATE / EDIT BLOG =================

function openBlogModal(blog = null) {
  if (!isLoggedIn()) {
    openAuth("login");
    return;
  }

  editingBlogId = blog ? blog._id : null;

  $("blogForm").reset();
  showMessage("blogMessage", "");

  $("blogModalTitle").textContent =
    blog ? "Edit Your Story" : "Create a Story";

  $("saveBlogBtn").textContent =
    blog ? "Update Story" : "Publish Story";

  if (blog) {
    $("blogTitle").value = blog.title || "";
    $("blogDescription").value = blog.description || "";
    $("blogCategory").value = blog.category || "";
    $("blogImage").value = blog.image || "";
    $("blogContent").value = blog.content || "";
    $("blogStatus").value = blog.status || "Published";
  }

  openModal("blogModal");
}

function editBlog(id) {
  const blog = blogs.find((item) => item._id === id);
  if (blog) openBlogModal(blog);
}

$("blogForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  const body = {
    title: $("blogTitle").value.trim(),
    description: $("blogDescription").value.trim(),
    category: $("blogCategory").value,
    image: $("blogImage").value.trim(),
    content: $("blogContent").value.trim(),
    status: $("blogStatus").value
  };

  $("saveBlogBtn").disabled = true;
  $("saveBlogBtn").textContent = "Saving...";

  try {
    const url = editingBlogId
      ? `${BLOG_URL}/${editingBlogId}`
      : BLOG_URL;

    const method = editingBlogId ? "PUT" : "POST";

    const data = await apiRequest(url, {
      method,
      body: JSON.stringify(body)
    });

    closeModal("blogModal");

    showToast(
      data.message ||
      (editingBlogId ? "Blog updated!" : "Blog created!")
    );

    await loadBlogs();

  } catch (error) {
    showMessage("blogMessage", error.message);
  } finally {
    $("saveBlogBtn").disabled = false;
    $("saveBlogBtn").textContent =
      editingBlogId ? "Update Story" : "Publish Story";
  }
});

// ================= DELETE BLOG =================

async function deleteBlog(id) {
  const confirmed = confirm(
    "Are you sure you want to delete this blog?"
  );

  if (!confirmed) return;

  try {
    const data = await apiRequest(`${BLOG_URL}/${id}`, {
      method: "DELETE"
    });

    showToast(data.message || "Blog deleted successfully!");

    await loadBlogs();

  } catch (error) {
    showToast(error.message);
  }
}

// ================= CARD BUTTON EVENTS =================

$("blogContainer").addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");

  if (!button) return;

  const id = button.dataset.id;
  const action = button.dataset.action;

  if (action === "view") viewBlog(id);
  if (action === "edit") editBlog(id);
  if (action === "delete") deleteBlog(id);
});

// ================= INITIALIZE =================

async function initializeApp() {
  updateHeader();
  await showPage("home");
}

initializeApp();