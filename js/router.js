import { store } from "./store.js";

export function createRouter({ routes, onAfterRender }) {
  function resolveRoute() {
    const hash = window.location.hash.replace(/^#\/?/, "") || "login";
    const { user } = store.getState();

    if (!user && hash !== "login") {
      window.location.hash = "#/login";
      return "login";
    }
    if (user && hash === "login") {
      window.location.hash = "#/dashboard";
      return "dashboard";
    }
    if (hash === "admin" && user?.role !== "admin") {
      window.location.hash = "#/dashboard";
      return "dashboard";
    }
    return routes[hash] ? hash : "dashboard";
  }

  function render() {
    const routeName = resolveRoute();
    store.setState({ activeRoute: routeName });

    const appEl = document.getElementById("app");
    if (appEl) {
      appEl.classList.toggle("is-admin-mode", routeName === "admin");
    }

    const container = document.getElementById("view-container");
    if (!container) return;

    container.innerHTML = "";
    const viewFn = routes[routeName];
    if (typeof viewFn === "function") {
      viewFn(container);
    }
    if (typeof onAfterRender === "function") {
      onAfterRender(routeName);
    }
  }

  window.addEventListener("hashchange", render);
  return { render };
}