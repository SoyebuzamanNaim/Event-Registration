// Part 3.2 — Registration list, student ID search and event totals.
(() => {
  "use strict";

  const byId = id => document.getElementById(id);
  const table = byId("registration-list");
  const search = byId("search-student-id");
  const events = Array.from(byId("event-select").options)
    .filter(option => option.value)
    .map(option => ({ id: option.value, name: option.text.trim() }));

  const download = document.createElement("button");
  download.type = "button";
  download.className = "btn-secondary";
  download.textContent = "Download all (CSV)";
  search.parentElement.style.flexWrap = "wrap";
  search.after(download);

  function readRegistrations() {
    const raw = localStorage.getItem("campusRegistrations");
    const records = raw === null ? [] : JSON.parse(raw);
    if (!Array.isArray(records)) throw new Error("Expected a registration list");

    return records.map((record, index) => {
      const value = String(record.event ?? record.eventId ?? "").trim();
      const event = events.find(item => item.id === value || item.name === value);
      return {
        index,
        id: record.id ?? record.registrationId ?? index,
        name: String(record.Name ?? record.name ?? record.studentName ?? ""),
        studentId: String(record.StudentId ?? record.studentId ?? record.studentID ?? ""),
        eventId: event?.id,
        eventName: event?.name ?? value
      };
    });
  }

  function showMessage(message) {
    const cell = table.insertRow().insertCell();
    cell.colSpan = 4;
    cell.className = "empty-row";
    cell.textContent = message;
  }

  function addRow(record) {
    const row = table.insertRow();
    row.dataset.id = record.id;
    for (const text of [record.name, record.studentId, record.eventName]) {
      row.insertCell().textContent = text;
    }

    // Preserve the original record identity even when search hides other rows.
    const actions = row.insertCell();
    for (const action of ["edit", "delete"]) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = action === "edit" ? "btn-secondary edit-btn" : "btn-danger delete-btn";
      button.textContent = action === "edit" ? "Edit" : "Delete";
      button.dataset.action = action;
      button.dataset.registrationId = record.id;
      button.dataset.id = record.id;
      button.dataset.index = record.index;
      actions.append(button, " ");
    }
  }

  let registrations = [];
  function renderRegistrations() {
    table.replaceChildren();
    let failed = false;
    try {
      registrations = readRegistrations();
    } catch {
      failed = true;
      registrations = [];
    }
    download.disabled = registrations.length === 0;

    // Searching changes the visible rows only, never the event totals.
    for (const event of events) {
      const count = registrations.filter(row => row.eventId === event.id).length;
      for (const prefix of ["count-event-", "total-event-"]) {
        byId(prefix + event.id).textContent = failed ? "—" : String(count);
      }
    }
    if (failed) return showMessage("Could not read saved registrations. Check browser storage.");
    if (!registrations.length) return showMessage("No registrations yet. Be the first to register!");

    const query = search.value.trim().toLowerCase();
    const matches = registrations.filter(row => row.studentId.toLowerCase().includes(query));
    if (!matches.length) return showMessage("No matching student ID.");
    matches.forEach(addRow);
  }

  function csvCell(text) {
    // Escape quotes and keep spreadsheet formulas in user input inert.
    const safe = /^[\s]*[=+@-]/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  }

  download.addEventListener("click", () => {
    const rows = registrations.map(row => [row.name, row.studentId, row.eventName]);
    rows.unshift(["Student name", "Student ID", "Event"]);
    const csv = rows.map(row => row.map(csvCell).join(",")).join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    link.download = "registrations.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  });

  window.renderRegistrations = renderRegistrations;
  window.addEventListener("storage", renderRegistrations);
  document.addEventListener("registrationsUpdated", renderRegistrations);
  search.addEventListener("input", renderRegistrations);

  // Same-tab localStorage writes do not trigger a storage event.
  function refreshAfterChange() {
    setTimeout(renderRegistrations, 0);
  }
  byId("registration-form").addEventListener("submit", refreshAfterChange);
  byId("edit-form").addEventListener("submit", refreshAfterChange);
  table.addEventListener("click", event => {
    if (event.target.closest('[data-action="delete"]')) refreshAfterChange();
  });
  renderRegistrations();
})();
