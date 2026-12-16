import { store } from "../store.js";
import { DEFAULT_AVATAR } from "../services/profile.js";
import {
  subscribeAllUsersForAdmin,
  setUserRole,
  resetUserStats,
  deleteUserStudyData,
  deleteUserAccountRecords
} from "../services/admin.js";
import { showToast } from "./toast.js";

export function renderAdminView(container) {
  const { user } = store.getState();
  if (!user || user.role !== "admin") {
    const card = document.createElement("div");
    card.className = "card";
    card.innerHTML = `
      <h2 style="margin: 0 0 0.35rem;">Acceso restringido</h2>
      <p class="field-label" style="margin: 0;">Esta sección solo está disponible para cuentas con rol admin.</p>
    `;
    container.appendChild(card);
    return;
  }

  let usersList = [];
  let searchQuery = "";
  let roleFilter = "all";

  const page = document.createElement("div");
  page.className = "study-layout";

  // Resumen global del sistema
  const metricsCard = document.createElement("section");
  metricsCard.className = "card form-stack";

  const headerRow = document.createElement("div");
  headerRow.className = "section-header";
  headerRow.innerHTML = `
    <div>
      <h2 style="margin: 0 0 0.2rem;">Panel de administración</h2>
      <p class="field-label" style="margin: 0;">Gestión de cuentas, roles y datos académicos en Realtime Database.</p>
    </div>
  `;

  const kpiGrid = document.createElement("div");
  kpiGrid.className = "admin-kpi-grid";
  metricsCard.append(headerRow, kpiGrid);
  page.appendChild(metricsCard);

  // Filtros y búsqueda
  const filterCard = document.createElement("section");
  filterCard.className = "card form-stack";

  const filterBar = document.createElement("div");
  filterBar.className = "admin-filter-bar";

  const searchInput = document.createElement("input");
  searchInput.className = "input";
  searchInput.type = "search";
  searchInput.placeholder = "Buscar por nombre, correo o código (ej. CUY-...)";
  searchInput.oninput = () => {
    searchQuery = searchInput.value.trim().toLowerCase();
    renderUsersTable();
  };

  const roleSelect = document.createElement("select");
  roleSelect.className = "input";
  roleSelect.style.maxWidth = "180px";
  roleSelect.innerHTML = `
    <option value="all">Todos los roles</option>
    <option value="student">Estudiantes</option>
    <option value="admin">Administradores</option>
  `;
  roleSelect.onchange = () => {
    roleFilter = roleSelect.value;
    renderUsersTable();
  };

  filterBar.append(searchInput, roleSelect);
  filterCard.appendChild(filterBar);

  const usersContainer = document.createElement("div");
  usersContainer.className = "item-list";
  filterCard.appendChild(usersContainer);

  page.appendChild(filterCard);
  container.appendChild(page);

  function renderKpis() {
    const totalUsers = usersList.length;
    const totalAdmins = usersList.filter((u) => u.role === "admin").length;
    const totalTasksAll = usersList.reduce((acc, u) => acc + (u.stats?.totalTasks || 0), 0);
    const totalDoneAll = usersList.reduce((acc, u) => acc + (u.stats?.completedTasks || 0), 0);
    const avgPercent =
      totalUsers > 0
        ? Math.round(
            usersList.reduce((acc, u) => acc + (u.stats?.globalPercent || 0), 0) / totalUsers
          )
        : 0;

    kpiGrid.innerHTML = `
      <div class="admin-kpi">
        <span class="field-label">Usuarios</span>
        <strong class="percent-badge">${totalUsers}</strong>
      </div>
      <div class="admin-kpi">
        <span class="field-label">Admins</span>
        <strong class="percent-badge">${totalAdmins}</strong>
      </div>
      <div class="admin-kpi">
        <span class="field-label">Tareas (hechas/total)</span>
        <strong class="percent-badge">${totalDoneAll}/${totalTasksAll}</strong>
      </div>
      <div class="admin-kpi">
        <span class="field-label">Promedio avance</span>
        <strong class="percent-badge">${avgPercent}%</strong>
      </div>
    `;
  }

  function renderUsersTable() {
    usersContainer.innerHTML = "";

    const filtered = usersList.filter((u) => {
      if (roleFilter !== "all" && u.role !== roleFilter) return false;
      if (!searchQuery) return true;
      const haystack = `${u.displayName} ${u.email} ${u.friendCode} ${u.uid}`.toLowerCase();
      return haystack.includes(searchQuery);
    });

    if (filtered.length === 0) {
      const empty = document.createElement("p");
      empty.className = "field-label";
      empty.textContent = "No hay usuarios que coincidan con el filtro.";
      usersContainer.appendChild(empty);
      return;
    }

    filtered.forEach((target) => {
      const isSelf = target.uid === user.uid;

      const row = document.createElement("div");
      row.className = "admin-user-row";

      const left = document.createElement("div");
      left.className = "friend-identity";

      const avatar = document.createElement("img");
      avatar.className = "topbar-avatar";
      avatar.src = target.avatarUrl || DEFAULT_AVATAR;
      avatar.alt = target.displayName;

      const info = document.createElement("div");
      info.innerHTML = `
        <div style="display:flex; align-items:center; gap:0.45rem; flex-wrap:wrap;">
          <strong>${target.displayName}</strong>
          <span class="role-badge ${target.role === "admin" ? "is-admin" : "is-student"}">${target.role}</span>
          ${isSelf ? '<span class="code-pill">Tú</span>' : ""}
        </div>
        <div class="field-label">${target.email || "Sin correo"} · <span class="code-pill">${target.friendCode || "N/A"}</span></div>
        <div class="field-label">Avance: ${target.stats.globalPercent}% (${target.stats.completedTasks}/${target.stats.totalTasks} tareas)</div>
      `;

      left.append(avatar, info);

      const controls = document.createElement("div");
      controls.className = "admin-user-actions";

      const rolePicker = document.createElement("select");
      rolePicker.className = "input";
      rolePicker.style.width = "120px";
      rolePicker.disabled = isSelf;
      rolePicker.innerHTML = `
        <option value="student" ${target.role === "student" ? "selected" : ""}>student</option>
        <option value="admin" ${target.role === "admin" ? "selected" : ""}>admin</option>
      `;
      rolePicker.onchange = async () => {
        rolePicker.disabled = true;
        try {
          await setUserRole(target.uid, rolePicker.value, user.uid);
          showToast(`Rol de ${target.displayName} actualizado a ${rolePicker.value}`, "success");
        } catch (err) {
          console.error("[Proyecto Cuy] Error actualizando rol:", err);
          showToast(err?.message || "No se pudo cambiar el rol", "danger");
          rolePicker.value = target.role;
        } finally {
          if (!isSelf) rolePicker.disabled = false;
        }
      };

      const resetStatsBtn = document.createElement("button");
      resetStatsBtn.type = "button";
      resetStatsBtn.className = "btn btn-sm";
      resetStatsBtn.textContent = "Reiniciar %";
      resetStatsBtn.onclick = async () => {
        if (!window.confirm(`¿Reiniciar estadísticas públicas de "${target.displayName}" a 0%?`)) return;
        resetStatsBtn.disabled = true;
        try {
          await resetUserStats(target.uid);
          showToast("Estadísticas reiniciadas", "info");
        } catch (err) {
          console.error("[Proyecto Cuy] Error reiniciando estadísticas:", err);
          showToast(err?.message || "No se pudo reiniciar", "danger");
        } finally {
          resetStatsBtn.disabled = false;
        }
      };

      const wipeStudyBtn = document.createElement("button");
      wipeStudyBtn.type = "button";
      wipeStudyBtn.className = "btn btn-sm";
      wipeStudyBtn.textContent = "Borrar materias/tareas";
      wipeStudyBtn.onclick = async () => {
        if (!window.confirm(`¿Borrar todas las materias y tareas de "${target.displayName}"?`)) return;
        wipeStudyBtn.disabled = true;
        try {
          await deleteUserStudyData(target.uid);
          showToast("Materias y tareas eliminadas", "info");
        } catch (err) {
          console.error("[Proyecto Cuy] Error borrando materias/tareas:", err);
          showToast(err?.message || "No se pudo borrar datos académicos", "danger");
        } finally {
          wipeStudyBtn.disabled = false;
        }
      };

      const delUserBtn = document.createElement("button");
      delUserBtn.type = "button";
      delUserBtn.className = "btn btn-sm btn-danger";
      delUserBtn.textContent = "Eliminar registro";
      delUserBtn.disabled = isSelf;
      delUserBtn.onclick = async () => {
        if (!window.confirm(`¿Eliminar registro y datos en base de datos de "${target.displayName}"?`)) return;
        delUserBtn.disabled = true;
        try {
          await deleteUserAccountRecords(target.uid, user.uid);
          showToast("Registro de usuario eliminado de la base de datos", "warning");
        } catch (err) {
          console.error("[Proyecto Cuy] Error eliminando registro:", err);
          showToast(err?.message || "No se pudo eliminar registro", "danger");
          if (!isSelf) delUserBtn.disabled = false;
        }
      };

      controls.append(rolePicker, resetStatsBtn, wipeStudyBtn, delUserBtn);
      row.append(left, controls);
      usersContainer.appendChild(row);
    });
  }

  const unsub = subscribeAllUsersForAdmin((list) => {
    usersList = list;
    renderKpis();
    renderUsersTable();
  });

  // Limpiar suscripción al cambiar de ruta
  const stopOnRouteChange = store.subscribe(() => {
    if (store.getState().activeRoute !== "admin") {
      unsub();
      stopOnRouteChange();
    }
  });
}
