import { store } from "./store.js";
import { subscribeAuth } from "./services/auth.js";
import {
  DEFAULT_AVATAR,
  ensureUserProfile,
  subscribeUserProfile,
  applyStudentTheme
} from "./services/profile.js";
import { subscribeStudyData } from "./services/study.js";
import { subscribeFriendsData } from "./services/friends.js";
import { createRouter } from "./router.js";
import { renderLoginView } from "./ui/loginView.js";
import { renderProfileView } from "./ui/profileView.js";
import { renderDashboardView } from "./ui/dashboardView.js";
import { renderFriendsView } from "./ui/friendsView.js";
import { renderAdminView } from "./ui/adminView.js";
import { showToast } from "./ui/toast.js";

let unsubscribeProfile = null;
let unsubscribeStudy = null;
let unsubscribeFriends = null;
let knownRequestUids = null;

function playFriendRequestChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.23);
    setTimeout(() => ctx.close().catch(() => {}), 300);
  } catch {
    // Ignorar si el navegador bloquea audio sin gesto previo
  }
}

function renderTopbar() {
  const topbar = document.getElementById("topbar");
  if (!topbar) return;

  const { user, profile, activeRoute, incomingRequests = [] } = store.getState();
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
    { key: "friends", label: "Amigos", href: "#/friends" }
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
    if (item.key === "friends" && incomingRequests.length > 0) {
      const badge = document.createElement("span");
      badge.className = "nav-req-badge";
      badge.textContent = String(incomingRequests.length);
      a.appendChild(badge);
    }
    nav.appendChild(a);
  });

  const profileLink = document.createElement("a");
  profileLink.href = "#/profile";
  profileLink.className = `btn topbar-profile-btn ${activeRoute === "profile" ? "btn-primary" : ""}`;
  profileLink.title = "Abrir mi perfil y configuración";

  const avatarImg = document.createElement("img");
  avatarImg.className = "topbar-avatar";
  avatarImg.src = profile?.avatarUrl || DEFAULT_AVATAR;
  avatarImg.alt = profile?.displayName || "Perfil";

  const nameSpan = document.createElement("span");
  nameSpan.className = "topbar-profile-name";
  nameSpan.textContent =
    profile?.displayName || (user.email ? user.email.split("@")[0] : "Mi cuenta");

  profileLink.append(avatarImg, nameSpan);
  nav.appendChild(profileLink);

  topbar.appendChild(nav);
}

const router = createRouter({
  routes: {
    login: renderLoginView,
    profile: renderProfileView,
    dashboard: renderDashboardView,
    friends: renderFriendsView,
    admin: renderAdminView
  },
  onAfterRender: renderTopbar
});

subscribeAuth(async (firebaseUser) => {
  if (unsubscribeProfile) {
    unsubscribeProfile();
    unsubscribeProfile = null;
  }
  if (unsubscribeStudy) {
    unsubscribeStudy();
    unsubscribeStudy = null;
  }
  if (unsubscribeFriends) {
    unsubscribeFriends();
    unsubscribeFriends = null;
  }

  knownRequestUids = null;

  if (!firebaseUser) {
    applyStudentTheme(null);
    store.setState({
      user: null,
      profile: null,
      subjects: [],
      tasks: [],
      friends: [],
      incomingRequests: [],
      selectedSubjectId: null
    });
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
    applyStudentTheme(publicData?.theme || null);

    unsubscribeProfile = subscribeUserProfile(firebaseUser.uid, ({ publicData: pub, privateData: priv }) => {
      const current = store.getState();
      const nextPub = pub || current.profile;
      const isEditingProfileTheme = document.body.dataset.editingTheme === "1";
      if (!isEditingProfileTheme) {
        applyStudentTheme(nextPub?.theme || null);
      }
      store.setState({
        user: current.user
          ? { ...current.user, role: priv?.role || current.user.role }
          : null,
        profile: nextPub
      });
      if (
        !isEditingProfileTheme &&
        (store.getState().activeRoute === "profile" || store.getState().activeRoute === "friends")
      ) {
        router.render();
      }
    });

    unsubscribeStudy = subscribeStudyData(firebaseUser.uid, ({ subjects, tasks }) => {
      const current = store.getState();
      const nextSelected =
        current.selectedSubjectId && subjects.some((s) => s.id === current.selectedSubjectId)
          ? current.selectedSubjectId
          : subjects[0]?.id || null;

      store.setState({
        subjects,
        tasks,
        selectedSubjectId: nextSelected
      });

      if (store.getState().activeRoute === "dashboard") {
        router.render();
      } else if (store.getState().activeRoute === "friends") {
        router.render();
      }
    });

    unsubscribeFriends = subscribeFriendsData(firebaseUser.uid, ({ friends, incomingRequests }) => {
      const currentUids = new Set((incomingRequests || []).map((r) => r.fromUid));
      if (knownRequestUids === null) {
        knownRequestUids = currentUids;
      } else {
        const brandNew = (incomingRequests || []).filter((r) => !knownRequestUids.has(r.fromUid));
        brandNew.forEach((req) => {
          const senderName = req.sender?.displayName || "Un estudiante";
          const senderCode = req.sender?.friendCode ? ` (${req.sender.friendCode})` : "";
          showToast(`Nueva solicitud de amistad de ${senderName}${senderCode}`, "info");
          playFriendRequestChime();
        });
        knownRequestUids = currentUids;
      }

      store.setState({
        friends,
        incomingRequests
      });
      renderTopbar();
      if (store.getState().activeRoute === "friends") {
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

let lastRoute = store.getState().activeRoute;
store.subscribe(() => {
  const nextRoute = store.getState().activeRoute;
  if (lastRoute === "dashboard" && nextRoute !== "dashboard") {
    const vc = document.getElementById("view-container");
    if (vc) vc.innerHTML = "";
  }
  lastRoute = nextRoute;
  renderTopbar();
});
