#include <WiFiNINA.h>
#include "arduino_secrets.example.h"

char ssid[] = SECRET_SSID;
char pass[] = SECRET_PASS;

char server[] = "13.184.250.136";
const int SERVER_PORT = 3000;

// Sensor pins
const int TRIG_PIN = 9;
const int ECHO_PIN = 10;
const int LIGHT_PIN = A0;

// Sensor thresholds
const float DISTANCE_THRESHOLD = 30.0;
const int LIGHT_THRESHOLD = 300;

WiFiClient client;


void setup() {

  Serial.begin(9600);

  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  pinMode(LIGHT_PIN, INPUT);

  digitalWrite(TRIG_PIN, LOW);

  connectToWiFi();
}


void loop() {

  // Reconnect if Wi-Fi disconnects
  if (WiFi.status() != WL_CONNECTED) {

    Serial.println("Wi-Fi disconnected.");

    if (!connectToWiFi()) {
      delay(10000);
      return;
    }
  }

  // Read both sensors
  float distanceCm = readDistanceCm();
  int lightLevel = analogRead(LIGHT_PIN);

  if (distanceCm < 0) {
    Serial.println("Invalid distance reading.");
    delay(1000);
    return;
  }

  // Determine scenario
  String scenario = "normal";

  if (distanceCm <= DISTANCE_THRESHOLD &&
      lightLevel < LIGHT_THRESHOLD) {

    scenario = "combined_hazard";

  } else if (distanceCm <= DISTANCE_THRESHOLD) {

    scenario = "intrusion";

  } else if (lightLevel < LIGHT_THRESHOLD) {

    scenario = "low_light";
  }

  // Display readings
  Serial.print("Distance: ");
  Serial.print(distanceCm);
  Serial.println(" cm");

  Serial.print("Light level: ");
  Serial.println(lightLevel);

  Serial.print("Scenario: ");
  Serial.println(scenario);

  // Build JSON
  String jsonData = "{\"deviceId\":\"arduino-01\"";

  jsonData += ",\"distance_cm\":";
  jsonData += String(distanceCm, 2);

  jsonData += ",\"light_level\":";
  jsonData += String(lightLevel);

  jsonData += ",\"scenario\":\"";
  jsonData += scenario;
  jsonData += "\"}";

  // Send readings to AWS
  sendSensorData(jsonData);

  Serial.println("------------------------");

  // Collect readings faster
  delay(2000);
}


// Connect to Wi-Fi
bool connectToWiFi() {

  if (WiFi.status() == WL_CONNECTED) {
    return true;
  }

  client.stop();

  Serial.println("Connecting to Wi-Fi...");

  int status = WiFi.begin(ssid, pass);

  Serial.print("Connection status: ");
  Serial.println(status);

  if (status == WL_CONNECTED) {

    Serial.println("Wi-Fi connected!");

    Serial.print("IP address: ");
    Serial.println(WiFi.localIP());

    Serial.print("Signal strength (RSSI): ");
    Serial.print(WiFi.RSSI());
    Serial.println(" dBm");

    return true;
  }

  Serial.println("Wi-Fi connection failed.");

  return false;
}


// Send HTTP POST request
void sendSensorData(String jsonData) {

  client.stop();

  Serial.println("Connecting to server...");

  if (!client.connect(server, SERVER_PORT)) {

    Serial.println("Server connection failed.");

    client.stop();

    return;
  }

  Serial.println("Server connected!");

  client.println("POST /api/sensor HTTP/1.1");

  client.print("Host: ");
  client.print(server);
  client.print(":");
  client.println(SERVER_PORT);

  client.println("Content-Type: application/json");

  client.print("Content-Length: ");
  client.println(jsonData.length());

  client.println("Connection: close");
  client.println();

  client.print(jsonData);

  Serial.print("Sent: ");
  Serial.println(jsonData);

  Serial.println("Waiting for server response...");

  unsigned long started = millis();

  while ((client.connected() || client.available()) &&
         millis() - started < 8000UL) {

    while (client.available()) {
      Serial.write(client.read());
    }

    delay(1);
  }

  client.stop();

  Serial.println();
  Serial.println("Connection closed.");
}


// Read ultrasonic sensor
float readDistanceCm() {

  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);

  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);

  digitalWrite(TRIG_PIN, LOW);

  unsigned long duration =
    pulseIn(ECHO_PIN, HIGH, 30000UL);

  if (duration == 0) {
    return -1;
  }

  return duration * 0.0343f / 2.0f;
}