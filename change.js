/*
 * Uses add.js's campusRegistrations storage and registrationsUpdated event.
 * list.js can call editRegistration(id) / deleteRegistration(id), or render
 * buttons with data-action="edit|delete" and data-registration-id="...".
 * The update event detail contains { action: "edit|delete", registration }.
 */
document.addEventListener("DOMContentLoaded", () => {
    const STORAGE_KEY = "campusRegistrations";
    const editPanel = document.getElementById("edit-panel");
    const editForm = document.getElementById("edit-form");
    const eventSelect = document.getElementById("edit-event-select");
    const editMessage = document.getElementById("edit-message");
    const registrationMessage = document.getElementById("registration-message");
    let editingId = null;
    let returnFocus = null;

    function showMessage(element, message, success = false) {
        element.textContent = message;
        element.style.color = success ? "#15966b" : "#d94b55";
    }

    function getRegistrations() {
        try {
            const registrations = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
            if (!Array.isArray(registrations)) {
                throw new Error("Invalid registration data.");
            }
            return registrations;
        } catch {
            throw new Error("Unable to read registrations. No changes were saved.");
        }
    }

    function saveRegistrations(registrations) {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(registrations));
        } catch {
            throw new Error("Unable to save changes. Please try again.");
        }
    }

    function closeEditor() {
        editingId = null;
        editPanel.hidden = true;
        editForm.reset();
        editMessage.textContent = "";
        if (returnFocus && returnFocus.isConnected) {
            returnFocus.focus();
        } else {
            document.getElementById("search-student-id").focus();
        }
    }

    function notify(action, registration) {
        document.dispatchEvent(new CustomEvent("registrationsUpdated", {
            detail: { action, registration }
        }));
    }

    window.editRegistration = function (id) {
        try {
            const registration = getRegistrations().find(item => String(item.id) === String(id));
            if (!registration) {
                showMessage(registrationMessage, "This registration no longer exists.");
                return;
            }

            returnFocus = document.activeElement;
            editingId = String(registration.id);
            document.getElementById("edit-registration-id").value = editingId;
            document.getElementById("edit-student-name").value = registration.name;
            document.getElementById("edit-student-id").value = registration.studentId;
            eventSelect.value = String(registration.event);
            editMessage.textContent = "";
            registrationMessage.textContent = "";
            editPanel.hidden = false;
            eventSelect.focus();
        } catch (error) {
            showMessage(registrationMessage, error.message);
        }
    };

    editForm.addEventListener("submit", event => {
        event.preventDefault();
        if (editingId === null) return;

        const eventId = eventSelect.value;
        if (!eventId || !Array.from(eventSelect.options).some(option => option.value === eventId)) {
            showMessage(editMessage, "Please select a valid event.");
            return;
        }

        try {
            // Reload before saving so additions or deletions are preserved.
            const registrations = getRegistrations();
            const registration = registrations.find(item => String(item.id) === editingId);
            if (!registration) {
                showMessage(editMessage, "This registration no longer exists.");
                return;
            }

            const studentId = String(registration.studentId).trim().toLowerCase();
            const duplicate = registrations.some(item =>
                String(item.id) !== editingId &&
                String(item.studentId).trim().toLowerCase() === studentId &&
                String(item.event) === eventId
            );
            if (duplicate) {
                showMessage(editMessage, "You are already registered for this event. You cannot register twice.");
                return;
            }

            registration.event = eventId;
            saveRegistrations(registrations);
            closeEditor();
            showMessage(registrationMessage, "Registration updated successfully.", true);
            notify("edit", registration);
        } catch (error) {
            showMessage(editMessage, error.message);
        }
    });

    window.deleteRegistration = function (id) {
        try {
            if (!getRegistrations().some(item => String(item.id) === String(id))) {
                showMessage(registrationMessage, "This registration no longer exists.");
                return;
            }
            if (!window.confirm("Are you sure?")) return;

            const registrations = getRegistrations();
            const index = registrations.findIndex(item => String(item.id) === String(id));
            if (index === -1) {
                showMessage(registrationMessage, "This registration no longer exists.");
                return;
            }
            const [registration] = registrations.splice(index, 1);
            saveRegistrations(registrations);
            if (editingId === String(id)) closeEditor();
            showMessage(registrationMessage, "Registration cancelled successfully.", true);
            notify("delete", registration);
        } catch (error) {
            showMessage(registrationMessage, error.message);
        }
    };

    document.getElementById("cancel-edit-button").addEventListener("click", closeEditor);
    document.getElementById("registration-list").addEventListener("click", event => {
        const button = event.target.closest("button[data-registration-id]");
        if (!button) return;
        if (button.dataset.action === "edit") window.editRegistration(button.dataset.registrationId);
        if (button.dataset.action === "delete") window.deleteRegistration(button.dataset.registrationId);
    });
});
