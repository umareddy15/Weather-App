/**
 * Skyline Weather App - Core JS Logic
 */

// WMO Weather Interpretation Codes Map
// Maps code -> { description, icon, theme }
const WEATHER_CODES = {
  0: { desc: 'Clear sky', icon: 'sun', theme: 'clear-day' },
  1: { desc: 'Mainly clear', icon: 'cloud-sun', theme: 'clear-day' },
  2: { desc: 'Partly cloudy', icon: 'cloud-sun', theme: 'clouds' },
  3: { desc: 'Overcast', icon: 'cloud', theme: 'clouds' },
  45: { desc: 'Foggy', icon: 'cloud-fog', theme: 'clouds' },
  48: { desc: 'Depositing rime fog', icon: 'cloud-fog', theme: 'clouds' },
  51: { desc: 'Light drizzle', icon: 'cloud-drizzle', theme: 'rain' },
  53: { desc: 'Moderate drizzle', icon: 'cloud-drizzle', theme: 'rain' },
  55: { desc: 'Dense drizzle', icon: 'cloud-drizzle', theme: 'rain' },
  56: { desc: 'Light freezing drizzle', icon: 'cloud-snow', theme: 'snow' },
  57: { desc: 'Dense freezing drizzle', icon: 'cloud-snow', theme: 'snow' },
  61: { desc: 'Slight rain', icon: 'cloud-rain', theme: 'rain' },
  63: { desc: 'Moderate rain', icon: 'cloud-rain', theme: 'rain' },
  65: { desc: 'Heavy rain', icon: 'cloud-rain', theme: 'rain' },
  66: { desc: 'Light freezing rain', icon: 'cloud-snow', theme: 'snow' },
  67: { desc: 'Heavy freezing rain', icon: 'cloud-snow', theme: 'snow' },
  71: { desc: 'Slight snow fall', icon: 'cloud-snow', theme: 'snow' },
  73: { desc: 'Moderate snow fall', icon: 'cloud-snow', theme: 'snow' },
  75: { desc: 'Heavy snow fall', icon: 'cloud-snow', theme: 'snow' },
  77: { desc: 'Snow grains', icon: 'cloud-snow', theme: 'snow' },
  80: { desc: 'Slight rain showers', icon: 'cloud-rain', theme: 'rain' },
  81: { desc: 'Moderate rain showers', icon: 'cloud-rain', theme: 'rain' },
  82: { desc: 'Violent rain showers', icon: 'cloud-rain', theme: 'rain' },
  85: { desc: 'Slight snow showers', icon: 'cloud-snow', theme: 'snow' },
  86: { desc: 'Heavy snow showers', icon: 'cloud-snow', theme: 'snow' },
  95: { desc: 'Thunderstorm', icon: 'cloud-lightning', theme: 'rain' },
  96: { desc: 'Thunderstorm with hail', icon: 'cloud-lightning', theme: 'rain' },
  99: { desc: 'Thunderstorm with heavy hail', icon: 'cloud-lightning', theme: 'rain' },
};

// Global App State
const state = {
  currentLocation: {
    name: 'Hanamkonda',
    country: 'India',
    latitude: 18.01009,
    longitude: 79.56936
  },
  weatherData: null,
  isCelsius: true,
  favorites: [],
  searchDebounceTimer: null
};

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
  loadSettings();
  initUIEventListeners();
  loadDefaultLocation();
  renderFavoritesList();
});

// Load Settings from LocalStorage
function loadSettings() {
  const savedUnit = localStorage.getItem('isCelsius');
  if (savedUnit !== null) {
    state.isCelsius = savedUnit === 'true';
  }
  updateUnitToggleUI();

  const savedFavs = localStorage.getItem('weatherFavorites');
  if (savedFavs) {
    try {
      state.favorites = JSON.parse(savedFavs);
    } catch (e) {
      state.favorites = [];
    }
  }

  // Ensure Hanamkonda, Karimnagar, and Hyderabad are in the favorites list
  const defaultLocations = [
    { name: 'Hanamkonda', country: 'India', latitude: 18.01009, longitude: 79.56936 },
    { name: 'Karimnagar', country: 'India', latitude: 18.43915, longitude: 79.12856 },
    { name: 'Hyderabad', country: 'India', latitude: 17.38405, longitude: 78.45636 }
  ];

  let hasMergedNewDefaults = false;
  defaultLocations.forEach(item => {
    const alreadyExists = state.favorites.some(
      fav => Math.abs(fav.latitude - item.latitude) < 0.01 && Math.abs(fav.longitude - item.longitude) < 0.01
    );
    if (!alreadyExists) {
      state.favorites.push(item);
      hasMergedNewDefaults = true;
    }
  });

  if (hasMergedNewDefaults || !savedFavs) {
    saveSettings();
  }
}

// Save Settings to LocalStorage
function saveSettings() {
  localStorage.setItem('isCelsius', state.isCelsius);
  localStorage.setItem('weatherFavorites', JSON.stringify(state.favorites));
}

// Initialise Event Listeners
function initUIEventListeners() {
  // Unit toggle elements
  const unitToggleBtn = document.getElementById('unit-toggle-btn');
  const unitContainer = document.querySelector('.unit-toggle');
  
  unitToggleBtn.addEventListener('click', toggleTempUnit);
  document.getElementById('unit-c').addEventListener('click', () => setTempUnit(true));
  document.getElementById('unit-f').addEventListener('click', () => setTempUnit(false));

  // Search input events
  const searchInput = document.getElementById('search-input');
  const clearSearchBtn = document.getElementById('clear-search');
  
  searchInput.addEventListener('input', (e) => {
    const query = e.target.value.trim();
    if (query.length > 0) {
      clearSearchBtn.classList.remove('hidden');
    } else {
      clearSearchBtn.classList.add('hidden');
      hideSuggestions();
    }
    
    // Debounce geocoding requests
    clearTimeout(state.searchDebounceTimer);
    state.searchDebounceTimer = setTimeout(() => {
      handleSearchAutocomplete(query);
    }, 300);
  });

  clearSearchBtn.addEventListener('click', () => {
    searchInput.value = '';
    clearSearchBtn.classList.add('hidden');
    hideSuggestions();
    searchInput.focus();
  });

  // Close suggestions when clicking outside
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.search-container')) {
      hideSuggestions();
    }
  });

  // Locate current GPS coordinates button
  document.getElementById('locate-btn').addEventListener('click', detectUserLocation);

  // Favorite button
  const favBtn = document.getElementById('favorite-btn');
  favBtn.addEventListener('click', toggleCurrentLocationFavorite);

  // Audio Toggle button
  const audioBtn = document.getElementById('audio-toggle-btn');
  audioBtn.addEventListener('click', () => {
    if (!soundscape) soundscape = new WeatherSoundscape();
    const currentTheme = getActiveThemeName();
    const isPlaying = soundscape.toggle(currentTheme);
    
    if (isPlaying) {
      audioBtn.classList.add('active');
      audioBtn.innerHTML = '<i data-lucide="volume-2"></i>';
    } else {
      audioBtn.classList.remove('active');
      audioBtn.innerHTML = '<i data-lucide="volume-x"></i>';
    }
    lucide.createIcons();
  });

  // Close Error Banner
  document.getElementById('close-error').addEventListener('click', () => {
    document.getElementById('error-banner').classList.add('hidden');
  });
}

// Load default weather
async function loadDefaultLocation() {
  toggleSkeletons(true);
  
  // Try to use last searched location from localStorage or default to Hanamkonda
  const savedLocation = localStorage.getItem('lastLocation');
  if (savedLocation) {
    try {
      state.currentLocation = JSON.parse(savedLocation);
    } catch (e) {
      // Keep Hanamkonda fallback
    }
  } else {
    state.currentLocation = {
      name: 'Hanamkonda',
      country: 'India',
      latitude: 18.01009,
      longitude: 79.56936
    };
  }

  fetchAndRenderWeather();
}

// Toggle Temperature Unit
function toggleTempUnit() {
  state.isCelsius = !state.isCelsius;
  saveSettings();
  updateUnitToggleUI();
  renderWeatherData();
}

function setTempUnit(isC) {
  if (state.isCelsius !== isC) {
    state.isCelsius = isC;
    saveSettings();
    updateUnitToggleUI();
    renderWeatherData();
  }
}

function updateUnitToggleUI() {
  const container = document.querySelector('.unit-toggle');
  const labelC = document.getElementById('unit-c');
  const labelF = document.getElementById('unit-f');

  if (state.isCelsius) {
    container.classList.remove('fahrenheit');
    labelC.classList.add('active');
    labelF.classList.remove('active');
  } else {
    container.classList.add('fahrenheit');
    labelC.classList.remove('active');
    labelF.classList.add('active');
  }
}

// Temp formatting helper
function formatTemp(celsius) {
  if (state.isCelsius) {
    return Math.round(celsius);
  } else {
    return Math.round((celsius * 9) / 5 + 32);
  }
}

// Debounced autocomplete search handler
async function handleSearchAutocomplete(query) {
  if (query.length < 2) {
    hideSuggestions();
    return;
  }

  try {
    const response = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=5&language=en&format=json`
    );
    const data = await response.json();
    
    if (data.results && data.results.length > 0) {
      renderSearchSuggestions(data.results);
    } else {
      renderNoSuggestions();
    }
  } catch (error) {
    console.error('Error fetching geocoding results:', error);
  }
}

function renderSearchSuggestions(results) {
  const suggestionsBox = document.getElementById('search-suggestions');
  suggestionsBox.innerHTML = '';
  suggestionsBox.classList.remove('hidden');

  results.forEach(city => {
    const name = city.name;
    const region = city.admin1 ? `${city.admin1}, ` : '';
    const country = city.country || '';
    const desc = `${region}${country}`;

    const div = document.createElement('div');
    div.className = 'suggestion-item';
    div.innerHTML = `
      <span class="suggestion-name">${name}</span>
      <span class="suggestion-sub">${desc}</span>
    `;
    div.addEventListener('click', () => {
      state.currentLocation = {
        name: name,
        country: country,
        latitude: city.latitude,
        longitude: city.longitude
      };
      
      localStorage.setItem('lastLocation', JSON.stringify(state.currentLocation));
      document.getElementById('search-input').value = '';
      document.getElementById('clear-search').classList.add('hidden');
      hideSuggestions();
      fetchAndRenderWeather();
    });
    
    suggestionsBox.appendChild(div);
  });
}

function renderNoSuggestions() {
  const suggestionsBox = document.getElementById('search-suggestions');
  suggestionsBox.innerHTML = `
    <div class="suggestion-item" style="cursor: default; pointer-events: none;">
      <span class="suggestion-name">No locations found</span>
      <span class="suggestion-sub">Try adjusting spelling</span>
    </div>
  `;
  suggestionsBox.classList.remove('hidden');
}

function hideSuggestions() {
  document.getElementById('search-suggestions').classList.add('hidden');
}

// Detect location via Geolocation API
function detectUserLocation() {
  if (!navigator.geolocation) {
    showErrorBanner("Geolocation is not supported by your browser.");
    return;
  }

  toggleSkeletons(true);

  navigator.geolocation.getCurrentPosition(
    async (position) => {
      const lat = position.coords.latitude;
      const lon = position.coords.longitude;

      try {
        // Reverse Geocoding using Nominatim (free, open source)
        const response = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=10`
        );
        const data = await response.json();
        
        let cityName = 'Current Location';
        let countryName = '';

        if (data.address) {
          cityName = data.address.city || data.address.town || data.address.village || data.address.county || 'Current Location';
          countryName = data.address.country || '';
        }

        state.currentLocation = {
          name: cityName,
          country: countryName,
          latitude: lat,
          longitude: lon
        };
        
        localStorage.setItem('lastLocation', JSON.stringify(state.currentLocation));
        fetchAndRenderWeather();
      } catch (e) {
        // Fallback to coordinates names if nominatim geocoding fails
        state.currentLocation = {
          name: `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`,
          country: 'Current Coordinates',
          latitude: lat,
          longitude: lon
        };
        fetchAndRenderWeather();
      }
    },
    (error) => {
      toggleSkeletons(false);
      let errorMsg = "Unable to retrieve your location.";
      if (error.code === error.PERMISSION_DENIED) {
        errorMsg = "Location permission denied. Please search for your city manually.";
      }
      showErrorBanner(errorMsg);
    },
    { timeout: 8000 }
  );
}

// Fetch weather details
async function fetchAndRenderWeather() {
  toggleSkeletons(true);
  document.getElementById('error-banner').classList.add('hidden');

  const { latitude, longitude } = state.currentLocation;

  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,rain,showers,snowfall,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m&hourly=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max&timezone=auto`;
    const response = await fetch(url);
    if (!response.ok) throw new Error("Weather service returned an error status.");
    
    state.weatherData = await response.json();
    renderWeatherData();
    updateFavoriteButtonUI();
  } catch (error) {
    console.error('Error fetching weather:', error);
    showErrorBanner("Could not fetch current weather data. Please check connection and try again.");
    toggleSkeletons(false);
  }
}

// Render dynamic data onto the dashboard
function renderWeatherData() {
  if (!state.weatherData) return;

  const current = state.weatherData.current;
  const daily = state.weatherData.daily;
  const hourly = state.weatherData.hourly;

  // 1. Theme and Theme Transitions
  const weatherCodeInfo = WEATHER_CODES[current.weather_code] || { desc: 'Unknown', icon: 'help-circle', theme: 'clouds' };
  let themeClass = `weather-theme-${weatherCodeInfo.theme}`;
  
  // Custom night adjustments for clear sky
  if (current.is_day === 0 && weatherCodeInfo.theme === 'clear-day') {
    themeClass = 'weather-theme-clear-night';
  }
  
  // Apply classes to body
  document.body.className = '';
  document.body.classList.add(themeClass);

  // 2. City Header Data
  document.getElementById('city-name').textContent = state.currentLocation.name;
  
  // Formatted Local Date
  const dateOptions = { weekday: 'long', month: 'short', day: 'numeric' };
  const formattedDate = new Date().toLocaleDateString('en-US', dateOptions);
  document.getElementById('current-date').textContent = formattedDate;

  // 3. Main Weather Info
  const tempVal = formatTemp(current.temperature_2m);
  document.getElementById('current-temp').textContent = tempVal;
  document.querySelector('.temp-unit').textContent = state.isCelsius ? '°C' : '°F';
  
  const feelsLikeVal = formatTemp(current.apparent_temperature);
  document.getElementById('temp-feels').textContent = `${feelsLikeVal}°`;
  
  const tempMinVal = formatTemp(daily.temperature_2m_min[0]);
  document.getElementById('temp-min').textContent = `${tempMinVal}°`;
  
  const tempMaxVal = formatTemp(daily.temperature_2m_max[0]);
  document.getElementById('temp-max').textContent = `${tempMaxVal}°`;

  // Set Large Weather Icon
  const weatherIconMain = document.getElementById('weather-icon-main');
  let iconName = weatherCodeInfo.icon;
  if (current.is_day === 0 && iconName === 'sun') iconName = 'moon';
  if (current.is_day === 0 && iconName === 'cloud-sun') iconName = 'cloud-moon';
  weatherIconMain.innerHTML = `<i data-lucide="${iconName}"></i>`;
  
  document.getElementById('weather-desc').textContent = weatherCodeInfo.desc;

  // 4. Metrics Grid Panel
  // Wind Speed and Compass
  const windSpd = current.wind_speed_10m;
  document.getElementById('wind-speed').textContent = `${Math.round(windSpd)} km/h`;
  const compassAngle = current.wind_direction_10m;
  document.getElementById('wind-compass').style.transform = `rotate(${compassAngle}deg)`;
  document.getElementById('wind-direction').textContent = getWindDirectionText(compassAngle);

  // Humidity
  const humidity = current.relative_humidity_2m;
  document.getElementById('humidity-value').textContent = `${humidity}%`;
  document.getElementById('humidity-progress').style.width = `${humidity}%`;

  // UV Index
  const uvIdx = daily.uv_index_max[0];
  document.getElementById('uv-value').textContent = uvIdx.toFixed(1);
  const uvBadge = document.getElementById('uv-level');
  uvBadge.textContent = getUVLevelText(uvIdx);
  uvBadge.className = `badge uv-${getUVLevelClass(uvIdx)}`;

  // Visibility
  // Visibility is given in meters by Open-Meteo, convert to km
  const visibilityMeters = current.visibility || 10000;
  const visibilityKm = (visibilityMeters / 1000).toFixed(1);
  document.getElementById('visibility-value').textContent = `${visibilityKm} km`;
  document.getElementById('visibility-status').textContent = getVisibilityStatus(visibilityKm);

  // Pressure
  const pressure = current.pressure_msl;
  document.getElementById('pressure-value').textContent = `${Math.round(pressure)} hPa`;
  document.getElementById('pressure-status').textContent = getPressureStatus(pressure);

  // Sunrise / Sunset
  const sunriseStr = new Date(daily.sunrise[0]).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
  const sunsetStr = new Date(daily.sunset[0]).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
  document.getElementById('sunrise-time').textContent = sunriseStr;
  document.getElementById('sunset-time').textContent = sunsetStr;

  const sunriseDate = new Date(daily.sunrise[0]);
  const sunsetDate = new Date(daily.sunset[0]);
  const diffMs = sunsetDate - sunriseDate;
  const diffHrs = Math.floor(diffMs / 3600000);
  const diffMins = Math.round((diffMs % 3600000) / 60000);
  document.getElementById('day-length').textContent = `${diffHrs}h ${diffMins}m daylight`;

  // 5. Hourly Forecast list & chart
  renderHourlyForecast(hourly);

  // 6. 7-Day Forecast list
  render7DayForecast(daily);

  // Unique Hanamkonda heritage card toggle
  const isHanamkonda = state.currentLocation.name.toLowerCase().includes('hanamkonda');
  const heritageCard = document.getElementById('heritage-card');
  if (isHanamkonda) {
    heritageCard.classList.remove('hidden');
  } else {
    heritageCard.classList.add('hidden');
  }

  // Live Soundscape auto-sync
  if (soundscape && soundscape.isPlaying) {
    soundscape.updateSoundscape(getActiveThemeName());
  }

  // Re-trigger Lucide Icons instantiation
  lucide.createIcons();

  // Stop Skeletons Load Screen
  toggleSkeletons(false);
}

// Wind direction text helper
function getWindDirectionText(angle) {
  const directions = ['North', 'North-East', 'East', 'South-East', 'South', 'South-West', 'West', 'North-West'];
  const index = Math.round(((angle % 360) / 45)) % 8;
  return directions[index];
}

// UV ranges
function getUVLevelText(uv) {
  if (uv <= 2) return 'Low';
  if (uv <= 5) return 'Moderate';
  if (uv <= 7) return 'High';
  if (uv <= 10) return 'Very High';
  return 'Extreme';
}

function getUVLevelClass(uv) {
  if (uv <= 2) return 'low';
  if (uv <= 5) return 'mod';
  if (uv <= 7) return 'high';
  return 'ex';
}

// Visibility ranges
function getVisibilityStatus(visibilityKm) {
  if (visibilityKm >= 10) return 'Excellent';
  if (visibilityKm >= 5) return 'Good';
  if (visibilityKm >= 2) return 'Moderate';
  return 'Poor / Fog';
}

// Pressure ranges
function getPressureStatus(hPa) {
  if (hPa < 1009) return 'Low Pressure';
  if (hPa > 1022) return 'High Pressure';
  return 'Normal';
}

// Render Hourly scrolling list & plots line chart
function renderHourlyForecast(hourly) {
  const hourlyList = document.getElementById('hourly-list');
  hourlyList.innerHTML = '';

  // Get index of the current hour
  const currentHour = new Date().getHours();
  
  // Show next 24 hours starting from the current hour
  const hoursToShow = 24;
  const hourlyTemps = [];
  const points = [];

  for (let i = currentHour; i < currentHour + hoursToShow; i++) {
    if (i >= hourly.time.length) break;

    const time = new Date(hourly.time[i]);
    const formattedTime = time.toLocaleTimeString('en-US', { hour: 'numeric', hour12: true });
    
    // Save temps for drawing graph later
    const tempC = hourly.temperature_2m[i];
    hourlyTemps.push(tempC);

    const code = hourly.weather_code[i];
    const codeInfo = WEATHER_CODES[code] || { icon: 'help-circle' };
    const tempFormatted = formatTemp(tempC);

    const div = document.createElement('div');
    div.className = 'hourly-item';
    div.innerHTML = `
      <span class="hourly-time">${formattedTime}</span>
      <div class="hourly-icon"><i data-lucide="${codeInfo.icon}"></i></div>
      <span class="hourly-temp">${tempFormatted}°</span>
    `;
    
    hourlyList.appendChild(div);
  }

  // Draw the SVG chart line
  const svg = document.getElementById('hourly-svg-chart');
  const linePath = document.getElementById('chart-line-path');
  const fillPath = document.getElementById('chart-fill-path');

  const maxTemp = Math.max(...hourlyTemps);
  const minTemp = Math.min(...hourlyTemps);
  const tempRange = maxTemp - minTemp || 1;

  const svgWidth = 1000;
  const svgHeight = 110;
  const yPadding = 15;

  const spacing = svgWidth / (hoursToShow - 1);

  hourlyTemps.forEach((temp, idx) => {
    const x = idx * spacing;
    // Scale y coordinates inversely (since SVG y starts at 0 at the top)
    const y = yPadding + (1 - (temp - minTemp) / tempRange) * (svgHeight - 2 * yPadding);
    points.push({ x, y });
  });

  // Calculate smooth curves
  const bezierPath = getBezierPath(points);
  linePath.setAttribute('d', bezierPath);

  // Close path for the gradient fill
  const closedPath = `${bezierPath} L ${svgWidth} ${svgHeight} L 0 ${svgHeight} Z`;
  fillPath.setAttribute('d', closedPath);
}

// Generate bezier coordinates for a smooth curve
function getBezierPath(points) {
  if (points.length === 0) return '';
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cpX1 = p0.x + (p1.x - p0.x) / 2;
    const cpY1 = p0.y;
    const cpX2 = p0.x + (p1.x - p0.x) / 2;
    const cpY2 = p1.y;
    d += ` C ${cpX1} ${cpY1}, ${cpX2} ${cpY2}, ${p1.x} ${p1.y}`;
  }
  return d;
}

// Render 7-day forecast
function render7DayForecast(daily) {
  const dailyList = document.getElementById('daily-list');
  dailyList.innerHTML = '';

  const dayCount = 7;
  
  // Collect min and max to scale the range bars globally
  const globalMin = Math.min(...daily.temperature_2m_min.slice(0, dayCount));
  const globalMax = Math.max(...daily.temperature_2m_max.slice(0, dayCount));
  const globalRange = globalMax - globalMin || 1;

  const weekdayOptions = { weekday: 'short' };

  for (let i = 0; i < dayCount; i++) {
    const date = new Date(daily.time[i]);
    
    // Label today or tomorrow
    let dayLabel = date.toLocaleDateString('en-US', weekdayOptions);
    const today = new Date();
    if (date.toDateString() === today.toDateString()) {
      dayLabel = 'Today';
    }

    const code = daily.weather_code[i];
    const codeInfo = WEATHER_CODES[code] || { desc: 'Unknown', icon: 'help-circle' };
    
    const minTempC = daily.temperature_2m_min[i];
    const maxTempC = daily.temperature_2m_max[i];
    const formattedMin = formatTemp(minTempC);
    const formattedMax = formatTemp(maxTempC);

    // Apple-style relative bar layout calculation
    const leftPercentage = ((minTempC - globalMin) / globalRange) * 100;
    const widthPercentage = ((maxTempC - minTempC) / globalRange) * 100;

    const div = document.createElement('div');
    div.className = 'daily-row';

    let dotHTML = '';
    
    // If it's today, show a relative indicator dot of the current temperature
    if (i === 0 && state.weatherData.current) {
      const currentC = state.weatherData.current.temperature_2m;
      // Cap today's current between today's min and max
      const cappedCurrent = Math.max(minTempC, Math.min(maxTempC, currentC));
      const currentPct = ((cappedCurrent - minTempC) / (maxTempC - minTempC || 1)) * 100;
      dotHTML = `<div class="daily-range-dot" style="left: ${currentPct}%;"></div>`;
    }

    div.innerHTML = `
      <span class="daily-day">${dayLabel}</span>
      <div class="daily-icon" title="${codeInfo.desc}">
        <i data-lucide="${codeInfo.icon}"></i>
      </div>
      <div class="daily-temp-range">
        <div class="daily-range-bar-wrapper">
          <div class="daily-range-bar" style="left: ${leftPercentage}%; width: ${widthPercentage}%;">
            ${dotHTML}
          </div>
        </div>
      </div>
      <div class="daily-temps">
        <span class="daily-temp-min">${formattedMin}°</span>
        <span class="daily-temp-max">${formattedMax}°</span>
      </div>
    `;

    dailyList.appendChild(div);
  }
}

// Star favorite button handler
function toggleCurrentLocationFavorite() {
  const loc = state.currentLocation;
  const index = state.favorites.findIndex(
    fav => fav.latitude === loc.latitude && fav.longitude === loc.longitude
  );

  if (index >= 0) {
    state.favorites.splice(index, 1);
  } else {
    state.favorites.push({
      name: loc.name,
      country: loc.country,
      latitude: loc.latitude,
      longitude: loc.longitude
    });
  }

  saveSettings();
  updateFavoriteButtonUI();
  renderFavoritesList();
}

function updateFavoriteButtonUI() {
  const loc = state.currentLocation;
  const isSaved = state.favorites.some(
    fav => fav.latitude === loc.latitude && fav.longitude === loc.longitude
  );

  const favBtn = document.getElementById('favorite-btn');
  if (isSaved) {
    favBtn.classList.add('saved');
    favBtn.title = 'Remove from saved locations';
  } else {
    favBtn.classList.remove('saved');
    favBtn.title = 'Save this location';
  }
}

// Render bookmarks side list (sidebar)
async function renderFavoritesList() {
  const favsList = document.getElementById('favorites-list');
  favsList.innerHTML = '';

  if (state.favorites.length === 0) {
    favsList.innerHTML = `<div class="no-favorites">No saved locations yet. Click the star on any city to pin it!</div>`;
    return;
  }

  state.favorites.forEach((fav, idx) => {
    const item = document.createElement('div');
    item.className = 'favorite-item';
    
    // Set a loading text
    item.innerHTML = `
      <div class="favorite-item-info">
        <span class="favorite-item-city">${fav.name}</span>
        <span class="favorite-item-country">${fav.country}</span>
      </div>
      <div class="favorite-item-weather" id="fav-weather-${idx}">
        <span class="favorite-item-temp">--°</span>
      </div>
      <button class="delete-fav-btn" title="Delete bookmark" data-idx="${idx}">
        <i data-lucide="trash-2" style="width: 14px; height: 14px;"></i>
      </button>
    `;

    // Clicking on item loads its weather
    item.addEventListener('click', (e) => {
      // Don't trigger if click was on the delete button
      if (e.target.closest('.delete-fav-btn')) return;

      state.currentLocation = fav;
      localStorage.setItem('lastLocation', JSON.stringify(state.currentLocation));
      fetchAndRenderWeather();
    });

    // Delete handler
    item.querySelector('.delete-fav-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      state.favorites.splice(idx, 1);
      saveSettings();
      renderFavoritesList();
      updateFavoriteButtonUI();
    });

    favsList.appendChild(item);

    // Async load temperatures of bookmarks for sidebar view
    fetchFavWeather(fav, idx);
  });

  lucide.createIcons();
}

async function fetchFavWeather(fav, index) {
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${fav.latitude}&longitude=${fav.longitude}&current=temperature_2m,weather_code&timezone=auto`;
    const response = await fetch(url);
    if (!response.ok) return;
    const data = await response.json();
    
    const weatherContainer = document.getElementById(`fav-weather-${index}`);
    if (weatherContainer) {
      const codeInfo = WEATHER_CODES[data.current.weather_code] || { icon: 'help-circle' };
      const formattedT = formatTemp(data.current.temperature_2m);
      
      weatherContainer.innerHTML = `
        <span class="favorite-item-temp">${formattedT}°</span>
        <i data-lucide="${codeInfo.icon}" style="width: 18px; height: 18px;"></i>
      `;
      lucide.createIcons();
    }
  } catch (err) {
    console.error('Error fetching sidebar favorite weather:', err);
  }
}

// Toggles skeleton loading state visibility
function toggleSkeletons(isLoading) {
  const cards = document.querySelectorAll('.card, .metric-card');
  cards.forEach(card => {
    if (isLoading) {
      card.classList.add('loading');
    } else {
      card.classList.remove('loading');
    }
  });
}

// Display error bar at the top
function showErrorBanner(msg) {
  const banner = document.getElementById('error-banner');
  const message = document.getElementById('error-message');
  message.textContent = msg;
  banner.classList.remove('hidden');
}

// Global Soundscape State Variable
let soundscape = null;

// Get Active Weather Soundscape Theme Name
function getActiveThemeName() {
  if (!state.weatherData) return 'clouds';
  const current = state.weatherData.current;
  const weatherCodeInfo = WEATHER_CODES[current.weather_code] || { theme: 'clouds' };
  let theme = weatherCodeInfo.theme;
  if (current.is_day === 0 && theme === 'clear-day') {
    theme = 'clear-night';
  }
  return theme;
}

// Dynamic Web Audio Soundscape Synthesizer Class
class WeatherSoundscape {
  constructor() {
    this.ctx = null;
    this.sources = {};
    this.gains = {};
    this.filters = {};
    this.isPlaying = false;
    this.currentTheme = null;
  }

  init() {
    if (this.ctx) return;
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    
    // Create master gain
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.55; // volume
    this.masterGain.connect(this.ctx.destination);

    // Setup Noise sources for Rain and Wind
    this.setupNoiseSources();
    
    // Setup Crickets Synthesizer
    this.setupCrickets();

    // Setup Sunny Chimes Synthesizer
    this.setupChimes();
  }

  createNoiseBuffer() {
    const bufferSize = 2 * this.ctx.sampleRate;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = Math.random() * 2 - 1;
    }
    return noiseBuffer;
  }

  setupNoiseSources() {
    const buffer = this.createNoiseBuffer();

    // Rain
    const rainSource = this.ctx.createBufferSource();
    rainSource.buffer = buffer;
    rainSource.loop = true;
    
    const rainFilter = this.ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 750;
    rainFilter.Q.value = 1.0;

    const rainGain = this.ctx.createGain();
    rainGain.gain.value = 0;

    rainSource.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(this.masterGain);

    this.sources.rain = rainSource;
    this.filters.rain = rainFilter;
    this.gains.rain = rainGain;

    // Wind
    const windSource = this.ctx.createBufferSource();
    windSource.buffer = buffer;
    windSource.loop = true;

    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 400;
    windFilter.Q.value = 2.0;

    const windGain = this.ctx.createGain();
    windGain.gain.value = 0;

    windSource.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(this.masterGain);

    this.sources.wind = windSource;
    this.filters.wind = windFilter;
    this.gains.wind = windGain;

    // Start buffer sources
    rainSource.start(0);
    windSource.start(0);

    // Modulate wind frequency for gusts (LFO)
    this.modulateWind();
  }

  modulateWind() {
    const sweep = () => {
      if (!this.isPlaying) return;
      const t = this.ctx.currentTime;
      const targetFreq = 180 + Math.random() * 400; // gust frequency range
      const targetGain = 0.05 + Math.random() * 0.25; // gust intensity
      this.filters.wind.frequency.exponentialRampToValueAtTime(targetFreq, t + 2);
      this.gains.wind.gain.linearRampToValueAtTime(
        this.currentTheme === 'rain' || this.currentTheme === 'clouds' ? targetGain : 0, t + 2
      );
      setTimeout(sweep, 2500);
    };
    setTimeout(sweep, 100);
  }

  setupCrickets() {
    this.gains.crickets = this.ctx.createGain();
    this.gains.crickets.gain.value = 0;
    this.gains.crickets.connect(this.masterGain);

    const playCricketChirp = () => {
      if (!this.isPlaying) return;
      
      const t = this.ctx.currentTime;
      if (this.currentTheme === 'clear-night') {
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = 4200;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 4200;
        filter.Q.value = 10;

        const gainNode = this.ctx.createGain();
        gainNode.gain.setValueAtTime(0, t);
        
        const chirpLen = 0.04;
        const gap = 0.06;
        for (let i = 0; i < 3; i++) {
          const start = t + i * (chirpLen + gap);
          gainNode.gain.setValueAtTime(0, start);
          gainNode.gain.linearRampToValueAtTime(0.08, start + 0.01);
          gainNode.gain.exponentialRampToValueAtTime(0.0001, start + chirpLen);
        }

        osc.connect(filter);
        filter.connect(gainNode);
        gainNode.connect(this.gains.crickets);

        osc.start(t);
        osc.stop(t + 0.5);
      }
      setTimeout(playCricketChirp, 1000 + Math.random() * 800);
    };

    setTimeout(playCricketChirp, 100);
  }

  setupChimes() {
    this.gains.chimes = this.ctx.createGain();
    this.gains.chimes.gain.value = 0;
    this.gains.chimes.connect(this.masterGain);

    const playRandomChime = () => {
      if (!this.isPlaying) return;

      const t = this.ctx.currentTime;
      if (this.currentTheme === 'clear-day') {
        const frequencies = [880, 987.77, 1046.50, 1174.66, 1318.51, 1567.98];
        const randomFreq = frequencies[Math.floor(Math.random() * frequencies.length)];

        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(randomFreq, t);

        const gainNode = this.ctx.createGain();
        gainNode.gain.setValueAtTime(0, t);
        gainNode.gain.linearRampToValueAtTime(0.05, t + 0.05);
        gainNode.gain.exponentialRampToValueAtTime(0.0001, t + 2.5);

        osc.connect(gainNode);
        gainNode.connect(this.gains.chimes);

        osc.start(t);
        osc.stop(t + 3);
      }
      
      setTimeout(playRandomChime, 4000 + Math.random() * 4000);
    };

    setTimeout(playRandomChime, 100);
  }

  updateSoundscape(theme) {
    this.currentTheme = theme;
    if (!this.isPlaying) return;

    const t = this.ctx.currentTime;
    
    if (theme === 'rain') {
      this.gains.rain.gain.linearRampToValueAtTime(0.35, t + 2);
      this.gains.wind.gain.linearRampToValueAtTime(0.1, t + 2);
      this.gains.crickets.gain.linearRampToValueAtTime(0, t + 1);
      this.gains.chimes.gain.linearRampToValueAtTime(0, t + 1);
    } else if (theme === 'clouds') {
      this.gains.rain.gain.linearRampToValueAtTime(0, t + 2);
      this.gains.wind.gain.linearRampToValueAtTime(0.18, t + 2);
      this.gains.crickets.gain.linearRampToValueAtTime(0, t + 1);
      this.gains.chimes.gain.linearRampToValueAtTime(0, t + 1);
    } else if (theme === 'clear-night') {
      this.gains.rain.gain.linearRampToValueAtTime(0, t + 1);
      this.gains.wind.gain.linearRampToValueAtTime(0.02, t + 2);
      this.gains.crickets.gain.linearRampToValueAtTime(1.0, t + 2);
      this.gains.chimes.gain.linearRampToValueAtTime(0, t + 1);
    } else if (theme === 'clear-day') {
      this.gains.rain.gain.linearRampToValueAtTime(0, t + 1);
      this.gains.wind.gain.linearRampToValueAtTime(0.01, t + 2);
      this.gains.crickets.gain.linearRampToValueAtTime(0, t + 1);
      this.gains.chimes.gain.linearRampToValueAtTime(1.0, t + 2);
    } else {
      this.gains.rain.gain.linearRampToValueAtTime(0, t + 1);
      this.gains.wind.gain.linearRampToValueAtTime(0.04, t + 2);
      this.gains.crickets.gain.linearRampToValueAtTime(0, t + 1);
      this.gains.chimes.gain.linearRampToValueAtTime(0, t + 1);
    }
  }

  toggle(theme) {
    this.init();
    
    if (this.isPlaying) {
      this.isPlaying = false;
      this.ctx.suspend();
    } else {
      this.isPlaying = true;
      this.ctx.resume();
      this.updateSoundscape(theme);
    }
    
    return this.isPlaying;
  }
}
