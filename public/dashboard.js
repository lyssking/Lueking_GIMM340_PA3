const scenarioNames = [
    "normal",
    "low_light",
    "intrusion",
    "combined_hazard"
];

const labels = [
    "Normal",
    "Low Light",
    "Intrusion",
    "Combined Hazard"
];

const colors = [
    "#849675",
    "#c4ae78",
    "#b58059",
    "#8c5146"
];

Chart.defaults.color = "#353b32";
Chart.defaults.borderColor = "#c8cbb8";

let historyChart;

async function getData(url) {
    const response = await fetch(url);
    return response.json();
}

async function loadSummary() {

    const data = await getData("/api/summary");

    const counts = scenarioNames.map(scenario => {
        const reading = data.find(row => row.scenario === scenario);
        return Number(reading?.total_readings || 0);
    });

    const averageLight = scenarioNames.map(scenario => {
        const reading = data.find(row => row.scenario === scenario);
        return Number(reading?.avg_light || 0);
    });

    document.getElementById("totalReadings").textContent =
        counts.reduce((total, count) => total + count, 0);

    document.getElementById("lowLightCount").textContent = counts[1];
    document.getElementById("intrusionCount").textContent = counts[2];
    document.getElementById("hazardCount").textContent = counts[3];

    new Chart(document.getElementById("lightChart"), {
        type: "bar",
        data: {
            labels: labels,
            datasets: [{
                label: "Average Light Level",
                data: averageLight,
                backgroundColor: colors
            }]
        }
    });

    new Chart(document.getElementById("scenarioChart"), {
        type: "doughnut",
        data: {
            labels: labels,
            datasets: [{
                data: counts,
                backgroundColor: colors,
                borderColor: "#f7f4eb"
            }]
        }
    });

    document.getElementById("status").textContent =
        "Sensor data loaded successfully.";
}

async function loadHistory() {

    const scenario =
        document.getElementById("scenarioFilter").value;

    const sensor =
        document.getElementById("sensorFilter").value;

    const data = await getData(
        `/api/readings?scenario=${scenario}`
    );

    data.reverse();

    const times = data.map(row =>
        new Date(row.received_at).toLocaleTimeString()
    );

    const values = data.map(row => Number(row[sensor]));

    const sensorLabel = sensor === "distance_cm"
        ? "Distance (cm)"
        : "Light Level";

    if (historyChart) {
        historyChart.destroy();
    }

    historyChart = new Chart(
        document.getElementById("historyChart"), {
            type: "line",
            data: {
                labels: times,
                datasets: [{
                    label: sensorLabel,
                    data: values,
                    borderColor: "#46543e",
                    backgroundColor: "#849675",
                    pointRadius: 0
                }]
            }
        }
    );

    document.getElementById("historyStatus").textContent =
        `Displaying ${data.length} readings.`;
}

document.getElementById("scenarioFilter")
    .addEventListener("change", loadHistory);

document.getElementById("sensorFilter")
    .addEventListener("change", loadHistory);

loadSummary();
loadHistory();