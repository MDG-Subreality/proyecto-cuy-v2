import { registerWithEmail, loginWithEmail, sendResetEmail } from "../services/auth.js";
import { ensureUserProfile } from "../services/profile.js";
import { showToast } from "./toast.js";

function mapAuthError(err) {
  const code = err?.code || "";
  switch (code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Correo o contraseña incorrectos.";
    case "auth/email-already-in-use":
      return "Ese correo ya está registrado.";
    case "auth/weak-password":
      return "La contraseña debe tener al menos 6 caracteres.";
    case "auth/invalid-email":
      return "El formato del correo no es válido.";
    case "auth/operation-not-allowed":
      return "Activa el acceso por Correo/Contraseña en Firebase Authentication.";
    case "PERMISSION_DENIED":
      return "Firebase Realtime Database denegó el acceso al perfil.";
    default:
      return err?.message || "No se pudo completar la operación. Intenta de nuevo.";
  }
}

export function renderLoginView(container) {
  let mode = "login";

  const wrapper = document.createElement("div");
  wrapper.className = "auth-wrapper card";

  function draw() {
    wrapper.innerHTML = "";

    const tabs = document.createElement("div");
    tabs.className = "tabs-row";

    const loginTab = document.createElement("button");
    loginTab.type = "button";
    loginTab.className = `btn ${mode === "login" ? "btn-primary" : ""}`;
    loginTab.textContent = "Iniciar sesión";
    loginTab.onclick = () => {
      mode = "login";
      draw();
    };

    const registerTab = document.createElement("button");
    registerTab.type = "button";
    registerTab.className = `btn ${mode === "register" ? "btn-primary" : ""}`;
    registerTab.textContent = "Crear cuenta";
    registerTab.onclick = () => {
      mode = "register";
      draw();
    };

    tabs.append(loginTab, registerTab);
    wrapper.appendChild(tabs);

    const form = document.createElement("form");
    form.className = "form-stack";

    let nameInput = null;
    if (mode === "register") {
      const nameGroup = document.createElement("div");
      nameGroup.className = "field-group";
      nameGroup.innerHTML = `<label class="field-label" for="reg-name">Nombre o apodo</label>`;
      nameInput = document.createElement("input");
      nameInput.id = "reg-name";
      nameInput.className = "input";
      nameInput.type = "text";
      nameInput.required = true;
      nameInput.maxLength = 32;
      nameInput.placeholder = "Ej. Cuy";
      nameGroup.appendChild(nameInput);
      form.appendChild(nameGroup);
    }

    const emailGroup = document.createElement("div");
    emailGroup.className = "field-group";
    emailGroup.innerHTML = `<label class="field-label" for="auth-email">Correo electrónico</label>`;
    const emailInput = document.createElement("input");
    emailInput.id = "auth-email";
    emailInput.className = "input";
    emailInput.type = "email";
    emailInput.required = true;
    emailInput.placeholder = "estudiante@correo.com";
    emailGroup.appendChild(emailInput);
    form.appendChild(emailGroup);

    const passGroup = document.createElement("div");
    passGroup.className = "field-group";
    passGroup.innerHTML = `<label class="field-label" for="auth-pass">Contraseña</label>`;
    const passInput = document.createElement("input");
    passInput.id = "auth-pass";
    passInput.className = "input";
    passInput.type = "password";
    passInput.required = true;
    passInput.minLength = 6;
    passInput.placeholder = "Mínimo 6 caracteres";
    passGroup.appendChild(passInput);
    form.appendChild(passGroup);

    const submitBtn = document.createElement("button");
    submitBtn.type = "submit";
    submitBtn.className = "btn btn-primary";
    submitBtn.textContent = mode === "login" ? "Entrar" : "Registrarme";
    form.appendChild(submitBtn);

    if (mode === "login") {
      const resetLink = document.createElement("button");
      resetLink.type = "button";
      resetLink.className = "link-btn";
      resetLink.textContent = "Olvidé mi contraseña";
      resetLink.onclick = async () => {
        const email = emailInput.value.trim();
        if (!email) {
          showToast("Escribe tu correo arriba para enviarte el enlace.", "warning");
          emailInput.focus();
          return;
        }
        try {
          await sendResetEmail(email);
          showToast("Correo de recuperación enviado. Revisa tu bandeja o spam.", "success");
        } catch (err) {
          console.error("[Proyecto Cuy] Error al enviar correo de recuperación:", err);
          showToast(mapAuthError(err), "danger");
        }
      };
      form.appendChild(resetLink);
    }

    form.onsubmit = async (e) => {
      e.preventDefault();
      submitBtn.disabled = true;

      const email = emailInput.value.trim();
      const password = passInput.value;

      try {
        if (mode === "register") {
          const cred = await registerWithEmail(email, password);
          await ensureUserProfile(cred.user, nameInput ? nameInput.value : "");
          showToast("¡Cuenta creada con éxito!", "success");
        } else {
          const cred = await loginWithEmail(email, password);
          await ensureUserProfile(cred.user);
          showToast("¡Bienvenido de vuelta!", "success");
        }
      } catch (err) {
        console.error("[Proyecto Cuy] Error en autenticación/perfil:", err);
        showToast(mapAuthError(err), "danger");
        submitBtn.disabled = false;
      }
    };

    wrapper.appendChild(form);
  }

  draw();
  container.appendChild(wrapper);
}
