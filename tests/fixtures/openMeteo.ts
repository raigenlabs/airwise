/** Recorded Open-Meteo geocoding and air quality API response fixtures. */

export const OPEN_METEO_GEOCODE_FIXTURE = {
  results: [
    {
      id: 1273294,
      name: "Delhi",
      latitude: 28.65195,
      longitude: 77.23149,
      elevation: 227.0,
      feature_code: "PPLA",
      country_code: "IN",
      timezone: "Asia/Kolkata",
      country: "India",
      admin1: "National Capital Territory of Delhi",
    },
  ],
  generationtime_ms: 0.11,
};

export const OPEN_METEO_AIR_QUALITY_FIXTURE = {
  latitude: 28.6,
  longitude: 77.2,
  utc_offset_seconds: 19800,
  timezone: "Asia/Kolkata",
  timezone_abbreviation: "GMT+5:30",
  current: {
    time: "2026-11-29T08:30",
    interval: 3600,
    us_aqi: 226,
    pm2_5: 162.5,
    pm10: 164.8,
    nitrogen_dioxide: 105.7,
    ozone: 68.0,
  },
  hourly: {
    time: Array.from({ length: 48 }, (_, i) => {
      const day = i < 24 ? "2026-11-29" : "2026-11-30";
      const hr = String(i % 24).padStart(2, "0");
      return `${day}T${hr}:00`;
    }),
    us_aqi: Array.from({ length: 48 }, (_, i) => {
      const hr = i % 24;
      if (hr === 13 || hr === 14) return 115;
      if (hr === 7 || hr === 8) return 245;
      return 185;
    }),
  },
};
