const labels = {
  es: [
    'Mesas',
    'Gestión de mesas',
    'Organiza el plano y vincula las mesas a sus QR existentes.',
    'Añadir mesa',
    'Arrastra las mesas o mueve la seleccionada con las flechas del teclado.',
    'Mesa seleccionada',
    'Selecciona una mesa del plano.',
    'Número',
    'Capacidad',
    'Punto de entrega / QR',
    'Quitar del plano',
    'Crear un punto de entrega / QR',
    'Guardar plano',
    'Quitar una mesa del plano no modifica su QR ni sus pedidos.',
    'Sin vincular',
    'QR no disponible; elige otro o desvincúlalo.',
    'Cambios sin guardar',
    'Plano guardado',
    'No se pudo guardar. Revisa los datos.',
    'Otro cambio o QR no disponible. Recarga para revisar.',
    'Número de mesa duplicado o incorrecto.',
    'Capacidad entre 1 y 100.',
    'Se ha alcanzado el límite de 100 mesas.',
    '¿Salir sin guardar el plano?',
    'Plano de mesas',
    'Guardando…',
    'El QR ya está vinculado a otra mesa.',
  ],
  ca: [
    'Taules',
    'Gestió de taules',
    'Organitza el plànol i vincula les taules als seus QR existents.',
    'Afegir taula',
    'Arrossega les taules o mou la seleccionada amb les fletxes del teclat.',
    'Taula seleccionada',
    'Selecciona una taula del plànol.',
    'Número',
    'Capacitat',
    'Punt de lliurament / QR',
    'Treure del plànol',
    'Crear un punt de lliurament / QR',
    'Desar el plànol',
    'Treure una taula del plànol no modifica el QR ni les comandes.',
    'Sense vincular',
    'QR no disponible; tria’n un altre o desvincula’l.',
    'Canvis sense desar',
    'Plànol desat',
    'No s’ha pogut desar. Revisa les dades.',
    'Un altre canvi o QR no disponible. Recarrega per revisar.',
    'Número de taula duplicat o incorrecte.',
    'Capacitat entre 1 i 100.',
    'S’ha arribat al límit de 100 taules.',
    'Vols sortir sense desar el plànol?',
    'Plànol de taules',
    'Desant…',
    'El QR ja està vinculat a una altra taula.',
  ],
  en: [
    'Tables',
    'Table management',
    'Arrange your floor plan and link tables to existing QR codes.',
    'Add table',
    'Drag tables or use the arrow keys to move the selected table.',
    'Selected table',
    'Select a table on the plan.',
    'Number',
    'Capacity',
    'Delivery point / QR',
    'Remove from plan',
    'Create a delivery point / QR',
    'Save plan',
    'Removing a table from the plan does not change its QR code or orders.',
    'Unlinked',
    'QR unavailable; choose another or unlink it.',
    'Unsaved changes',
    'Plan saved',
    'Could not save. Check the details.',
    'Another change or unavailable QR. Reload to review.',
    'Duplicate or invalid table number.',
    'Capacity must be between 1 and 100.',
    'The 100-table limit has been reached.',
    'Leave without saving the plan?',
    'Table floor plan',
    'Saving…',
    'The QR code is already linked to another table.',
  ],
  fr: [
    'Tables',
    'Gestion des tables',
    'Organisez le plan et associez les tables aux QR existants.',
    'Ajouter une table',
    'Déplacez les tables par glisser-déposer ou avec les flèches du clavier.',
    'Table sélectionnée',
    'Sélectionnez une table sur le plan.',
    'Numéro',
    'Capacité',
    'Point de livraison / QR',
    'Retirer du plan',
    'Créer un point de livraison / QR',
    'Enregistrer le plan',
    'Retirer une table du plan ne modifie ni son QR ni ses commandes.',
    'Non associé',
    'QR indisponible ; choisissez-en un autre ou dissociez-le.',
    'Modifications non enregistrées',
    'Plan enregistré',
    'Impossible d’enregistrer. Vérifiez les données.',
    'Autre modification ou QR indisponible. Rechargez pour vérifier.',
    'Numéro de table en double ou invalide.',
    'Capacité entre 1 et 100.',
    'La limite de 100 tables est atteinte.',
    'Quitter sans enregistrer le plan ?',
    'Plan des tables',
    'Enregistrement…',
    'Le QR est déjà associé à une autre table.',
  ],
  de: [
    'Tische',
    'Tischverwaltung',
    'Ordnen Sie den Raumplan an und verknüpfen Sie Tische mit vorhandenen QR-Codes.',
    'Tisch hinzufügen',
    'Ziehen Sie Tische oder verschieben Sie den ausgewählten Tisch mit den Pfeiltasten.',
    'Ausgewählter Tisch',
    'Wählen Sie einen Tisch auf dem Plan aus.',
    'Nummer',
    'Kapazität',
    'Lieferpunkt / QR',
    'Vom Plan entfernen',
    'Lieferpunkt / QR erstellen',
    'Plan speichern',
    'Das Entfernen eines Tisches ändert weder QR-Code noch Bestellungen.',
    'Nicht verknüpft',
    'QR nicht verfügbar; anderen auswählen oder Verknüpfung aufheben.',
    'Ungespeicherte Änderungen',
    'Plan gespeichert',
    'Speichern fehlgeschlagen. Angaben prüfen.',
    'Andere Änderung oder QR nicht verfügbar. Zum Prüfen neu laden.',
    'Doppelte oder ungültige Tischnummer.',
    'Kapazität zwischen 1 und 100.',
    'Das Limit von 100 Tischen ist erreicht.',
    'Plan ohne Speichern verlassen?',
    'Tischplan',
    'Speichern…',
    'Der QR-Code ist bereits mit einem anderen Tisch verknüpft.',
  ],
  nl: [
    'Tafels',
    'Tafelbeheer',
    'Richt de plattegrond in en koppel tafels aan bestaande QR-codes.',
    'Tafel toevoegen',
    'Sleep tafels of verplaats de gekozen tafel met de pijltoetsen.',
    'Geselecteerde tafel',
    'Kies een tafel op de plattegrond.',
    'Nummer',
    'Capaciteit',
    'Afleverpunt / QR',
    'Van plattegrond verwijderen',
    'Afleverpunt / QR maken',
    'Plattegrond opslaan',
    'Een tafel verwijderen wijzigt de QR-code of bestellingen niet.',
    'Niet gekoppeld',
    'QR niet beschikbaar; kies een andere of ontkoppel.',
    'Niet-opgeslagen wijzigingen',
    'Plattegrond opgeslagen',
    'Opslaan mislukt. Controleer de gegevens.',
    'Andere wijziging of QR niet beschikbaar. Vernieuw om te controleren.',
    'Dubbel of ongeldig tafelnummer.',
    'Capaciteit tussen 1 en 100.',
    'De limiet van 100 tafels is bereikt.',
    'Vertrekken zonder plattegrond op te slaan?',
    'Tafelplattegrond',
    'Opslaan…',
    'De QR-code is al aan een andere tafel gekoppeld.',
  ],
};
const keys = [
  'nav',
  'title',
  'intro',
  'add',
  'move',
  'detail',
  'select',
  'number',
  'capacity',
  'qr',
  'remove',
  'newQr',
  'save',
  'note',
  'unlinked',
  'missingQr',
  'dirty',
  'saved',
  'invalid',
  'conflict',
  'invalidNumber',
  'invalidCapacity',
  'limit',
  'leave',
  'floor',
  'saving',
  'duplicateQr',
];
export const mesasScript =
  'const words = ' +
  JSON.stringify(labels) +
  '; const keys = ' +
  JSON.stringify(keys) +
  ';\n' +
  String.raw`
function language() {
  try {
    return (
      localStorage.getItem("pide-paga:idioma") ||
      document.documentElement.lang?.split("-")[0] ||
      "es"
    );
  } catch {
    return document.documentElement.lang || "es";
  }
}
const text = (key) => (words[language()] || words.es)[keys.indexOf(key)] || key;
let current = null,
  pendingNav = new WeakSet();
function translate() {
  document.querySelectorAll("[data-mesas]").forEach((node) => {
    node.textContent = text(node.dataset.mesas);
  });
  document.querySelectorAll("[data-mesas-nav]").forEach((node) => {
    node.title = text("nav");
    node.setAttribute("aria-label", text("nav"));
  });
}
async function setupNav() {
  const tpl = document.querySelector("[data-mesas-template]");
  if (!tpl || pendingNav.has(tpl)) return;
  pendingNav.add(tpl);
  try {
    const link = tpl.content.querySelector("a");
    const result = await fetch(link.getAttribute("href") + "/disponible", {
      credentials: "same-origin",
      cache: "no-store",
    });
    if (result.status === 204 && tpl.isConnected) {
      tpl.replaceWith(tpl.content.cloneNode(true));
      translate();
    }
  } catch {}
}
function setupPlan() {
  const panel = document.querySelector("[data-table-layout]");
  if (!panel || current?.panel === panel) return;
  let { revision, tables, points } = JSON.parse(panel.dataset.plan);
  const area = panel.querySelector("[data-floor-area]");
  const fields = panel.querySelector("[data-table-fields]");
  const empty = panel.querySelector("[data-table-empty]");
  const number = panel.querySelector("[data-table-number]");
  const capacity = panel.querySelector("[data-table-capacity]");
  const qr = panel.querySelector("[data-table-qr]");
  const qrNote = panel.querySelector("[data-table-qr-note]");
  const save = panel.querySelector("[data-mesas-save]");
  const add = panel.querySelector("[data-mesas-add]");
  const status = panel.querySelector("[data-mesas-status]");
  let selected = null,
    dirty = false,
    saving = false,
    statusKey = "",
    invalid = null;
  const pointMap = new Map(points.map((p) => [p.id, p]));
  const table = () => tables.find((t) => t.id === selected);
  const setStatus = (key) => {
    statusKey = key;
    status.textContent = key ? text(key) : "";
  };
  const mark = () => {
    dirty = true;
    save.disabled = saving || !!invalid;
    setStatus(
      invalid
        ? invalid === number
          ? "invalidNumber"
          : "invalidCapacity"
        : "dirty",
    );
  };
  const position = (el, t) => {
    el.style.left = t.x / 10 + "%";
    el.style.top = t.y / 10 + "%";
  };
  const bounded = (n) => Math.round(Math.max(0, Math.min(1000, n)));
  const label = (el, t) => {
    const point = pointMap.get(t.pointId);
    const identity = point?.code || String(t.number);
    const association = point ? text("qr") : t.pointId ? text("missingQr") : text("unlinked");
    el.firstChild.textContent = identity;
    el.lastChild.textContent = String(t.capacity) + " 👤";
    el.setAttribute("aria-label", identity + ", " + text("capacity") + " " + t.capacity + ", " + association);
    el.title = identity + " · " + association;
    el.dataset.linked = String(!!point);
    el.setAttribute("aria-pressed", String(t.id === selected));
    position(el, t);
  };
  const buttonFor = (id) =>
    [...area.children].find((el) => el.dataset.tableId === id);
  function options(t) {
    qr.replaceChildren(new Option(text("unlinked"), ""));
    points.forEach((p) => {
      const option = new Option(p.code, p.id);
      option.disabled = tables.some(
        (other) => other.id !== t.id && other.pointId === p.id,
      );
      qr.add(option);
    });
    if (t.pointId && !pointMap.has(t.pointId))
      qr.add(new Option(text("missingQr"), t.pointId));
    qr.value = t.pointId || "";
    number.closest("label").hidden = !!pointMap.get(t.pointId);
    qrNote.textContent =
      t.pointId && !pointMap.has(t.pointId)
        ? text("missingQr")
        : t.pointId
          ? ""
          : text("unlinked");
  }
  function select(id) {
    if (invalid) {
      invalid.focus();
      return false;
    }
    selected = id;
    const t = table();
    fields.hidden = !t;
    empty.hidden = !!t;
    area.querySelectorAll("[data-table-id]").forEach((el) =>
      label(
        el,
        tables.find((e) => e.id === el.dataset.tableId),
      ),
    );
    if (t) {
      number.value = String(t.number);
      capacity.value = String(t.capacity);
      options(t);
    }
    return true;
  }
  function makeButton(t) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.tableId = t.id;
    button.append(
      document.createElement("span"),
      document.createElement("small"),
    );
    label(button, t);
    button.addEventListener("click", () => select(t.id));
    button.addEventListener("keydown", (event) => {
      const delta = {
        ArrowLeft: [-35, 0],
        ArrowRight: [35, 0],
        ArrowUp: [0, -35],
        ArrowDown: [0, 35],
      }[event.key];
      if (!delta || saving) return;
      event.preventDefault();
      if (!select(t.id)) return;
      t.x = bounded(t.x + delta[0]);
      t.y = bounded(t.y + delta[1]);
      position(button, t);
      mark();
    });
    button.addEventListener("pointerdown", (event) => {
      if (saving || event.button !== 0 || !select(t.id)) return;
      const rect = area.getBoundingClientRect(),
        beginX = event.clientX,
        beginY = event.clientY,
        x = t.x,
        y = t.y;
      button.setPointerCapture(event.pointerId);
      const move = (e) => {
        if (e.pointerId !== event.pointerId) return;
        const nextX = bounded(
          x + ((e.clientX - beginX) * 1000) / Math.max(1, rect.width),
        );
        const nextY = bounded(
          y + ((e.clientY - beginY) * 1000) / Math.max(1, rect.height),
        );
        if (t.x !== nextX || t.y !== nextY) {
          t.x = nextX;
          t.y = nextY;
          position(button, t);
          mark();
        }
      };
      const end = (e) => {
        if (e.pointerId !== event.pointerId) return;
        button.removeEventListener("pointermove", move);
        button.removeEventListener("pointerup", end);
        button.removeEventListener("pointercancel", end);
      };
      button.addEventListener("pointermove", move);
      button.addEventListener("pointerup", end);
      button.addEventListener("pointercancel", end);
    });
    area.append(button);
  }
  tables.forEach(makeButton);
  add.addEventListener("click", () => {
    if (saving || invalid) {
      invalid?.focus();
      return;
    }
    if (tables.length >= 100) {
      setStatus("limit");
      return;
    }
    let n = 1;
    while (tables.some((t) => t.number === n)) n++;
    let x = 0,
      y = 0;
    for (let i = 0; i < 100; i++) {
      x = (i % 10) * 110;
      y = Math.floor(i / 10) * 110;
      if (!tables.some((t) => Math.abs(t.x - x) < 70 && Math.abs(t.y - y) < 70))
        break;
    }
    const t = {
      id: crypto.randomUUID(),
      number: n,
      capacity: 4,
      x,
      y,
      pointId: null,
    };
    tables.push(t);
    makeButton(t);
    select(t.id);
    buttonFor(t.id).focus();
    mark();
  });
  function changeField(input, key, min, max, error) {
    if (!table() || saving || (key === "number" && pointMap.has(table().pointId))) return;
    const value = Number(input.value);
    const valid =
      input.value !== "" &&
      Number.isInteger(value) &&
      value >= min &&
      value <= max &&
      (key !== "number" ||
        !tables.some((t) => t.id !== selected && t.number === value));
    if (!valid) {
      invalid = input;
      input.setAttribute("aria-invalid", "true");
      setStatus(error);
      save.disabled = true;
      return;
    }
    input.removeAttribute("aria-invalid");
    if (invalid === input) invalid = null;
    invalid = fields.querySelector("[aria-invalid=true]");
    table()[key] = value;
    label(buttonFor(selected), table());
    mark();
  }
  number.addEventListener("input", () =>
    changeField(number, "number", 1, 9999, "invalidNumber"),
  );
  capacity.addEventListener("input", () =>
    changeField(capacity, "capacity", 1, 100, "invalidCapacity"),
  );
  qr.addEventListener("change", () => {
    const t = table();
    if (!t || saving || invalid) { if(t) options(t); invalid?.focus(); return; }
    if (
      qr.value &&
      tables.some(
        (other) => other.id !== selected && other.pointId === qr.value,
      )
    ) {
      options(t);
      setStatus("duplicateQr");
      return;
    }
    t.pointId = qr.value || null;
    options(t);
    label(buttonFor(selected), t);
    mark();
  });
  panel.querySelector("[data-mesas-remove]").addEventListener("click", () => {
    if (!table() || saving) return;
    buttonFor(selected).remove();
    tables = tables.filter((t) => t.id !== selected);
    invalid = null;
    number.removeAttribute("aria-invalid");
    capacity.removeAttribute("aria-invalid");
    select(null);
    mark();
    add.focus();
  });
  save.addEventListener("click", async () => {
    if (!dirty || saving || invalid) return;
    if (tables.some((t) => t.pointId && !pointMap.has(t.pointId))) {
      setStatus("missingQr");
      return;
    }
    saving = true;
    save.disabled = true;
    setStatus("saving");
    panel
      .querySelectorAll("input,select,button")
      .forEach((el) => (el.disabled = true));
    try {
      const response = await fetch(location.pathname, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revision, tables }),
      });
      if (response.ok) {
        revision = (await response.json()).revision;
        dirty = false;
        setStatus("saved");
      } else setStatus(response.status === 409 ? "conflict" : "invalid");
    } catch {
      setStatus("invalid");
    } finally {
      saving = false;
      panel
        .querySelectorAll("input,select,button")
        .forEach((el) => (el.disabled = false));
      save.disabled = !dirty || !!invalid;
      if (table()) options(table());
    }
  });
  current = {
    panel,
    isDirty: () => dirty,
    clear: () => {
      dirty = false;
    },
    translate: () => {
      area.setAttribute("aria-label", text("floor"));
      tables.forEach((t) => label(buttonFor(t.id), t));
      if (table()) options(table());
      setStatus(statusKey);
    },
  };
  current.translate();
}
function boot() {
  translate();
  setupNav();
  setupPlan();
}
document.addEventListener("pide-paga:workspace-changed", boot);
document.addEventListener("pide-paga:language-changed", () => {
  translate();
  current?.translate();
});
window.addEventListener("beforeunload", (event) => {
  if (current?.panel.isConnected && current.isDirty()) {
    event.preventDefault();
    event.returnValue = "";
  }
});
document.addEventListener(
  "click",
  (event) => {
    if (!current?.panel.isConnected || !current.isDirty()) return;
    const link = event.target.closest?.("a[href]");
    if (
      !link ||
      link.href.split("#")[0] === location.href.split("#")[0] ||
      link.target === "_blank" ||
      event.ctrlKey ||
      event.metaKey || event.shiftKey || event.altKey || event.button !== 0
    )
      return;
    if (!confirm(text("leave"))) {
      event.preventDefault();
      event.stopImmediatePropagation();
    } else current.clear();
  },
  true,
);
if (document.readyState === "loading")
  document.addEventListener("DOMContentLoaded", boot);
else boot();
`;
