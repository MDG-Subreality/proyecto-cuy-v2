import { store } from "../store.js";
import { DEFAULT_AVATAR } from "../services/profile.js";
import { computeProgressStats } from "../services/study.js";
import {
  sendFriendRequest,
  acceptFriendRequest,
  rejectFriendRequest,
  removeFriend
} from "../services/friends.js";
import { showToast } from "./toast.js";

export function renderFriendsView(container) {
  const {
    user,
    profile,
    tasks = [],
    friends = [],
    incomingRequests = []
  } = store.getState();

  if (!user) return;

  const myStats = profile?.stats || computeProgressStats(tasks);
  const myName = profile?.displayName || "Tú";
  const myAvatar = profile?.avatarUrl || DEFAULT_AVATAR;

  const page = document.createElement("div");
  page.className = "study-layout";

  // Tarjeta superior: Agregar amigo por código + tu código rápido
  const addCard = document.createElement("section");
  addCard.className = "card form-stack";

  const addTop = document.createElement("div");
  addTop.className = "section-header";
  addTop.innerHTML = `
    <div>
      <h2 style="margin: 0 0 0.2rem;">Amigos y comparativa</h2>
      <p class="field-label" style="margin: 0;">
        Tu código: <span class="code-pill">${profile?.friendCode || "Sin código"}</span>
      </p>
    </div>
  `;

  const form = document.createElement("form");
  form.className = "friend-add-form";

  const codeInput = document.createElement("input");
  codeInput.className = "input";
  codeInput.type = "text";
  codeInput.required = true;
  codeInput.maxLength = 24;
  codeInput.placeholder = "Código de amigo (ej. CUY-ABCD-1234)";

  const sendBtn = document.createElement("button");
  sendBtn.type = "submit";
  sendBtn.className = "btn btn-primary";
  sendBtn.textContent = "Enviar solicitud";

  form.append(codeInput, sendBtn);
  form.onsubmit = async (e) => {
    e.preventDefault();
    sendBtn.disabled = true;
    try {
      const target = await sendFriendRequest(user.uid, codeInput.value);
      codeInput.value = "";
      showToast(`Solicitud enviada a ${target.displayName}`, "success");
    } catch (err) {
      console.error("[Proyecto Cuy] Error enviando solicitud:", err);
      showToast(err?.message || "No se pudo enviar la solicitud", "danger");
    } finally {
      sendBtn.disabled = false;
    }
  };

  addCard.append(addTop, form);
  page.appendChild(addCard);

  // Solicitudes entrantes pendientes
  if (incomingRequests.length > 0) {
    const reqCard = document.createElement("section");
    reqCard.className = "card form-stack";
    reqCard.innerHTML = `<h3 style="margin: 0;">Solicitudes pendientes (${incomingRequests.length})</h3>`;

    const reqList = document.createElement("div");
    reqList.className = "item-list";

    incomingRequests.forEach((req) => {
      const sender = req.sender || {};
      const row = document.createElement("div");
      row.className = "friend-row";

      const who = document.createElement("div");
      who.className = "friend-identity";

      const img = document.createElement("img");
      img.className = "topbar-avatar";
      img.src = sender.avatarUrl || DEFAULT_AVATAR;
      img.alt = sender.displayName || "Avatar";

      const meta = document.createElement("div");
      meta.innerHTML = `
        <strong>${sender.displayName || "Estudiante"}</strong>
        <div class="field-label">${sender.friendCode || ""}</div>
      `;

      who.append(img, meta);

      const btns = document.createElement("div");
      btns.className = "row-actions";

      const acceptBtn = document.createElement("button");
      acceptBtn.type = "button";
      acceptBtn.className = "btn btn-sm btn-primary";
      acceptBtn.textContent = "Aceptar";
      acceptBtn.onclick = async () => {
        acceptBtn.disabled = true;
        rejectBtn.disabled = true;
        try {
          await acceptFriendRequest(user.uid, req.fromUid);
          showToast(`Ahora eres amigo de ${sender.displayName || "este estudiante"}`, "success");
        } catch (err) {
          console.error("[Proyecto Cuy] Error aceptando solicitud:", err);
          showToast(err?.message || "No se pudo aceptar la solicitud", "danger");
          acceptBtn.disabled = false;
          rejectBtn.disabled = false;
        }
      };

      const rejectBtn = document.createElement("button");
      rejectBtn.type = "button";
      rejectBtn.className = "btn btn-sm";
      rejectBtn.textContent = "Rechazar";
      rejectBtn.onclick = async () => {
        acceptBtn.disabled = true;
        rejectBtn.disabled = true;
        try {
          await rejectFriendRequest(user.uid, req.fromUid);
          showToast("Solicitud rechazada", "info");
        } catch (err) {
          console.error("[Proyecto Cuy] Error rechazando solicitud:", err);
          showToast(err?.message || "No se pudo rechazar la solicitud", "danger");
          acceptBtn.disabled = false;
          rejectBtn.disabled = false;
        }
      };

      btns.append(acceptBtn, rejectBtn);
      row.append(who, btns);
      reqList.appendChild(row);
    });

    reqCard.appendChild(reqList);
    page.appendChild(reqCard);
  }

  // Comparativa de avances (Tú vs Amigos)
  const compCard = document.createElement("section");
  compCard.className = "card form-stack";
  compCard.innerHTML = `<h3 style="margin: 0;">Comparativa de avances (${friends.length} amigo(s))</h3>`;

  const compList = document.createElement("div");
  compList.className = "item-list";

  // Fila propia como referencia directa
  const selfPct = Number(myStats.globalPercent) || 0;
  const selfDone = Number(myStats.completedTasks) || 0;
  const selfTotal = Number(myStats.totalTasks) || 0;

  const selfRow = document.createElement("div");
  selfRow.className = "friend-compare-row is-self";
  selfRow.innerHTML = `
    <div class="friend-compare-top">
      <div class="friend-identity">
        <img class="topbar-avatar" src="${myAvatar}" alt="${myName}" />
        <div>
          <strong>${myName} (Tú)</strong>
          <div class="field-label">${selfDone}/${selfTotal} tareas completadas</div>
        </div>
      </div>
      <span class="percent-badge">${selfPct}%</span>
    </div>
    <div class="progress-track">
      <div class="progress-fill" style="width: ${selfPct}%;"></div>
    </div>
  `;
  compList.appendChild(selfRow);

  if (friends.length === 0) {
    const emptyMsg = document.createElement("p");
    emptyMsg.className = "field-label";
    emptyMsg.textContent = "Aún no tienes amigos agregados. Comparte tu código o envía uno arriba.";
    compList.appendChild(emptyMsg);
  } else {
    friends.forEach((friend) => {
      const fStats = friend.stats || {};
      const fPct = Number(fStats.globalPercent) || 0;
      const fDone = Number(fStats.completedTasks) || 0;
      const fTotal = Number(fStats.totalTasks) || 0;
      const diff = selfPct - fPct;
      const diffText =
        diff > 0
          ? `+${diff}% por delante de ${friend.displayName}`
          : diff < 0
          ? `${Math.abs(diff)}% detrás de ${friend.displayName}`
          : "Empatados en avance";

      const row = document.createElement("div");
      row.className = "friend-compare-row";

      const top = document.createElement("div");
      top.className = "friend-compare-top";

      const identity = document.createElement("div");
      identity.className = "friend-identity";

      const img = document.createElement("img");
      img.className = "topbar-avatar";
      img.src = friend.avatarUrl || DEFAULT_AVATAR;
      img.alt = friend.displayName || "Amigo";

      const info = document.createElement("div");
      info.innerHTML = `
        <strong>${friend.displayName || "Estudiante"}</strong>
        <div class="field-label">${fDone}/${fTotal} tareas · ${diffText}</div>
      `;

      identity.append(img, info);

      const rightControls = document.createElement("div");
      rightControls.className = "row-actions";

      const pctBadge = document.createElement("span");
      pctBadge.className = "percent-badge";
      pctBadge.textContent = `${fPct}%`;

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn btn-sm";
      delBtn.textContent = "Quitar";
      delBtn.onclick = async () => {
        if (!window.confirm(`¿Quitar a ${friend.displayName} de tu lista de amigos?`)) return;
        delBtn.disabled = true;
        try {
          await removeFriend(user.uid, friend.uid);
          showToast("Amigo eliminado de tu lista", "info");
        } catch (err) {
          console.error("[Proyecto Cuy] Error quitando amigo:", err);
          showToast(err?.message || "No se pudo quitar amigo", "danger");
          delBtn.disabled = false;
        }
      };

      rightControls.append(pctBadge, delBtn);
      top.append(identity, rightControls);

      const bar = document.createElement("div");
      bar.className = "progress-track";
      bar.innerHTML = `<div class="progress-fill" style="width: ${fPct}%;"></div>`;

      row.append(top, bar);
      compList.appendChild(row);
    });
  }

  compCard.appendChild(compList);
  page.appendChild(compCard);
  container.appendChild(page);
}
