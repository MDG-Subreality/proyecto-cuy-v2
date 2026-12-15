const initialState = {
  user: null,              // { uid, email, role }
  profile: null,           // { displayName, friendCode, avatarUrl, stats }
  subjects: [],            // materias del estudiante
  tasks: [],               // tareas/módulos por materia
  timers: [],              // límites de tiempo y estados
  friends: [],             // amigos aceptados
  incomingRequests: [],    // solicitudes entrantes pendientes
  selectedSubjectId: null, // materia activa en la vista de tareas
  activeRoute: "login"
};

class Store {
  constructor(seed) {
    this.state = structuredClone(seed);
    this.listeners = new Set();
  }

  getState() {
    return this.state;
  }

  setState(updater) {
    const next = typeof updater === "function" ? updater(this.state) : updater;
    this.state = { ...this.state, ...next };
    this.listeners.forEach((fn) => fn(this.state));
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

export const store = new Store(initialState);
