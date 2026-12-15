import { store } from "../store.js";
import { logoutUser, sendResetEmail } from "../services/auth.js";
import {
  DEFAULT_AVATAR,
  updatePublicProfile,
  compressImageToDataUrl
} from "../services/profile.js";
import { showToast } from "./toast.js";

export function renderProfileView(container) {
  const { user, profile } = store.getState();
  if (!user || !profile) return;

  const grid = document.createElement("div");
  grid.className = "profile-grid";

  // Columna izquierda: Avatar y código de amistad
  const leftCard = document.createElement("div");
  leftCard.className = "card form-stack";
  leftCard.style.alignItems = "center";
  leftCard.style.textAlign = "center";

  const avatarImg = document.createElement("img");
  avatarImg.className = "avatar-preview";
  avatarImg.alt = "Foto de perfil";
  avatarImg.src = profile.avatarUrl || DEFAULT_AVATAR;

  const fileInput = document.createElement("input");
  fileInput.type = "file";
  fileInput.accept = "image/*";
  fileInput.hidden = true;

  const changePhotoBtn = document.createElement("button");
  changePhotoBtn.type = "button";
  changePhotoBtn.className = "btn";
  changePhotoBtn.textContent = "Cambiar foto";
  changePhotoBtn.onclick = () => fileInput.click();

  fileInput.onchange = async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    changePhotoBtn.disabled = true;
    changePhotoBtn.textContent = "Optimizando...";

    try {
      const compressedDataUrl = await compressImageToDataUrl(file, 160, 0.72);
      await updatePublicProfile(user.uid, { avatarUrl: compressedDataUrl });
      avatarImg.src = compressedDataUrl;
      showToast("Foto de perfil actualizada", "success");
    } catch (err) {
      showToast(err.message || "Error al subir imagen", "danger");
    } finally {
      changePhotoBtn.disabled = false;
      changePhotoBtn.textContent = "Cambiar foto";
      fileInput.value = "";
    }
  };

  const codeLabel = document.createElement("div");
  codeLabel.className = "field-label";
  codeLabel.textContent = "Tu código para amigos:";

  const codeBtn = document.createElement("button");
  codeBtn.type = "button";
  codeBtn.className = "code-pill";
  codeBtn.title = "Haz clic para copiar";
  codeBtn.textContent = profile.friendCode || "Sin código";
  codeBtn.onclick = async () => {
    await navigator.clipboard?.writeText(codeBtn.textContent);
    showToast("Código copiado al portapapeles", "success");
  };

  leftCard.append(avatarImg, fileInput, changePhotoBtn, codeLabel, codeBtn);

  // Columna derecha: Datos de cuenta y seguridad
  const rightCard = document.createElement("div");
  rightCard.className = "card form-stack";

  const title = document.createElement("h2");
  title.style.margin = "0";
  title.textContent = "Datos del estudiante";

  const form = document.createElement("form");
  form.className = "form-stack";

  const nameGroup = document.createElement("div");
  nameGroup.className = "field-group";
  nameGroup.innerHTML = `<label class="field-label" for="prof-name">Nombre visible</label>`;
  const nameInput = document.createElement("input");
  nameInput.id = "prof-name";
  nameInput.className = "input";
  nameInput.type = "text";
  nameInput.required = true;
  nameInput.maxLength = 32;
  nameInput.value = profile.displayName || "";
  nameGroup.appendChild(nameInput);

  const emailGroup = document.createElement("div");
  emailGroup.className = "field-group";
  emailGroup.innerHTML = `<label class="field-label">Correo registrado</label>`;
  const emailReadonly = document.createElement("input");
  emailReadonly.className = "input";
  emailReadonly.type = "text";
  emailReadonly.disabled = true;
  emailReadonly.value = user.email || "";
  emailGroup.appendChild(emailReadonly);

  const saveBtn = document.createElement("button");
  saveBtn.type = "submit";
  saveBtn.className = "btn btn-primary";
  saveBtn.style.width = "fit-content";
  saveBtn.textContent = "Guardar cambios";

  form.onsubmit = async (e) => {
    e.preventDefault();
    const newName = nameInput.value.trim();
    if (!newName) return;
    saveBtn.disabled = true;
    try {
      await updatePublicProfile(user.uid, { displayName: newName });
      showToast("Perfil actualizado", "success");
    } catch {
      showToast("No se pudo guardar el nombre", "danger");
    } finally {
      saveBtn.disabled = false;
    }
  };

  form.append(nameGroup, emailGroup, saveBtn);

  const divider = document.createElement("hr");
  divider.style.borderColor = "var(--border-subtle)";
  divider.style.width = "100%";

  const actionsRow = document.createElement("div");
  actionsRow.style.display = "flex";
  actionsRow.style.flexWrap = "wrap";
  actionsRow.style.gap = "0.6rem";

  const resetPassBtn = document.createElement("button");
  resetPassBtn.type = "button";
  resetPassBtn.className = "btn";
  resetPassBtn.textContent = "Cambiar contraseña por correo";
  resetPassBtn.onclick = async () => {
    try {
      await sendResetEmail(user.email);
      showToast("Te enviamos un enlace a tu correo para cambiar la contraseña.", "success");
    } catch {
      showToast("No se pudo enviar el correo de cambio.", "danger");
    }
  };

  const logoutBtn = document.createElement("button");
  logoutBtn.type = "button";
  logoutBtn.className = "btn btn-danger";
  logoutBtn.textContent = "Cerrar sesión";
  logoutBtn.onclick = () => logoutUser();

  actionsRow.append(resetPassBtn, logoutBtn);
  rightCard.append(title, form, divider, actionsRow);

  grid.append(leftCard, rightCard);
  container.appendChild(grid);
}