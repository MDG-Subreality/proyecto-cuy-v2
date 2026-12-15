import { store } from "../store.js";
import {
  computeProgressStats,
  computeSubjectProgress,
  createSubject,
  renameSubject,
  deleteSubject,
  createTask,
  toggleTaskCompleted,
  deleteTask
} from "../services/study.js";
import { showToast } from "./toast.js";

const COLOR_OPTIONS = [
  { label: "Azul", value: "#2f81f7" },
  { label: "Verde", value: "#2ea043" },
  { label: "Ámbar", value: "#d29922" },
  { label: "Coral", value: "#f85149" },
  { label: "Morado", value: "#a371f7" }
];

export function renderDashboardView(container) {
  const { user, subjects = [], tasks = [] } = store.getState();
  if (!user) return;

  let selectedSubjectId = store.getState().selectedSubjectId || subjects[0]?.id || null;
  if (selectedSubjectId && !subjects.some((s) => s.id === selectedSubjectId)) {
    selectedSubjectId = subjects[0]?.id || null;
  }

  const globalStats = computeProgressStats(tasks);

  const page = document.createElement("div");
  page.className = "study-layout";

  // Resumen global superior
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

  // Grid de 2 columnas: Materias (izq) y Tareas de la materia seleccionada (der)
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

  const subRow = document.createElement("div");
  subRow.className = "inline-controls";

  const colorSelect = document.createElement("select");
  colorSelect.className = "input";
  colorSelect.style.maxWidth = "130px";
  COLOR_OPTIONS.forEach((opt) => {
    const option = document.createElement("option");
    option.value = opt.value;
    option.textContent = opt.label;
    colorSelect.appendChild(option);
  });

  const addSubBtn = document.createElement("button");
  addSubBtn.type = "submit";
  addSubBtn.className = "btn btn-primary";
  addSubBtn.textContent = "Agregar materia";

  subRow.append(colorSelect, addSubBtn);
  subForm.append(subNameInput, subRow);

  subForm.onsubmit = async (e) => {
    e.preventDefault();
    addSubBtn.disabled = true;
    try {
      const created = await createSubject(user.uid, {
        name: subNameInput.value,
        color: colorSelect.value
      });
      store.setState({ selectedSubjectId: created.id });
      subNameInput.value = "";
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

  if (subjects.length === 0) {
    const emptySub = document.createElement("p");
    emptySub.className = "field-label";
    emptySub.textContent = "Aún no tienes materias registradas. Crea una para empezar.";
    subList.appendChild(emptySub);
  } else {
    subjects.forEach((subject) => {
      const subStats = computeSubjectProgress(subject.id, tasks);
      const isSelected = subject.id === selectedSubjectId;

      const row = document.createElement("div");
      row.className = `subject-item ${isSelected ? "is-selected" : ""}`;

      const selectBtn = document.createElement("button");
      selectBtn.type = "button";
      selectBtn.className = "subject-select-btn";
      selectBtn.onclick = () => {
        store.setState({ selectedSubjectId: subject.id });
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

  subjectsCard.appendChild(subList);

  // --- Columna Tareas ---
  const tasksCard = document.createElement("section");
  tasksCard.className = "card form-stack";

  const activeSubject = subjects.find((s) => s.id === selectedSubjectId) || null;

  if (!activeSubject) {
    tasksCard.innerHTML = `
      <h3 style="margin: 0;">Tareas</h3>
      <p class="field-label" style="margin: 0;">
        Selecciona o crea una materia a la izquierda para agregar y gestionar tareas.
      </p>
    `;
  } else {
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
    taskForm.className = "inline-controls";

    const taskInput = document.createElement("input");
    taskInput.className = "input";
    taskInput.type = "text";
    taskInput.required = true;
    taskInput.maxLength = 120;
    taskInput.placeholder = "Nueva tarea o módulo...";

    const addTaskBtn = document.createElement("button");
    addTaskBtn.type = "submit";
    addTaskBtn.className = "btn btn-primary";
    addTaskBtn.textContent = "Agregar tarea";

    taskForm.append(taskInput, addTaskBtn);
    taskForm.onsubmit = async (e) => {
      e.preventDefault();
      addTaskBtn.disabled = true;
      try {
        await createTask(
          user.uid,
          { subjectId: activeSubject.id, title: taskInput.value },
          tasks
        );
        taskInput.value = "";
        showToast("Tarea agregada", "success");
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
        const row = document.createElement("div");
        row.className = `task-item ${task.completed ? "is-done" : ""}`;

        const checkLabel = document.createElement("label");
        checkLabel.className = "task-check";

        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.checked = Boolean(task.completed);
        checkbox.onchange = async () => {
          checkbox.disabled = true;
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

        row.append(checkLabel, delTaskBtn);
        taskList.appendChild(row);
      });
    }

    tasksCard.appendChild(taskList);
  }

  grid.append(subjectsCard, tasksCard);
  page.appendChild(grid);
  container.appendChild(page);
}
