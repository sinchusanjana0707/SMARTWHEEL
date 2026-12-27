const API = "/api/vehicles";

const samplePhotos = {
    Car: "https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?auto=format&fit=crop&w=900&q=80",
    Bike: "https://images.unsplash.com/photo-1558981806-ec527fa84c39?auto=format&fit=crop&w=900&q=80",
    Bus: "https://images.unsplash.com/photo-1570125909232-eb263c188f7e?auto=format&fit=crop&w=900&q=80"
};

let vehicles = [];

const $ = id => document.getElementById(id);

async function api(url, options = {}) {
    const response = await fetch(url, options);
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(data.error || "Something went wrong.");
    }

    return data;
}

function notify(message) {
    const toast = $("toast");
    toast.textContent = message;
    toast.classList.add("show");

    setTimeout(() => toast.classList.remove("show"), 2800);
}

function safe(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

async function loadVehicles() {
    try {
        vehicles = await api(API);
        renderAll();
    } catch (error) {
        notify(error.message);
    }
}

function renderAll() {
    renderStats();
    renderChart();
    renderMaintenance();
    renderVehicles();
}

function renderStats() {
    $("totalCount").textContent = vehicles.length;
    $("carCount").textContent =
        vehicles.filter(v => v.type === "Car").length;
    $("bikeCount").textContent =
        vehicles.filter(v => v.type === "Bike").length;
    $("busCount").textContent =
        vehicles.filter(v => v.type === "Bus").length;
}

function renderChart() {
    const types = ["Car", "Bike", "Bus"];
    const counts = types.map(type =>
        vehicles.filter(v => v.type === type).length
    );

    const max = Math.max(...counts, 1);
    const classes = ["bar-car", "bar-bike", "bar-bus"];

    $("chart").innerHTML = types.map((type, i) => {
        const height = Math.max(5, counts[i] / max * 110);

        return `
            <div class="chart-item">
                <strong>${counts[i]}</strong>
                <div class="chart-bar ${classes[i]}"
                     style="height:${height}px"></div>
                <small>${type}s</small>
            </div>
        `;
    }).join("");
}

function renderMaintenance() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const upcoming = vehicles
        .filter(v => v.maintenanceDate)
        .map(v => ({
            ...v,
            days: Math.ceil(
                (new Date(v.maintenanceDate + "T00:00:00") - today)
                / 86400000
            )
        }))
        .sort((a, b) => a.days - b.days)
        .slice(0, 5);

    if (!upcoming.length) {
        $("maintenanceSummary").innerHTML =
            `<p class="vehicle-number">No maintenance dates added yet.</p>`;
        return;
    }

    $("maintenanceSummary").innerHTML = upcoming.map(v => {
        let label = v.days < 0
            ? "Overdue"
            : v.days === 0
                ? "Today"
                : `${v.days} days`;

        return `
            <div class="maintenance-row">
                <div>
                    <strong>${safe(v.brand)} ${safe(v.model)}</strong>
                    <small>${safe(v.number)}</small>
                </div>
                <span class="maintenance-date">
                    ${safe(v.maintenanceDate)}<br>${label}
                </span>
            </div>
        `;
    }).join("");
}

function renderVehicles() {
    const search = $("searchInput").value.toLowerCase();
    const type = $("filterType").value;
    const status = $("filterStatus").value;

    const filtered = vehicles.filter(v => {
        const matchesSearch = [
            v.brand, v.model, v.number, v.type
        ].some(value => String(value).toLowerCase().includes(search));

        return matchesSearch
            && (type === "All" || v.type === type)
            && (status === "All" || v.status === status);
    });

    $("emptyMessage").hidden = filtered.length !== 0;

    $("vehicleGrid").innerHTML = filtered.map(v => {
        const statusClass = v.status.replaceAll(" ", "-");

        return `
            <article class="vehicle-card">
                <img class="vehicle-image"
                     src="${samplePhotos[v.type]}"
                     alt="${safe(v.type)}"
                     loading="lazy"
                     onerror="this.style.display='none'">

                <div class="vehicle-info">
                    <div class="vehicle-top">
                        <h3>${safe(v.brand)} ${safe(v.model)}</h3>
                        <span class="type-tag">${safe(v.type)}</span>
                    </div>

                    <p class="vehicle-number">
                        Vehicle No: ${safe(v.number)}
                    </p>

                    <div class="vehicle-meta">
                        <span>Year: ${safe(v.year)}</span>
                        <span>${safe(v.extra)}</span>
                    </div>

                    <span class="status status-${statusClass}">
                        ${safe(v.status)}
                    </span>

                    <div class="card-actions">
                        <button onclick="showDetails('${safe(v.id)}')">
                            Details
                        </button>
                        <button onclick="editVehicle('${safe(v.id)}')">
                            Edit
                        </button>
                        <button onclick="deleteVehicle('${safe(v.id)}')">
                            Delete
                        </button>
                    </div>
                </div>
            </article>
        `;
    }).join("");
}

function openForm(vehicle = null) {
    $("vehicleForm").reset();
    $("vehicleId").value = vehicle?.id || "";
    $("formTitle").textContent =
        vehicle ? "Edit Vehicle" : "Add New Vehicle";

    $("saveButton").textContent =
        vehicle ? "Update Vehicle" : "Save Vehicle";

    $("type").value = vehicle?.type || "Car";
    $("brand").value = vehicle?.brand || "";
    $("model").value = vehicle?.model || "";
    $("number").value = vehicle?.number || "";
    $("year").value = vehicle?.year || new Date().getFullYear();
    $("extra").value = vehicle?.extra || "";
    $("maintenanceDate").value = vehicle?.maintenanceDate || "";
    $("status").value = vehicle?.status || "Available";

    updateExtraLabel();
    $("vehicleModal").classList.add("show");
}

function closeForm() {
    $("vehicleModal").classList.remove("show");
}

function updateExtraLabel() {
    const type = $("type").value;

    const labels = {
        Car: ["Seats", "e.g. 5 seats"],
        Bike: ["Engine Capacity", "e.g. 150 CC"],
        Bus: ["Passenger Capacity", "e.g. 40 passengers"]
    };

    $("extraLabel").firstChild.textContent = labels[type][0];
    $("extra").placeholder = labels[type][1];
}

$("type").addEventListener("change", updateExtraLabel);

$("vehicleForm").addEventListener("submit", async event => {
    event.preventDefault();

    const id = $("vehicleId").value;

    const formData = new URLSearchParams({
        type: $("type").value,
        brand: $("brand").value.trim(),
        model: $("model").value.trim(),
        number: $("number").value.trim(),
        year: $("year").value,
        extra: $("extra").value.trim(),
        maintenanceDate: $("maintenanceDate").value,
        status: $("status").value
    });

    try {
        await api(id ? `${API}/${encodeURIComponent(id)}` : API, {
            method: id ? "PUT" : "POST",
            headers: {
                "Content-Type": "application/x-www-form-urlencoded"
            },
            body: formData.toString()
        });

        closeForm();
        await loadVehicles();
        notify(id ? "Vehicle updated successfully!" :
                       "Vehicle added successfully!");
    } catch (error) {
        notify(error.message);
    }
});

function editVehicle(id) {
    const vehicle = vehicles.find(v => v.id === id);
    if (vehicle) openForm(vehicle);
}

async function deleteVehicle(id) {
    const vehicle = vehicles.find(v => v.id === id);

    if (!vehicle) return;

    if (!confirm(`Delete ${vehicle.brand} ${vehicle.model}?`)) {
        return;
    }

    try {
        await api(`${API}/${encodeURIComponent(id)}`, {
            method: "DELETE"
        });

        await loadVehicles();
        notify("Vehicle deleted successfully!");
    } catch (error) {
        notify(error.message);
    }
}

function showDetails(id) {
    const v = vehicles.find(item => item.id === id);
    if (!v) return;

    $("detailsContent").innerHTML = `
        <p class="eyebrow">VEHICLE PROFILE</p>
        <h2>${safe(v.brand)} ${safe(v.model)}</h2>

        <img class="details-image"
             src="${samplePhotos[v.type]}"
             alt="${safe(v.type)}">

        <div class="detail-line">
            <span>Vehicle type</span><strong>${safe(v.type)}</strong>
        </div>
        <div class="detail-line">
            <span>Vehicle number</span><strong>${safe(v.number)}</strong>
        </div>
        <div class="detail-line">
            <span>Manufacturing year</span><strong>${safe(v.year)}</strong>
        </div>
        <div class="detail-line">
            <span>Vehicle details</span><strong>${safe(v.extra)}</strong>
        </div>
        <div class="detail-line">
            <span>Maintenance date</span>
            <strong>${safe(v.maintenanceDate || "Not scheduled")}</strong>
        </div>
        <div class="detail-line">
            <span>Status</span><strong>${safe(v.status)}</strong>
        </div>
    `;

    $("detailsModal").classList.add("show");
}

function closeDetails() {
    $("detailsModal").classList.remove("show");
}

function downloadCSV() {
    window.location.href = "/api/export";
}

$("searchInput").addEventListener("input", renderVehicles);
$("filterType").addEventListener("change", renderVehicles);
$("filterStatus").addEventListener("change", renderVehicles);

document.querySelectorAll(".nav").forEach(link => {
    link.addEventListener("click", () => {
        document.querySelectorAll(".nav")
            .forEach(item => item.classList.remove("active"));

        link.classList.add("active");
    });
});

loadVehicles();