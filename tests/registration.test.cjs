// Run with: node --test tests/registration.test.cjs
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const vm = require("node:vm");

const root = join(__dirname, "..");
const storageKey = "campusRegistrations";
const first = { id: "reg-1", name: "Test Student", studentId: "ST-01", event: "1" };

// Only the DOM and storage APIs used by the two scripts are simulated.
function setup(registrations = []) {
    const document = new EventTarget();
    const elements = {};
    for (const [, id] of readFileSync(join(root, "index.html"), "utf8").matchAll(/\bid="([^"]+)"/g)) {
        elements[id] = Object.assign(new EventTarget(), {
            value: "", textContent: "", style: {}, hidden: id === "edit-panel", isConnected: true,
            focus() { document.activeElement = this; }
        });
    }
    document.getElementById = id => {
        assert.ok(elements[id], `Missing HTML element: ${id}`);
        return elements[id];
    };
    document.activeElement = elements["search-student-id"];
    for (const id of ["event-select", "edit-event-select"]) {
        elements[id].options = ["", "1", "2", "3"].map(value => ({ value }));
    }
    elements["registration-form"].reset = () => {
        for (const id of ["student-name", "student-id", "event-select"]) elements[id].value = "";
    };
    elements["edit-form"].reset = () => {
        for (const id of ["edit-registration-id", "edit-student-name", "edit-student-id", "edit-event-select"]) {
            elements[id].value = "";
        }
    };

    const storage = {
        value: JSON.stringify(registrations), failRead: false, failWrite: false,
        getItem(key) {
            assert.equal(key, storageKey);
            if (this.failRead) throw new Error("Storage denied");
            return this.value;
        },
        setItem(key, value) {
            assert.equal(key, storageKey);
            if (this.failWrite) throw new Error("Storage full");
            this.value = value;
        }
    };
    const updates = [];
    const confirmations = [];
    document.addEventListener("registrationsUpdated", event => updates.push(structuredClone(event.detail)));
    const context = vm.createContext({
        document, localStorage: storage, Event, CustomEvent,
        console: { error() {} },
        confirm(message) { confirmations.push(message); return true; }
    });
    context.window = context;
    for (const file of ["add.js", "change.js"]) {
        vm.runInContext(readFileSync(join(root, file), "utf8"), context, { filename: file });
    }
    document.dispatchEvent(new Event("DOMContentLoaded"));
    const submit = id => {
        const event = new Event("submit", { cancelable: true });
        elements[id].dispatchEvent(event);
        assert.ok(event.defaultPrevented, "Forms must not navigate away");
    };
    return {
        context, elements, storage, updates, confirmations,
        read: () => JSON.parse(storage.value),
        add(name = "Test Student", studentId = "ST-01", event = "1") {
            elements["student-name"].value = name;
            elements["student-id"].value = studentId;
            elements["event-select"].value = event;
            submit("registration-form");
        },
        edit(id, event) {
            context.editRegistration(id);
            elements["edit-event-select"].value = event;
            submit("edit-form");
        },
        submitEdit: () => submit("edit-form")
    };
}

test("add.js validates missing fields, invalid names and unknown events", () => {
    for (const values of [["", "ST-01", "1"], ["Test Student", " ", "1"], ["Test Student", "ST-01", ""],
        ["Student123", "ST-01", "1"], ["Test Student", "ST-01", "99"]]) {
        const app = setup();
        app.add(...values);
        assert.deepEqual(app.read(), []);
        assert.ok(app.elements["registration-message"].textContent);
        assert.equal(app.updates.length, 0);
    }
});

test("add.js trims fields, persists registration, resets form and notifies listeners", () => {
    const app = setup();
    app.add("  Test Student  ", "  ST-01  ");
    const [registration] = app.read();
    assert.ok(registration.id);
    assert.deepEqual({ ...registration, id: "reg-1" }, first);
    assert.deepEqual(app.updates, [{ action: "add", registration }]);
    assert.equal(app.elements["student-name"].value, "");
    assert.match(app.elements["registration-message"].textContent, /successful/);
});

test("add.js rejects duplicate IDs regardless of case/spacing and numeric event storage", () => {
    const app = setup([{ ...first, event: 1 }]);
    app.add("Other Name", " st-01 ");
    assert.equal(app.read().length, 1);
    assert.match(app.elements["registration-message"].textContent, /cannot register twice/);
    assert.equal(app.updates.length, 0);
});

test("add.js allows different events for a student and different students for an event", () => {
    const app = setup([first]);
    app.add("Test Student", "ST-01", "2");
    app.add("Another Student", "ST-02", "1");
    assert.equal(app.read().length, 3);
    assert.equal(new Set(app.read().map(item => item.id)).size, 3);
});

test("add.js reports read, parse and write failures without false success", () => {
    for (const failure of ["read", "parse", "write"]) {
        const app = setup([first]);
        if (failure === "read") app.storage.failRead = true;
        if (failure === "parse") app.storage.value = "broken json";
        if (failure === "write") app.storage.failWrite = true;
        const before = app.storage.value;
        app.add("Another Student", "ST-02", "2");
        assert.equal(app.storage.value, before);
        assert.equal(app.updates.length, 0);
        assert.match(app.elements["registration-message"].textContent, /Unable/);
    }
});

test("edit preloads the existing registration and changes only its event", () => {
    const app = setup([first]);
    app.context.editRegistration(first.id);
    assert.equal(app.elements["edit-panel"].hidden, false);
    assert.equal(app.elements["edit-student-name"].value, first.name);
    assert.equal(app.elements["edit-student-id"].value, first.studentId);
    assert.equal(app.elements["edit-event-select"].value, first.event);
    app.elements["edit-student-name"].value = "Tampered Name";
    app.elements["edit-student-id"].value = "ST-99";
    app.elements["edit-event-select"].value = "2";
    app.submitEdit();
    const updated = { ...first, event: "2" };
    assert.deepEqual(app.read(), [updated]);
    assert.deepEqual(app.updates, [{ action: "edit", registration: updated }]);
    assert.equal(app.elements["edit-panel"].hidden, true);
});

test("edit enforces the same duplicate rule as add.js but permits an unchanged event", () => {
    const second = { ...first, id: "reg-2", studentId: " st-01 ", event: 2 };
    const app = setup([first, second]);
    app.edit(first.id, "2");
    assert.deepEqual(app.read(), [first, second]);
    assert.match(app.elements["edit-message"].textContent, /cannot register twice/);
    assert.equal(app.elements["edit-panel"].hidden, false);
    assert.equal(app.updates.length, 0);
    app.elements["edit-event-select"].value = "1";
    app.submitEdit();
    assert.deepEqual(app.read(), [first, second]);
    assert.equal(app.elements["edit-panel"].hidden, true);
});

test("edit rejects empty or unknown events", () => {
    for (const event of ["", "99"]) {
        const app = setup([first]);
        app.edit(first.id, event);
        assert.deepEqual(app.read(), [first]);
        assert.match(app.elements["edit-message"].textContent, /valid event/);
        assert.equal(app.updates.length, 0);
    }
});

test("cancelling an edit leaves storage unchanged and hides the form", () => {
    const app = setup([first]);
    app.context.editRegistration(first.id);
    app.elements["edit-event-select"].value = "3";
    app.elements["cancel-edit-button"].dispatchEvent(new Event("click"));
    app.submitEdit();
    assert.deepEqual(app.read(), [first]);
    assert.equal(app.elements["edit-panel"].hidden, true);
    assert.equal(app.updates.length, 0);
});

test("save reloads storage to preserve registrations added while editing", () => {
    const app = setup([first]);
    app.context.editRegistration(first.id);
    app.add("Another Student", "ST-02", "3");
    const added = app.read()[1];
    app.elements["edit-event-select"].value = "2";
    app.submitEdit();
    assert.deepEqual(app.read(), [{ ...first, event: "2" }, added]);
});

test("save checks for duplicate destinations added after opening the editor", () => {
    const app = setup([first]);
    app.context.editRegistration(first.id);
    app.add(first.name, first.studentId, "2");
    const before = app.read();
    app.elements["edit-event-select"].value = "2";
    app.submitEdit();
    assert.deepEqual(app.read(), before);
    assert.match(app.elements["edit-message"].textContent, /cannot register twice/);
});

test("delete asks the exact confirmation question and respects declining", () => {
    const app = setup([first]);
    app.context.confirm = message => { app.confirmations.push(message); return false; };
    app.context.deleteRegistration(first.id);
    assert.deepEqual(app.confirmations, ["Are you sure?"]);
    assert.deepEqual(app.read(), [first]);
    assert.equal(app.updates.length, 0);
});

test("confirmed deletion removes only its registration and closes its editor", () => {
    const second = { ...first, id: "reg-2", event: "2" };
    const app = setup([first, second]);
    app.context.editRegistration(first.id);
    app.context.deleteRegistration(first.id);
    assert.deepEqual(app.confirmations, ["Are you sure?"]);
    assert.deepEqual(app.read(), [second]);
    assert.deepEqual(app.updates, [{ action: "delete", registration: first }]);
    assert.equal(app.elements["edit-panel"].hidden, true);
    app.add(first.name, first.studentId, first.event);
    assert.equal(app.read().length, 2, "A cancelled registration can be added again");
});

test("deleting a different registration keeps the current editor open", () => {
    const second = { ...first, id: "reg-2", event: "2" };
    const app = setup([first, second]);
    app.context.editRegistration(first.id);
    app.context.deleteRegistration(second.id);
    assert.equal(app.elements["edit-panel"].hidden, false);
    assert.deepEqual(app.read(), [first]);
});

test("missing or externally deleted registrations cannot remove another record or be recreated", () => {
    const app = setup([first]);
    app.context.deleteRegistration("missing");
    app.context.editRegistration("missing");
    assert.equal(app.confirmations.length, 0);
    assert.deepEqual(app.read(), [first]);
    app.context.editRegistration(first.id);
    app.storage.value = "[]";
    app.elements["edit-event-select"].value = "2";
    app.submitEdit();
    assert.deepEqual(app.read(), []);
    assert.match(app.elements["edit-message"].textContent, /no longer exists/);
    assert.equal(app.updates.length, 0);
});

test("edit and delete preserve storage and emit no updates if writes fail", () => {
    const app = setup([first]);
    app.context.editRegistration(first.id);
    app.storage.failWrite = true;
    app.elements["edit-event-select"].value = "2";
    app.submitEdit();
    assert.deepEqual(app.read(), [first]);
    assert.equal(app.elements["edit-panel"].hidden, false);
    assert.match(app.elements["edit-message"].textContent, /Unable to save/);
    app.context.deleteRegistration(first.id);
    assert.deepEqual(app.read(), [first]);
    assert.match(app.elements["registration-message"].textContent, /Unable to save/);
    assert.equal(app.updates.length, 0);
});

test("edit and delete do not overwrite malformed or inaccessible storage", () => {
    for (const value of ["broken json", "{}", "null"]) {
        const app = setup([first]);
        app.context.editRegistration(first.id);
        app.elements["edit-event-select"].value = "2";
        app.storage.value = value;
        app.submitEdit();
        app.context.deleteRegistration(first.id);
        assert.equal(app.storage.value, value);
        assert.equal(app.updates.length, 0);
        assert.match(app.elements["edit-message"].textContent, /Unable to read/);
    }
    const app = setup([first]);
    app.storage.failRead = true;
    app.context.editRegistration(first.id);
    app.context.deleteRegistration(first.id);
    assert.deepEqual(app.read(), [first]);
    assert.equal(app.updates.length, 0);
});
