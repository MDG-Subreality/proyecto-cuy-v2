import { store } from "./store.js";
import { subscribeAuth } from "./services/auth.js";
import {
  DEFAULT_AVATAR,
  ensureUserProfile,
  subscribeUserProfile
} from "./services/profile.js";
import { createRouter } from "./router.js";
import { renderLoginView } from "./ui/loginView.js";
import { renderProfileView } from "./ui/profileView.js";
import { showToast } from "./ui/toast.js";

let unsubscribeProfile = null;

function renderTopbar() {
  const topbar = document.getElementById("topbar");
  if (!topbar) return;

  const { user, profile, activeRoute } = store.getState();
  topbar.innerHTML = "";

  const brand = document.createElement("strong");
  brand.textContent = "Proyecto Cuy v2";
  topbar.appendChild(brand);

  if (!user) return;

  const nav = document.createElement("nav");
  nav.style.display = "flex";
  nav.style.alignItems = "center";
  nav.style.gap = "0.5rem";

  const links = [
    { key: "dashboard", label: "Materias", href: "#/dashboard" },
    { key: "friends", label: "Amigos", href: "#/friends" },
    { key: "profile", label: "Perfil", href: "#/profile" }
  ];

  if (user.role === "admin") {
    links.push({ key: "admin", label: "Admin", href: "#/admin" });
  }

  links.forEach((item) => {
    const a = document.createElement("a");
    a.href = item.href;
    a.className = "btn";
    a.textContent = item.label;
    if (activeRoute === item.key) {
      a.classList.add("btn-primary");
    }
    nav.appendChild(a);
  });

  if (profile) {
    const userBadge = document.createElement("div");
    userBadge.className = "topbar-user";

    const img = document.createElement("img");
    img.className = "topbar-avatar";
    img.src = profile.avatarUrl || DEFAULT_AVATAR;
    img.alt = profile.displayName || "Avatar";

    const nameSpan = document.createElement("span");
    nameSpan.style.fontSize = "0.9rem";
    nameSpan.textContent = profile.displayName || "";

    userBadge.append(img, nameSpan);
    nav.appendChild(userBadge);
  }

  topbar.appendChild(nav);
}

const router = createRouter({
  routes: {
    login: renderLoginView,
    profile: renderProfileView,
    dashboard(container) {
      const card = document.createElement("div");
      card.className = "card";
      card.innerHTML = `
        <h2>Panel de materias y límites</h2>
        <p style="color: var(--text-secondary);">Listo para construir el CRUD de materias, tareas y límites bloqueados.</p>
      `;
      container.appendChild(card);
    },
    friends(container) {
      const card = document.createElement("div");
      card.className = "card";
      card.innerHTML = `
        <h2>Amigos y comparativa</h2>
        <p style="color: var(--text-secondary);">Listo para conectar solicitudes por código de amigo y comparación de avances.</p>
      `;
      container.appendChild(card);
    },
    admin(container) {
      const card = document.createElement("div");
      card.className = "card";
      card.innerHTML = `
        <h2>Panel de administración</h2>
        <p style="color: var(--text-secondary);">Solo visible para cuentas con rol admin.</p>
      `;
      container.appendChild(card);
    }
  },
  onAfterRender: renderTopbar
});

subscribeAuth(async (firebaseUser) => {
  if (unsubscribeProfile) {
    unsubscribeProfile();
    unsubscribeProfile = null;
  }

  if (!firebaseUser) {
    store.setState({ user: null, profile: null });
    router.render();
    return;
  }

  try {
    const { publicData, privateData } = await ensureUserProfile(firebaseUser);
    store.setState({
      user: {
        uid: firebaseUser.uid,
        email: firebaseUser.email,
        role: privateData?.role || "student"
      },
      profile: publicData
    });

    unsubscribeProfile = subscribeUserProfile(firebaseUser.uid, ({ publicData: pub, privateData: priv }) => {
      const current = store.getState();
      store.setState({
        user: current.user
          ? { ...current.user, role: priv?.role || current.user.role }
          : null,
        profile: pub || current.profile
      });
      if (store.getState().activeRoute === "profile") {
        router.render();
      }
    });

    if (!window.location.hash || window.location.hash === "#/" || window.location.hash === "#/login") {
      window.location.hash = "#/dashboard";
    }
    router.render();
  } catch (err) {
    console.error("[Proyecto Cuy] Error cargando perfil de usuario:", err);
    showToast(err?.message || "No se pudo cargar tu perfil desde la base de datos.", "danger");
    store.setState({
      user: {
        uid: firebaseUser.uid,
        email: firebaseUser.email,
        role: "student"
      },
      profile: null
    });
    router.render();
  }
});

store.subscribe(() => {
  renderTopbar();
});
