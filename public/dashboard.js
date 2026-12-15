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
    "#52ad80",
    "#e4b64c",
    "#eb8a45",
    "#d95c59"
];

let historyChart;


// Get data from the server
async function getData(url) {
    const response = await fetch(url);
    return response.json();
}


// Create the two static charts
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

    // Update statistics
    document.getElementById("totalReadings").textContent =
        counts.reduce((total, count) => total + count, 0);

    document.getElementById("lowLightCount").textContent = counts[1];
    document.getElementById("intrusionCount").textContent = counts[2];
    document.getElementById("hazardCount").textContent = counts[3];


    // Static chart 1: Average light by scenario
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


    // Static chart 2: Scenario distribution
    new Chart(document.getElementById("scenarioChart"), {
        type: "doughnut",
        data: {
            labels: labels,
            datasets: [{
                data: counts,
                backgroundColor: colors
            }]
        }
    });

    document.getElementById("status").textContent =
        "Sensor data loaded successfully.";
}


// Create the dynamic chart
async function loadHistory() {

    const scenario =
        document.getElementById("scenarioFilter").value;

    const sensor =
        document.getElementById("sensorFilter").value;

    const data = await getData(
        `/api/readings?scenario=${scenario}`
    );

    // Display readings in chronological order
    data.reverse();

    const times = data.map(row =>
        new Date(row.received_at).toLocaleTimeString()
    );

    const values = data.map(row => Number(row[sensor]));

    const sensorLabel = sensor === "distance_cm"
        ? "Distance (cm)"
        : "Light Level";

    // Remove the previous chart before updating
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
                    borderColor: "#52ad80",
                    pointRadius: 0
                }]
            }
        }
    );

    document.getElementById("historyStatus").textContent =
        `Displaying ${data.length} readings.`;
}


// Update the dynamic chart when the user changes a filter
document.getElementById("scenarioFilter")
    .addEventListener("change", loadHistory);

document.getElementById("sensorFilter")
    .addEventListener("change", loadHistory);


// Load everything when the page opens
loadSummary();
loadHistory();