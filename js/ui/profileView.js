import { store } from "../store.js";
import { logoutUser, sendResetEmail } from "../services/auth.js";
import {
  DEFAULT_AVATAR,
  STUDENT_THEMES,
  applyStudentTheme,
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
  const themeCard = document.createElement("div");
  themeCard.className = "card form-stack";
  themeCard.style.marginTop = "1rem";

  const themeTitle = document.createElement("h3");
  themeTitle.style.margin = "0";
  themeTitle.textContent = "Fondo de la web y estilo";

  const themeDesc = document.createElement("p");
  themeDesc.className = "field-label";
  themeDesc.style.margin = "0";
  themeDesc.textContent = "Personaliza el fondo de toda la página con un tema, un color sólido HEX o un degradado de dos colores.";

  document.body.dataset.editingTheme = "1";

  const currentTheme = profile.theme || {};
  const validPresetIds = new Set(STUDENT_THEMES.map((t) => t.id));
  let selectedThemeId = validPresetIds.has(currentTheme.themeId)
    ? currentTheme.themeId
    : "crema-cuy";

  let bgMode =
    currentTheme.bgMode === "gradient" ||
    currentTheme.bgMode === "solid" ||
    currentTheme.bgMode === "theme"
      ? currentTheme.bgMode
      : currentTheme.customCanvas
      ? "solid"
      : "theme";

  let customHex = /^#[0-9a-fA-F]{6}$/.test(currentTheme.customCanvas || "")
    ? currentTheme.customCanvas.trim().toLowerCase()
    : "#f7f4ee";
  let gradStart = /^#[0-9a-fA-F]{6}$/.test(currentTheme.gradientStart || "")
    ? currentTheme.gradientStart.trim().toLowerCase()
    : "#0b1020";
  let gradEnd = /^#[0-9a-fA-F]{6}$/.test(currentTheme.gradientEnd || "")
    ? currentTheme.gradientEnd.trim().toLowerCase()
    : "#132a4a";
  let gradAngle = Number.isFinite(Number(currentTheme.gradientAngle))
    ? Math.max(0, Math.min(360, Number(currentTheme.gradientAngle)))
    : 135;

  const getCurrentThemePayload = () => ({
    themeId: selectedThemeId,
    bgMode,
    customCanvas: customHex,
    gradientStart: gradStart,
    gradientEnd: gradEnd,
    gradientAngle: gradAngle
  });

  const modeSwitcher = document.createElement("div");
  modeSwitcher.className = "bg-mode-switcher";

  const modes = [
    { id: "theme", label: "Temas predefinidos" },
    { id: "solid", label: "Color sólido libre" },
    { id: "gradient", label: "Degradado libre" }
  ];

  const modeButtons = new Map();
  const presetButtons = new Map();

  function refreshActivePresetClasses() {
    presetButtons.forEach((btn, id) => {
      btn.classList.toggle("is-selected", bgMode === "theme" && selectedThemeId === id);
    });
  }

  function syncModeSections() {
    modeButtons.forEach((btn, id) => {
      btn.classList.toggle("btn-primary", bgMode === id);
    });
    presetsGrid.style.display = bgMode === "theme" ? "grid" : "none";
    solidBox.style.display = bgMode === "solid" ? "flex" : "none";
    gradientBox.style.display = bgMode === "gradient" ? "flex" : "none";
    refreshActivePresetClasses();
  }

  modes.forEach((m) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `btn btn-sm ${bgMode === m.id ? "btn-primary" : ""}`;
    b.textContent = m.label;
    b.onclick = () => {
      bgMode = m.id;
      syncModeSections();
      applyStudentTheme(getCurrentThemePayload());
    };
    modeButtons.set(m.id, b);
    modeSwitcher.appendChild(b);
  });

  const presetsGrid = document.createElement("div");
  presetsGrid.className = "theme-preset-grid";

  STUDENT_THEMES.forEach((preset) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `theme-preset-btn ${bgMode === "theme" && selectedThemeId === preset.id ? "is-selected" : ""}`;
    btn.innerHTML = `
      <span class="theme-swatch" style="background: ${preset.canvas}; border-color: ${preset.primary};"></span>
      <span>${preset.label}</span>
    `;
    btn.onclick = () => {
      selectedThemeId = preset.id;
      bgMode = "theme";
      syncModeSections();
      applyStudentTheme(getCurrentThemePayload());
    };
    presetButtons.set(preset.id, btn);
    presetsGrid.appendChild(btn);
  });

  const solidBox = document.createElement("div");
  solidBox.className = "custom-color-row";

  const solidLabel = document.createElement("span");
  solidLabel.className = "field-label";
  solidLabel.textContent = "Fondo sólido (HEX):";

  const colorPicker = document.createElement("input");
  colorPicker.type = "color";
  colorPicker.className = "color-wheel-input";
  colorPicker.value = customHex;

  const hexInput = document.createElement("input");
  hexInput.type = "text";
  hexInput.className = "input hex-text-input";
  hexInput.maxLength = 7;
  hexInput.value = customHex.toUpperCase();
  hexInput.placeholder = "#F7F4EE";

  colorPicker.oninput = () => {
    bgMode = "solid";
    customHex = colorPicker.value.toLowerCase();
    hexInput.value = colorPicker.value.toUpperCase();
    syncModeSections();
    applyStudentTheme(getCurrentThemePayload());
  };

  hexInput.oninput = () => {
    const clean = hexInput.value.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(clean)) {
      bgMode = "solid";
      customHex = clean.toLowerCase();
      colorPicker.value = clean;
      syncModeSections();
      applyStudentTheme(getCurrentThemePayload());
    }
  };

  solidBox.append(solidLabel, colorPicker, hexInput);

  const gradientBox = document.createElement("div");
  gradientBox.className = "form-stack";

  const gradControls = document.createElement("div");
  gradControls.className = "custom-color-row";

  const startPicker = document.createElement("input");
  startPicker.type = "color";
  startPicker.className = "color-wheel-input";
  startPicker.value = gradStart;

  const startHex = document.createElement("input");
  startHex.type = "text";
  startHex.className = "input hex-text-input";
  startHex.maxLength = 7;
  startHex.value = gradStart.toUpperCase();

  const endPicker = document.createElement("input");
  endPicker.type = "color";
  endPicker.className = "color-wheel-input";
  endPicker.value = gradEnd;

  const endHex = document.createElement("input");
  endHex.type = "text";
  endHex.className = "input hex-text-input";
  endHex.maxLength = 7;
  endHex.value = gradEnd.toUpperCase();

  const angleInput = document.createElement("input");
  angleInput.type = "number";
  angleInput.min = "0";
  angleInput.max = "360";
  angleInput.className = "input hex-text-input";
  angleInput.style.maxWidth = "86px";
  angleInput.value = String(gradAngle);
  angleInput.title = "Ángulo del degradado (0° a 360°)";

  const angleSuffix = document.createElement("span");
  angleSuffix.className = "field-label";
  angleSuffix.textContent = "°";

  const syncGradient = () => {
    bgMode = "gradient";
    const s = startHex.value.trim();
    const e = endHex.value.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(s)) {
      gradStart = s.toLowerCase();
      startPicker.value = s;
    }
    if (/^#[0-9a-fA-F]{6}$/.test(e)) {
      gradEnd = e.toLowerCase();
      endPicker.value = e;
    }
    const ang = Number(angleInput.value);
    if (Number.isFinite(ang)) {
      gradAngle = Math.max(0, Math.min(360, ang));
    }
    syncModeSections();
    applyStudentTheme(getCurrentThemePayload());
  };

  startPicker.oninput = () => {
    startHex.value = startPicker.value.toUpperCase();
    syncGradient();
  };
  endPicker.oninput = () => {
    endHex.value = endPicker.value.toUpperCase();
    syncGradient();
  };
  startHex.oninput = syncGradient;
  endHex.oninput = syncGradient;
  angleInput.oninput = syncGradient;

  gradControls.append(
    startPicker,
    startHex,
    endPicker,
    endHex,
    angleInput,
    angleSuffix
  );
  gradientBox.appendChild(gradControls);

  syncModeSections();

  const saveThemeBtn = document.createElement("button");
  saveThemeBtn.type = "button";
  saveThemeBtn.className = "btn btn-primary";
  saveThemeBtn.style.width = "fit-content";
  saveThemeBtn.textContent = "Guardar fondo y estilo";
  saveThemeBtn.onclick = async () => {
    const cleanSolid = hexInput.value.trim();
    const cleanStart = startHex.value.trim();
    const cleanEnd = endHex.value.trim();

    if (bgMode === "solid" && !/^#[0-9a-fA-F]{6}$/.test(cleanSolid)) {
      showToast("Escribe un código HEX válido de 6 dígitos para el fondo sólido.", "warning");
      return;
    }
    if (
      bgMode === "gradient" &&
      (!/^#[0-9a-fA-F]{6}$/.test(cleanStart) || !/^#[0-9a-fA-F]{6}$/.test(cleanEnd))
    ) {
      showToast("Ambos colores del degradado deben ser HEX válidos (#RRGGBB).", "warning");
      return;
    }

    if (bgMode === "solid") customHex = cleanSolid.toLowerCase();
    if (bgMode === "gradient") {
      gradStart = cleanStart.toLowerCase();
      gradEnd = cleanEnd.toLowerCase();
      gradAngle = Math.max(0, Math.min(360, Number(angleInput.value) || 135));
    }

    saveThemeBtn.disabled = true;
    try {
      const payload = getCurrentThemePayload();
      await updatePublicProfile(user.uid, { theme: payload });
      store.setState((prev) => ({
        profile: prev.profile ? { ...prev.profile, theme: payload } : prev.profile
      }));
      applyStudentTheme(payload);
      refreshActivePresetClasses();
      showToast("Fondo y estilo guardados", "success");
    } catch (err) {
      showToast(err?.message || "No se pudo guardar el fondo", "danger");
    } finally {
      saveThemeBtn.disabled = false;
    }
  };

  themeCard.append(
    themeTitle,
    themeDesc,
    modeSwitcher,
    presetsGrid,
    solidBox,
    gradientBox,
    saveThemeBtn
  );

  container.appendChild(grid);
  container.appendChild(themeCard);

  const stopEditFlag = store.subscribe(() => {
    if (store.getState().activeRoute !== "profile") {
      delete document.body.dataset.editingTheme;
      stopEditFlag();
    }
  });
}
