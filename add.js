
/*
 * CampusConnect - Registration Module
 * File: add.js
 *
 * Responsibilities:
 * 1. Validate registration form.
 * 2. Prevent empty submissions.
 * 3. Prevent duplicate student ID + event combinations.
 * 4. Save registrations in localStorage.
 * 5. Notify other modules when registrations change.
 */

document.addEventListener("DOMContentLoaded", () => {
    const registrationForm = document.getElementById("registration-form");

    const nameInput = document.getElementById("student-name");
    const studentIdInput = document.getElementById("student-id");
    const eventSelect = document.getElementById("event-select");

    const messageElement = document.getElementById("registration-message");

    // Shared localStorage key. All three JS modules must use this same key.
    const STORAGE_KEY = "campusRegistrations";

    // Event IDs and their corresponding names.
    const EVENTS = {
        "1": "Campus Tech Fest 2027",
        "2": "Winter Cultural Night",
        "3": "Inter-Department Sports Day"
    };

    // Display feedback to the user.
    function showMessage(message, type = "error") {
        messageElement.textContent = message;

        if (type === "success") {
            messageElement.style.color = "#15966b";
        } else {
            messageElement.style.color = "#d94b55";
        }
    }

    // Get existing registrations from localStorage.
    function getRegistrations() {
        try {
            const storedData = localStorage.getItem(STORAGE_KEY);

            if (!storedData) {
                return [];
            }

            const registrations = JSON.parse(storedData);

            if (!Array.isArray(registrations)) {
                console.error("Invalid registration data in localStorage.");
                return [];
            }

            return registrations;
        } catch (error) {
            console.error("Could not read registrations:", error);
            throw new Error("Unable to access registration data.");
        }
    }

    // Save registrations to localStorage.
    function saveRegistrations(registrations) {
        try {
            localStorage.setItem(
                STORAGE_KEY,
                JSON.stringify(registrations)
            );
        } catch (error) {
            console.error("Could not save registrations:", error);
            throw new Error("Unable to save registration. Please try again.");
        }
    }

    // Generate a unique registration ID.
    function generateRegistrationId() {
        if (typeof crypto !== "undefined" &&
            typeof crypto.randomUUID === "function") {
            return crypto.randomUUID();
        }

        return "REG-" + Date.now() + "-" +
            Math.random().toString(36).substring(2, 9);
    }

    // Check whether this student is already registered for this event.
    function isDuplicate(studentId, eventId, registrations) {
        const normalizedStudentId = studentId.trim().toLowerCase();

        return registrations.some(registration => {
            return (
                String(registration.studentId).trim().toLowerCase() ===
                    normalizedStudentId &&
                String(registration.event) === String(eventId)
            );
        });
    }

    // Handle registration submission.
    registrationForm.addEventListener("submit", event => {
        event.preventDefault();

        // Get and clean form values.
        const name = nameInput.value.trim();
        const studentId = studentIdInput.value.trim();
        const eventId = eventSelect.value;

        // Validate all required fields.
        if (!name || !studentId || !eventId) {
            showMessage("Please fill in all fields before registering.");
            return;
        }

        // Validate event selection.
        if (!Object.prototype.hasOwnProperty.call(EVENTS, eventId)) {
            showMessage("Please select a valid event.");
            return;
        }

        // Validate student name.
        if (!/^[\p{L}\p{M}][\p{L}\p{M}\s.'-]*$/u.test(name)) {
            showMessage("Please enter a valid student name.");
            return;
        }

        try {
            // Load existing registrations.
            const registrations = getRegistrations();

            // Prevent duplicate registration for the same event.
            if (isDuplicate(studentId, eventId, registrations)) {
                showMessage(
                    "You are already registered for this event. " +
                    "You cannot register twice."
                );
                return;
            }

            // Create a new registration.
            const newRegistration = {
                id: generateRegistrationId(),
                name: name,
                studentId: studentId,
                event: eventId
            };

            // Add registration to the existing list.
            registrations.push(newRegistration);

            // Save updated registrations.
            saveRegistrations(registrations);

            // Notify list.js and change.js that data has changed.
            document.dispatchEvent(
                new CustomEvent("registrationsUpdated", {
                    detail: {
                        action: "add",
                        registration: newRegistration
                    }
                })
            );

            // Show success message.
            showMessage(
                "Registration successful! Welcome to " + EVENTS[eventId] + ".",
                "success"
            );

            // Reset the form after successful registration.
            registrationForm.reset();

        } catch (error) {
            showMessage(
                error.message || "Something went wrong. Please try again."
            );
        }
    });
});
