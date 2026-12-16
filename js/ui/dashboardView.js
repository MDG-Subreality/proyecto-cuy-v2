import { store } from "../store.js";
import {
  computeProgressStats,
  computeSubjectProgress,
  evaluateTaskTimer,
  formatRemainingTime,
  createSubject,
  renameSubject,
  deleteSubject,
  createTask,
  startTaskTimer,
  markTimerOverdue,
  toggleTaskCompleted,
  deleteTask
} from "../services/study.js";
import { showToast } from "./toast.js";

const PRESET_SUBJECT_COLORS = [
  { label: "Azul", value: "#2563eb" },
  { label: "Esmeralda", value: "#16a34a" },
  { label: "Ámbar", value: "#d97706" },
  { label: "Coral", value: "#e11d48" },
  { label: "Morado", value: "#7c3aed" },
  { label: "Teal", value: "#0d9488" }
];

let activeCountdownInterval = null;

function clearCountdownInterval() {
  if (activeCountdownInterval !== null) {
    clearInterval(activeCountdownInterval);
    activeCountdownInterval = null;
  }
}

export function renderDashboardView(container) {
  clearCountdownInterval();

  const { user, subjects = [], tasks = [] } = store.getState();
  if (!user) return;

  let selectedSubjectId = store.getState().selectedSubjectId || subjects[0]?.id || null;
  if (selectedSubjectId && !subjects.some((s) => s.id === selectedSubjectId)) {
    selectedSubjectId = subjects[0]?.id || null;
  }

  const globalStats = computeProgressStats(tasks);

  const page = document.createElement("div");
  page.className = "study-layout";

  const summaryCard = document.createElement("section");
  summaryCard.className = "card study-summary";

  const summaryLeft = document.createElement("div");
  summaryLeft.innerHTML = `
    <h2 style="margin: 0 0 0.25rem;">Avance académico</h2>
    <p class="field-label" style="margin: 0;">
      ${globalStats.completedTasks} de ${globalStats.totalTasks} tareas completadas
    </p>
  `;

  const summaryRight = document.createElement("div");
  summaryRight.className = "summary-metric";
  summaryRight.innerHTML = `
    <span class="percent-badge">${globalStats.globalPercent}%</span>
    <div class="progress-track" aria-hidden="true">
      <div class="progress-fill" style="width: ${globalStats.globalPercent}%;"></div>
    </div>
  `;

  summaryCard.append(summaryLeft, summaryRight);
  page.appendChild(summaryCard);

  const grid = document.createElement("div");
  grid.className = "study-grid";

  // --- Columna Materias ---
  const subjectsCard = document.createElement("section");
  subjectsCard.className = "card form-stack";

  const subHeader = document.createElement("div");
  subHeader.className = "section-header";
  subHeader.innerHTML = `<h3 style="margin: 0;">Materias (${subjects.length})</h3>`;
  subjectsCard.appendChild(subHeader);

  const subForm = document.createElement("form");
  subForm.className = "form-stack";

  const subNameInput = document.createElement("input");
  subNameInput.className = "input";
  subNameInput.type = "text";
  subNameInput.required = true;
  subNameInput.maxLength = 48;
  subNameInput.placeholder = "Ej. Estructura de Datos II";

  const presetChipsRow = document.createElement("div");
  presetChipsRow.className = "subject-color-presets";

  const subjectColorPicker = document.createElement("input");
  subjectColorPicker.type = "color";
  subjectColorPicker.className = "color-wheel-input";
  subjectColorPicker.value = PRESET_SUBJECT_COLORS[0].value;
  subjectColorPicker.title = "Elegir color hexadecimal";

  const subjectHexInput = document.createElement("input");
  subjectHexInput.type = "text";
  subjectHexInput.className = "input hex-text-input";
  subjectHexInput.maxLength = 7;
  subjectHexInput.value = PRESET_SUBJECT_COLORS[0].value;
  subjectHexInput.placeholder = "#2563EB";

  PRESET_SUBJECT_COLORS.forEach((opt) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "color-chip-btn";
    chip.title = opt.label;
    chip.style.backgroundColor = opt.value;
    chip.onclick = () => {
      subjectColorPicker.value = opt.value;
      subjectHexInput.value = opt.value.toUpperCase();
    };
    presetChipsRow.appendChild(chip);
  });

  subjectColorPicker.oninput = () => {
    subjectHexInput.value = subjectColorPicker.value.toUpperCase();
  };

  subjectHexInput.oninput = () => {
    const val = subjectHexInput.value.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(val)) {
      subjectColorPicker.value = val;
    }
  };

  const subRow = document.createElement("div");
  subRow.className = "inline-controls";
  subRow.style.flexWrap = "wrap";

  const addSubBtn = document.createElement("button");
  addSubBtn.type = "submit";
  addSubBtn.className = "btn btn-primary";
  addSubBtn.textContent = "Agregar materia";

  subRow.append(subjectColorPicker, subjectHexInput, addSubBtn);
  subForm.append(subNameInput, presetChipsRow, subRow);

  subForm.onsubmit = async (e) => {
    e.preventDefault();
    const rawHex = subjectHexInput.value.trim();
    const finalColor = /^#[0-9a-fA-F]{6}$/.test(rawHex) ? rawHex : subjectColorPicker.value;
    addSubBtn.disabled = true;
    try {
      const created = await createSubject(user.uid, {
        name: subNameInput.value,
        color: finalColor
      });
      selectedSubjectId = created.id;
      store.setState({ selectedSubjectId: created.id });
      subNameInput.value = "";
      renderSubjectList();
      renderTasksPanel();
      showToast("Materia agregada", "success");
    } catch (err) {
      console.error("[Proyecto Cuy] Error creando materia:", err);
      showToast(err?.message || "No se pudo crear la materia", "danger");
    } finally {
      addSubBtn.disabled = false;
    }
  };

  subjectsCard.appendChild(subForm);

  const subList = document.createElement("div");
  subList.className = "item-list";
  subjectsCard.appendChild(subList);

  const tasksCard = document.createElement("section");
  tasksCard.className = "card form-stack";

  function renderSubjectList() {
    subList.innerHTML = "";

    if (subjects.length === 0) {
      const emptySub = document.createElement("p");
      emptySub.className = "field-label";
      emptySub.textContent = "Aún no tienes materias registradas. Crea una para empezar.";
      subList.appendChild(emptySub);
      return;
    }

    subjects.forEach((subject) => {
      const subStats = computeSubjectProgress(subject.id, tasks);
      const isSelected = subject.id === selectedSubjectId;

      const row = document.createElement("div");
      row.className = `subject-item ${isSelected ? "is-selected" : ""}`;

      const selectBtn = document.createElement("button");
      selectBtn.type = "button";
      selectBtn.className = "subject-select-btn";
      selectBtn.onclick = () => {
        selectedSubjectId = subject.id;
        store.setState({ selectedSubjectId: subject.id });
        renderSubjectList();
        renderTasksPanel();
      };

      const dot = document.createElement("span");
      dot.className = "color-dot";
      dot.style.backgroundColor = subject.color || "#2f81f7";

      const info = document.createElement("div");
      info.className = "subject-info";

      const titleEl = document.createElement("strong");
      titleEl.textContent = subject.name;

      const metaEl = document.createElement("span");
      metaEl.className = "field-label";
      metaEl.textContent = `${subStats.completedTasks}/${subStats.totalTasks} · ${subStats.globalPercent}%`;

      info.append(titleEl, metaEl);
      selectBtn.append(dot, info);

      const actions = document.createElement("div");
      actions.className = "row-actions";

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "btn btn-sm";
      editBtn.textContent = "Editar";
      editBtn.onclick = async () => {
        const nextName = window.prompt("Nuevo nombre de la materia:", subject.name);
        if (nextName === null) return;
        try {
          await renameSubject(user.uid, subject.id, nextName);
          showToast("Materia actualizada", "success");
        } catch (err) {
          showToast(err?.message || "No se pudo actualizar", "danger");
        }
      };

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn btn-sm btn-danger";
      delBtn.textContent = "Eliminar";
      delBtn.onclick = async () => {
        const linkedCount = tasks.filter((t) => t.subjectId === subject.id).length;
        const msg =
          linkedCount > 0
            ? `¿Eliminar "${subject.name}" y sus ${linkedCount} tarea(s)?`
            : `¿Eliminar la materia "${subject.name}"?`;
        if (!window.confirm(msg)) return;

        try {
          await deleteSubject(user.uid, subject.id, tasks, tasks);
          if (selectedSubjectId === subject.id) {
            selectedSubjectId = null;
            store.setState({ selectedSubjectId: null });
          }
          showToast("Materia eliminada y avance recalculado", "info");
        } catch (err) {
          console.error("[Proyecto Cuy] Error eliminando materia:", err);
          showToast(err?.message || "No se pudo eliminar la materia", "danger");
        }
      };

      actions.append(editBtn, delBtn);
      row.append(selectBtn, actions);
      subList.appendChild(row);
    });
  }

  function renderTasksPanel() {
    clearCountdownInterval();
    tasksCard.innerHTML = "";

    const activeSubject = subjects.find((s) => s.id === selectedSubjectId) || null;
    const liveTimerUpdaters = [];

    if (!activeSubject) {
      tasksCard.innerHTML = `
        <h3 style="margin: 0;">Tareas y temporizador</h3>
        <p class="field-label" style="margin: 0;">
          Selecciona o crea una materia a la izquierda para agregar tareas y temporizadores.
        </p>
      `;
      return;
    }

    const subStats = computeSubjectProgress(activeSubject.id, tasks);
    const subjectTasks = tasks.filter((t) => t.subjectId === activeSubject.id);

    const taskHeader = document.createElement("div");
    taskHeader.className = "section-header";
    taskHeader.innerHTML = `
      <div>
        <h3 style="margin: 0;">${activeSubject.name}</h3>
        <span class="field-label">
          Progreso de la materia: ${subStats.completedTasks}/${subStats.totalTasks} (${subStats.globalPercent}%)
        </span>
      </div>
    `;
    tasksCard.appendChild(taskHeader);

    const subBar = document.createElement("div");
    subBar.className = "progress-track";
    subBar.innerHTML = `<div class="progress-fill" style="width: ${subStats.globalPercent}%;"></div>`;
    tasksCard.appendChild(subBar);

    const taskForm = document.createElement("form");
    taskForm.className = "task-create-form";

    const taskInput = document.createElement("input");
    taskInput.className = "input";
    taskInput.type = "text";
    taskInput.required = true;
    taskInput.maxLength = 120;
    taskInput.placeholder = "Nueva tarea o módulo...";

    const timerMinsInput = document.createElement("input");
    timerMinsInput.className = "input timer-mins-input";
    timerMinsInput.type = "number";
    timerMinsInput.min = "1";
    timerMinsInput.max = "720";
    timerMinsInput.placeholder = "Temporizador (min)";
    timerMinsInput.title = "Minutos del temporizador (opcional)";

    const addTaskBtn = document.createElement("button");
    addTaskBtn.type = "submit";
    addTaskBtn.className = "btn btn-primary";
    addTaskBtn.textContent = "Agregar tarea";

    taskForm.append(taskInput, timerMinsInput, addTaskBtn);
    taskForm.onsubmit = async (e) => {
      e.preventDefault();
      addTaskBtn.disabled = true;
      const hadLimit = Boolean(Number(timerMinsInput.value) > 0);
      try {
        await createTask(
          user.uid,
          {
            subjectId: activeSubject.id,
            title: taskInput.value,
            timerMinutes: timerMinsInput.value
          },
          tasks
        );
        taskInput.value = "";
        timerMinsInput.value = "";
        showToast(hadLimit ? "Tarea agregada con temporizador" : "Tarea agregada", "success");
      } catch (err) {
        console.error("[Proyecto Cuy] Error creando tarea:", err);
        showToast(err?.message || "No se pudo agregar la tarea", "danger");
      } finally {
        addTaskBtn.disabled = false;
      }
    };

    tasksCard.appendChild(taskForm);

    const taskList = document.createElement("div");
    taskList.className = "item-list";

    if (subjectTasks.length === 0) {
      const emptyTasks = document.createElement("p");
      emptyTasks.className = "field-label";
      emptyTasks.textContent = "No hay tareas en esta materia todavía.";
      taskList.appendChild(emptyTasks);
    } else {
      subjectTasks.forEach((task) => {
        const initialTimer = evaluateTaskTimer(task.timer, task.completed, Date.now());

        const row = document.createElement("div");
        row.className = "task-card";
        if (task.completed) row.classList.add("is-done");
        if (initialTimer.status === "overdue") row.classList.add("is-overdue");
        if (initialTimer.status === "completed_late") row.classList.add("is-late-done");

        const topRow = document.createElement("div");
        topRow.className = "task-main-row";

        const checkLabel = document.createElement("label");
        checkLabel.className = "task-check";

        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.checked = Boolean(task.completed);
        checkbox.onchange = async () => {
          checkbox.disabled = true;
          const willComplete = checkbox.checked;
          if (willComplete) {
            row.classList.add("is-done", "is-green-celebrate");
            checkbox.classList.add("check-pop");
            summaryCard.classList.add("bar-pulse");
            subBar.classList.add("bar-pulse");
          }
          try {
            await toggleTaskCompleted(user.uid, task, tasks);
          } catch (err) {
            console.error("[Proyecto Cuy] Error cambiando estado de tarea:", err);
            showToast(err?.message || "No se pudo actualizar la tarea", "danger");
            checkbox.disabled = false;
          }
        };

        const titleSpan = document.createElement("span");
        titleSpan.textContent = task.title;

        checkLabel.append(checkbox, titleSpan);

        const delTaskBtn = document.createElement("button");
        delTaskBtn.type = "button";
        delTaskBtn.className = "btn btn-sm";
        delTaskBtn.textContent = "Borrar";
        delTaskBtn.onclick = async () => {
          delTaskBtn.disabled = true;
          try {
            await deleteTask(user.uid, task.id, tasks);
            showToast("Tarea eliminada", "info");
          } catch (err) {
            console.error("[Proyecto Cuy] Error eliminando tarea:", err);
            showToast(err?.message || "No se pudo borrar la tarea", "danger");
            delTaskBtn.disabled = false;
          }
        };

        topRow.append(checkLabel, delTaskBtn);
        row.appendChild(topRow);

        const timerBar = document.createElement("div");
        timerBar.className = "strict-timer-bar";

        if (!task.timer || !task.timer.hasLimit) {
          if (!task.completed) {
            const quickLabel = document.createElement("span");
            quickLabel.className = "field-label";
            quickLabel.textContent = "Temporizador:";

            const quickMins = document.createElement("input");
            quickMins.type = "number";
            quickMins.min = "1";
            quickMins.max = "720";
            quickMins.className = "input timer-inline-input";
            quickMins.placeholder = "Min";

            const startBtn = document.createElement("button");
            startBtn.type = "button";
            startBtn.className = "btn btn-sm";
            startBtn.textContent = "Iniciar temporizador";

            startBtn.onclick = async () => {
              startBtn.disabled = true;
              try {
                await startTaskTimer(user.uid, task, quickMins.value);
                showToast("Temporizador iniciado", "info");
              } catch (err) {
                showToast(err?.message || "No se pudo iniciar el temporizador", "danger");
                startBtn.disabled = false;
              }
            };

            timerBar.append(quickLabel, quickMins, startBtn);
            row.appendChild(timerBar);
          }
        } else {
          const badge = document.createElement("span");
          badge.className = "timer-pill";

          const clock = document.createElement("span");
          clock.className = "timer-clock";

          timerBar.append(badge, clock);
          row.appendChild(timerBar);

          let overduePersisted = task.timer.status === "overdue";

          const syncVisualTimer = () => {
            const state = evaluateTaskTimer(task.timer, task.completed, Date.now());

            row.classList.remove("is-overdue", "is-late-done");

            if (state.status === "completed_late") {
              badge.className = "timer-pill is-warning";
              badge.textContent = `Advertencia · Completada tarde (${state.durationMinutes}m)`;
              clock.textContent = "00:00";
              row.classList.add("is-late-done");
              return;
            }

            if (task.completed) {
              badge.className = "timer-pill is-completed";
              badge.textContent = `A tiempo (${state.durationMinutes}m)`;
              clock.textContent = "00:00";
              return;
            }

            if (state.isExpired) {
              badge.className = "timer-pill is-expired";
              badge.textContent = "Tiempo terminado · Puedes marcarla";
              clock.textContent = "00:00";
              row.classList.add("is-overdue");

              if (!overduePersisted) {
                overduePersisted = true;
                markTimerOverdue(user.uid, task).catch((err) => {
                  console.error("[Proyecto Cuy] Error marcando tiempo vencido:", err);
                });
                showToast(`Tiempo terminado en "${task.title}" (marcada en rojo)`, "warning");
              }
              return;
            }

            badge.className = "timer-pill is-active";
            badge.textContent = `Temporizador (${state.durationMinutes}m)`;
            clock.textContent = formatRemainingTime(state.remainingMs);
          };

          syncVisualTimer();
          liveTimerUpdaters.push(syncVisualTimer);
        }

        taskList.appendChild(row);
      });
    }

    tasksCard.appendChild(taskList);

    if (liveTimerUpdaters.length > 0) {
      activeCountdownInterval = setInterval(() => {
        liveTimerUpdaters.forEach((fn) => fn());
      }, 1000);
    }
  }

  renderSubjectList();
  renderTasksPanel();

  grid.append(subjectsCard, tasksCard);
  page.appendChild(grid);
  container.appendChild(page);
}
