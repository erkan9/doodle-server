// Copy this file to secrets.h (same folder) and fill in your own values.
// secrets.h is listed in .gitignore so it never gets uploaded.
#pragma once

const char* WIFI_SSID  = "YOUR_WIFI_NAME";
const char* WIFI_PASS  = "YOUR_WIFI_PASSWORD";
const char* MY_NAME    = "YOUR_NAME";               // shown on the page when you reply
const char* SECRET_KEY = "CHANGE_ME_RANDOM_KEY";    // links need ?k=this key to send doodles
const char* NTFY_TOPIC = "CHANGE_ME_PRIVATE_TOPIC"; // ntfy.sh topic for reply notifications

// Weather screen location (any town; coordinates from a map)
const char* TOWN = "Your town";
const float LAT = 0.0, LON = 0.0;
