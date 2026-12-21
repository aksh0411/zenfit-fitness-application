document.addEventListener("DOMContentLoaded", function () {
    "use strict";

    /* =====================================================
       DOM HELPERS
    ===================================================== */
    function $(id) {
        return document.getElementById(id);
    }

    /* =====================================================
       PROFILE & SIDEBAR LOGIC
    ===================================================== */
    const DEFAULT_PROFILE = {
        name: "User",
        email: "user@zenfit.com"
    };

    function loadProfile() {
        try {
            const saved = zenfitStorage.getItem("zenfitProfile");
            const activeUser = JSON.parse(zenfitStorage.getItem("zenfit_user") || "null");
            let merged = saved ? JSON.parse(saved) : DEFAULT_PROFILE;
            if (activeUser) {
                merged.name = activeUser.fullName || activeUser.name || merged.name;
                merged.email = activeUser.email || merged.email;
                merged.weight = activeUser.weight || merged.weight;
            }
            return merged;
        } catch (e) {
            return DEFAULT_PROFILE;
        }
    }

    const profile = loadProfile();

    function getProfileWeightKg() {
        const weight = Number(profile.weight);
        return Number.isFinite(weight) && weight >= 30 && weight <= 300
            ? weight
            : null;
    }

    function getGpsMet(speedKmh) {
        if (speedKmh < 4) return 3.0;
        if (speedKmh < 4.8) return 3.5;
        if (speedKmh < 5.6) return 3.8;
        if (speedKmh < 6.4) return 4.8;
        if (speedKmh < 7.2) return 5.8;
        if (speedKmh < 8.0) return 6.8;
        if (speedKmh < 8.8) return 7.5;
        if (speedKmh < 10.2) return 8.5;
        if (speedKmh < 11.0) return 9.0;
        if (speedKmh < 11.7) return 9.3;
        if (speedKmh < 12.9) return 10.5;
        return 11.0;
    }

    function estimateGpsCalories(durationSeconds, averageSpeedKmh) {
        const weightKg = getProfileWeightKg();
        if (!weightKg || durationSeconds <= 0) return 0;

        const durationMinutes = durationSeconds / 60;
        const met = getGpsMet(averageSpeedKmh);
        return Math.round(met * 3.5 * weightKg / 200 * durationMinutes);
    }

    function getInitials(name) {
        if (!name || !name.trim()) return "U";
        const parts = name.trim().split(/\s+/).filter(Boolean);
        if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
        return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
    }

    function updateProfileUI() {
        const displayName = profile.name || "User";
        const initials = getInitials(displayName);
        if ($("headerAvatarText")) $("headerAvatarText").textContent = initials;
        if ($("sidebarAvatar")) $("sidebarAvatar").textContent = initials;
        if ($("sidebarUserName")) $("sidebarUserName").textContent = displayName;
        if ($("sidebarUserEmail")) $("sidebarUserEmail").textContent = profile.email || "ZenFit Member";
    }

    // Sidebar toggles
    const sidebar = $("sidebar");
    const sidebarOverlay = $("sidebarOverlay");
    const hamburgerBtn = $("hamburgerBtn");
    const sidebarClose = $("sidebarClose");

    function openSidebar() {
        if (sidebar) sidebar.classList.add("open");
        if (sidebarOverlay) sidebarOverlay.classList.add("open");
        document.body.classList.add("sidebar-open");
    }

    function closeSidebar() {
        if (sidebar) sidebar.classList.remove("open");
        if (sidebarOverlay) sidebarOverlay.classList.remove("open");
        document.body.classList.remove("sidebar-open");
    }

    if (hamburgerBtn) hamburgerBtn.addEventListener("click", openSidebar);
    if (sidebarClose) sidebarClose.addEventListener("click", closeSidebar);
    if (sidebarOverlay) sidebarOverlay.addEventListener("click", closeSidebar);

    if ($("menuLogout")) {
        $("menuLogout").addEventListener("click", function (e) {
            e.preventDefault();
            if (confirm("Are you sure you want to logout?")) {
                logoutZenfit();
            }
        });
    }

    updateProfileUI();

    /* =====================================================
       GPS TRACKING CORE
    ===================================================== */
    let map = null;
    let polyline = null;
    let userMarker = null;
    let startMarker = null;
    let accuracyCircle = null;

    let paused = false, resumePoint = false;
    let isTracking = false;
    let watchId = null;
    let simInterval = null;
    let timerInterval = null;

    let routePoints = []; // [{lat, lng, timestamp, speed}]
    let totalDistanceMeters = 0;
    let startTime = null;
    let elapsedSeconds = 0;
    let currentSpeedKmh = 0;

    const DEFAULT_CENTER = [28.6139, 77.2090]; // Default fallback location

    // Banner message helper
    function showBanner(msg, type = "info") {
        const banner = $("gpsStatusBanner");
        const icon = $("gpsBannerIcon");
        const msgEl = $("gpsBannerMsg");
        if (!banner || !msgEl) return;

        banner.className = `gps-banner show ${type}`;
        if (icon) {
            icon.textContent = type === "warning" ? "⚠️" : type === "error" ? "❌" : "ℹ️";
        }
        msgEl.textContent = msg;
    }

    function hideBanner() {
        const banner = $("gpsStatusBanner");
        if (banner) banner.className = "gps-banner";
    }

    // Initialize Map
    function initMap() {
        if (typeof L === "undefined") {
            showBanner("Leaflet library not loaded. Please refresh.", "error");
            return;
        }

        const mapEl = $("map");
        if (!mapEl) return;

        // Prevent duplicate initialization error
        if (map !== null) {
            try { map.remove(); } catch(e) {}
            map = null;
        }

        try {
            map = L.map("map", {
                zoomControl: true
            }).setView(DEFAULT_CENTER, 15);

            L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
                maxZoom: 19,
                subdomains: ["a", "b", "c"],
                attribution: "© OpenStreetMap contributors"
            }).addTo(map);

            polyline = L.polyline([], {
                color: "#00BCD4",
                weight: 5,
                opacity: 0.9,
                lineJoin: "round"
            }).addTo(map);

            // Ensure map recalculates size properly after rendering across all device scales & orientations
            [100, 300, 600, 1200].forEach(function (delay) {
                setTimeout(function () {
                    if (map) map.invalidateSize();
                }, delay);
            });

            // Attempt initial location centering
            if ("geolocation" in navigator) {
                navigator.geolocation.getCurrentPosition(
                    function (pos) {
                        const lat = pos.coords.latitude;
                        const lng = pos.coords.longitude;
                        if (map) map.setView([lat, lng], 16);
                        if (!userMarker && map) {
                            userMarker = L.circleMarker([lat, lng], {
                                radius: 8,
                                fillColor: "#00BCD4",
                                color: "#FFFFFF",
                                weight: 3,
                                fillOpacity: 1
                            }).addTo(map).bindPopup("Current Position");
                        } else if (userMarker) {
                            userMarker.setLatLng([lat, lng]);
                        }
                    },
                    function (err) {
                        console.log("Initial geolocation fallback used.");
                    },
                    { enableHighAccuracy: true, timeout: 5000 }
                );
            }
        } catch (e) {
            console.error("Map initialization failed:", e);
        }
    }

    // Haversine distance calculation in meters
    function getHaversineDistance(lat1, lon1, lat2, lon2) {
        const R = 6371000; // Radius of Earth in meters
        const dLat = (lat2 - lat1) * Math.PI / 180;
        const dLon = (lon2 - lon1) * Math.PI / 180;
        const a =
            Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
    }

    function formatDuration(sec) {
        const m = Math.floor(sec / 60);
        const s = sec % 60;
        return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
    }

    function updateStatsUI(accuracyMeters = null) {
        if ($("statDistance")) {
            $("statDistance").textContent = totalDistanceMeters < 1000
                ? `${Math.round(totalDistanceMeters)} m`
                : `${(totalDistanceMeters / 1000).toFixed(2)} km`;
        }
        if ($("statDuration")) {
            $("statDuration").textContent = formatDuration(elapsedSeconds);
        }
        if ($("statCurrentSpeed")) {
            $("statCurrentSpeed").textContent = `${currentSpeedKmh.toFixed(1)} km/h`;
        }

        const avgSpeed = elapsedSeconds > 0 ? (totalDistanceMeters / elapsedSeconds) * 3.6 : 0;
        if ($("statAvgSpeed")) {
            $("statAvgSpeed").textContent = `${avgSpeed.toFixed(1)} km/h`;
        }

        if ($("statAccuracy") && accuracyMeters !== null) {
            $("statAccuracy").textContent = `±${Math.round(accuracyMeters)} m`;
        }
    }

    // Handle incoming position
    function addPosition(lat, lng, accuracy = 10, speedMps = 0, altitude = null) {
        if (!isTracking || paused) return;
        const point = {lat,lng};
        if (Number.isFinite(altitude)) point.altitude = altitude;
        if (resumePoint) point.newSegment = true;

        if (!resumePoint && routePoints.length > 0) {
            const prev = routePoints[routePoints.length - 1];
            const dist = getHaversineDistance(prev.lat, prev.lng, lat, lng);
            if (dist >= 0.5) {
                totalDistanceMeters += dist;
            }
        }
        resumePoint = false;
        routePoints.push(point);

        currentSpeedKmh = speedMps ? (speedMps * 3.6) : 0;

        // Keep tracking when the optional map library cannot load.
        if (!map || typeof L === 'undefined') {
            updateStatsUI(accuracy);
            return;
        }

        // Map updates
        const latLng = [lat, lng];
        if (polyline) polyline.addLatLng(latLng);

        // Start marker on first point
        if (routePoints.length === 1) {
            if (startMarker && map) map.removeLayer(startMarker);
            startMarker = L.circleMarker(latLng, {
                radius: 7,
                fillColor: "#10B981",
                color: "#FFFFFF",
                weight: 2,
                fillOpacity: 1
            }).addTo(map).bindPopup("Start Point");
        }

        // Single Current User Marker (Updated dynamically)
        if (!userMarker) {
            userMarker = L.circleMarker(latLng, {
                radius: 8,
                fillColor: "#00BCD4",
                color: "#FFFFFF",
                weight: 3,
                fillOpacity: 1
            }).addTo(map);
        } else {
            userMarker.setLatLng(latLng);
        }

        // Accuracy Circle
        if (!accuracyCircle) {
            accuracyCircle = L.circle(latLng, {
                radius: accuracy,
                color: "#00BCD4",
                fillColor: "#00BCD4",
                fillOpacity: 0.15,
                weight: 1
            }).addTo(map);
        } else {
            accuracyCircle.setLatLng(latLng);
            accuracyCircle.setRadius(accuracy);
        }

        if (map) map.panTo(latLng);
        updateStatsUI(accuracy);
    }

    // Start Simulation Fallback (for desktop testing without physical movement)
    let simulated = false;
    function startSimulatedTracking() {
        simulated = true;
        showBanner("Simulated GPS active (Demo Mode for route testing).", "info");
        let simLat = routePoints.length > 0 ? routePoints[routePoints.length - 1].lat : DEFAULT_CENTER[0];
        let simLng = routePoints.length > 0 ? routePoints[routePoints.length - 1].lng : DEFAULT_CENTER[1];

        simInterval = setInterval(() => {
            if (!isTracking) return;
            simLat += 0.00015 + (Math.random() * 0.00005);
            simLng += 0.00018 + (Math.random() * 0.00005);
            const simSpeedMps = 3.3 + (Math.random() * 0.5);
            addPosition(simLat, simLng, 5, simSpeedMps);
        }, 1500);
    }

    // Start Tracking
    function startTracking() {
        if (isTracking) return;

        simulated = false;
        paused = resumePoint = false;
        $("pauseBtn").disabled = false;
        $("pauseBtn").textContent = 'Pause';
        isTracking = true;
        routePoints = [];
        totalDistanceMeters = 0;
        elapsedSeconds = 0;
        startTime = Date.now();

        if (polyline) polyline.setLatLngs([]);
        if (startMarker && map) { map.removeLayer(startMarker); startMarker = null; }

        if ($("startBtn")) $("startBtn").disabled = true;
        if ($("stopBtn")) $("stopBtn").disabled = false;
        if ($("liveBadge")) $("liveBadge").style.display = "inline-flex";
        if ($("routeSummaryCard")) $("routeSummaryCard").style.display = "none";

        hideBanner();

        // Timer interval
        timerInterval = setInterval(() => {
            if (paused) return;
            elapsedSeconds++;
            updateStatsUI();
        }, 1000);

        if ("geolocation" in navigator) {
            showBanner("Acquiring GPS Signal...", "info");
            watchId = navigator.geolocation.watchPosition(
                function (pos) {
                    hideBanner();
                    const lat = pos.coords.latitude;
                    const lng = pos.coords.longitude;
                    const acc = pos.coords.accuracy || 10;
                    const spd = pos.coords.speed || 0;
                    addPosition(lat, lng, acc, spd, pos.coords.altitude);
                },
                function (err) {
                    console.warn("Geolocation watch error:", err);
                    if (routePoints.length === 0) {
                        startSimulatedTracking();
                    }
                },
                { enableHighAccuracy: true, timeout: 10000, maximumAge: 1000 }
            );
        } else {
            startSimulatedTracking();
        }
    }

    // Stop Tracking
    function stopTracking() {
        if (!isTracking) return;

        isTracking = false;
        $("pauseBtn").disabled = true;
        $("pauseBtn").textContent = "Pause";

        if (watchId !== null) {
            navigator.geolocation.clearWatch(watchId);
            watchId = null;
        }
        if (simInterval !== null) {
            clearInterval(simInterval);
            simInterval = null;
        }
        if (timerInterval !== null) {
            clearInterval(timerInterval);
            timerInterval = null;
        }

        if ($("startBtn")) $("startBtn").disabled = false;
        if ($("stopBtn")) $("stopBtn").disabled = true;
        if ($("liveBadge")) $("liveBadge").style.display = "none";

        const distKm = parseFloat((totalDistanceMeters / 1000).toFixed(2));
        const durationText = formatDuration(elapsedSeconds);
        const avgSpeed = elapsedSeconds > 0 ? (totalDistanceMeters / elapsedSeconds) * 3.6 : 0;
        const calories = estimateGpsCalories(elapsedSeconds, avgSpeed);
        const metValue = getGpsMet(avgSpeed);
        const hasRecordedActivity = elapsedSeconds > 0 && totalDistanceMeters > 0;

        const now = new Date();
        const timestampStr = now.toLocaleDateString("en-US", { month: "short", day: "numeric" }) + ", " +
            now.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });

        const session = {
            id: "gps_" + Date.now(),
            name: simulated ? "Demo GPS Session" : "GPS Outdoor Session",
            simulated, recordedAt: Date.now(),
            timestamp: timestampStr,
            distanceMeters: Math.round(totalDistanceMeters),
            distanceKm: distKm,
            distanceText: `${distKm} km`,
            durationSeconds: elapsedSeconds,
            durationText: durationText,
            avgSpeedKmH: parseFloat(avgSpeed.toFixed(1)),
            calories: calories,
            calorieMethod: "MET estimate",
            metValue: metValue,
            points: routePoints.slice(),
            startLoc: routePoints[0] ? `${routePoints[0].lat.toFixed(3)}, ${routePoints[0].lng.toFixed(3)}` : "Current Location",
            endLoc: routePoints.length > 0 ? `${routePoints[routePoints.length - 1].lat.toFixed(3)}, ${routePoints[routePoints.length - 1].lng.toFixed(3)}` : "Destination"
        };

        // Save session to localStorage
        try {
            let sessions = JSON.parse(zenfitStorage.getItem("zenfit_gps_sessions") || "[]");
            sessions.push(session);
            zenfitStorage.setItem("zenfit_gps_sessions", JSON.stringify(sessions));

            if (hasRecordedActivity && !simulated) {
                const workouts = JSON.parse(zenfitStorage.getItem('zenfitWorkouts') || '[]');
                const {points, startLoc, endLoc, ...summary} = session;
                workouts.push(summary);
                zenfitStorage.setItem('zenfitWorkouts', JSON.stringify(workouts));
            }
            // Set as latest activity for Dashboard
            if (!simulated) zenfitStorage.setItem("zenfit_latest_activity", JSON.stringify(session));

            // Also update accumulative distance in zenfitDistance
            const currentDist = Number(zenfitStorage.getItem("zenfitDistance") || 0);
            zenfitStorage.setItem("zenfitDistance", String(currentDist + (simulated ? 0 : distKm)));

            if (hasRecordedActivity && !simulated) {
                const currentCalories = Number(zenfitStorage.getItem("zenfitCalories") || 0);
                const currentSessions = Number(zenfitStorage.getItem("zenfitWorkoutSessions") || 0);

                zenfitStorage.setItem("zenfitCalories", String(currentCalories + calories));
                zenfitStorage.setItem("zenfitWorkoutSessions", String(currentSessions + 1));

                let heatmap = JSON.parse(zenfitStorage.getItem("zenfitActivityData") || "[]");
                if (!Array.isArray(heatmap)) heatmap = [];

                let level = 1;
                if (calories > 200) level = 2;
                if (calories > 400) level = 3;
                if (calories > 700) level = 4;

                heatmap.push(level);
                zenfitStorage.setItem("zenfitActivityData", JSON.stringify(heatmap.slice(-35)));
            }
        } catch (e) {
            console.error("Failed to save session:", e);
        }

        // Show Route Summary Card
        if ($("routeSummaryCard")) {
            $("routeSummaryCard").style.display = "block";
            if ($("summaryTimestamp")) $("summaryTimestamp").textContent = `Completed at ${timestampStr}`;
            if ($("summaryDistance")) $("summaryDistance").textContent = `${distKm} km`;
            if ($("summaryDuration")) $("summaryDuration").textContent = durationText;
            if ($("summaryAvgSpeed")) $("summaryAvgSpeed").textContent = `${avgSpeed.toFixed(1)} km/h`;
            if ($("summaryStartLoc")) $("summaryStartLoc").textContent = session.startLoc;
            if ($("summaryEndLoc")) $("summaryEndLoc").textContent = session.endLoc;
            if ($("summaryPointCount")) $("summaryPointCount").textContent = `${routePoints.length} GPS Points`;
        }

        showBanner("Tracking complete! Session saved to dashboard.", "info");
        renderRecentSessions();
    }

    // Render Recent Sessions list
    function renderRecentSessions() {
        const container = $("sessionsList");
        if (!container) return;

        let sessions = [];
        try {
            sessions = JSON.parse(zenfitStorage.getItem("zenfit_gps_sessions") || "[]");
        } catch (e) { sessions = []; }

        if (!Array.isArray(sessions) || sessions.length === 0) {
            container.innerHTML = `<div style="color: #7890a9; font-size: 0.9rem; font-style: italic;">No previous GPS sessions recorded yet.</div>`;
            return;
        }

        container.innerHTML = sessions.slice().reverse().map(s => `
            <div class="session-row">
                <div style="display: flex; align-items: center; gap: 12px;">
                    <div style="width: 38px; height: 38px; border-radius: 10px; background: #E0F7FA; color: #00838F; display: flex; align-items: center; justify-content: center; font-size: 1.1rem; font-weight: bold;">📍</div>
                    <div>
                        <div style="font-weight: 700; color: #10213b; font-size: 0.92rem;">${s.name}</div>
                        <div style="color: #7890a9; font-size: 0.78rem;">${s.timestamp} • ${s.points ? s.points.length : 0} points</div>
                    </div>
                </div>
                <div style="text-align: right;">
                    <div style="font-weight: 800; color: #00838F; font-size: 1rem;">${s.distanceText}</div>
                    <div style="color: #7890a9; font-size: 0.78rem;">⏱ ${s.durationText} • 🔥 ${s.calories} kcal</div>
                </div>
            </div>
        `).join("");
        Array.from(container.children).forEach((row,index) => {
            const session = sessions[sessions.length-1-index];
            const points = session.points || [];
            const seconds = Math.round(session.durationSeconds / session.distanceKm);
            const pace = Number.isFinite(seconds) ? Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')+' min/km' : 'No pace yet';
            const segments=[];
            let gain=0, samples=0;
            for (const point of points) {
                if (!segments.length || point.newSegment) segments.push([]);
                const line=segments.at(-1);
                const coords=[point.lng,point.lat];
                if (Number.isFinite(point.altitude)) {
                    if (Number.isFinite(line.at(-1)?.[2])) {
                        gain+=Math.max(0,point.altitude-line.at(-1)[2]);
                        samples++;
                    }
                    coords.push(point.altitude);
                }
                line.push(coords);
            }
            const lines=segments.filter(line=>line.length>=2);
            const view=document.createElement('button');
            view.className='local-action';
            view.textContent='View route';
            view.disabled=!map || !lines.length;
            view.onclick=()=>{
                if (isTracking) return showBanner('Stop tracking before viewing history.');
                const coords=lines.map(line=>line.map(([lng,lat])=>[lat,lng]));
                polyline.setLatLngs(coords);
                map.fitBounds(polyline.getBounds(),{padding:[20,20]});
                document.getElementById('map').scrollIntoView({block:'center'});
            };
            const elevation=document.createElement('small');
            elevation.textContent=samples ? 'Elevation gain '+Math.round(gain)+' m' : 'Elevation unavailable';
            row.append(elevation,view);
            const control = document.createElement('button');
            control.className = 'local-action secondary';
            control.textContent = pace+' · Export GeoJSON';
            control.disabled = !lines.length;
            control.onclick = () => {
                const route = {type:'Feature',properties:{name:session.name,simulated:!!session.simulated},
                    geometry:lines.length===1 ? {type:'LineString',coordinates:lines[0]} : {type:'MultiLineString',coordinates:lines}};
                const a=document.createElement('a');
                a.href=URL.createObjectURL(new Blob([JSON.stringify(route)],{type:'application/geo+json'}));
                a.download='zenfit-route-'+session.recordedAt+'.geojson';
                a.click();
                setTimeout(()=>URL.revokeObjectURL(a.href),10000);
            };
            row.style.flexWrap='wrap';
            row.append(control);
        });
    }

    $("pauseBtn").onclick = () => {
        if (!isTracking) return;
        paused = !paused;
        resumePoint = !paused;
        $("pauseBtn").textContent = paused ? 'Resume' : 'Pause';
        if (paused) showBanner('Tracking paused');
        else hideBanner();
    };
    // Attach control button listeners
    if ($("startBtn")) $("startBtn").addEventListener("click", startTracking);
    if ($("stopBtn")) $("stopBtn").addEventListener("click", stopTracking);

    // Initial setups
    initMap();
    renderRecentSessions();

    // Window resize handler for Leaflet responsiveness
    let mapResizeTimer = null;
    window.addEventListener("resize", function () {
        clearTimeout(mapResizeTimer);
        mapResizeTimer = setTimeout(function () {
            if (map) map.invalidateSize();
        }, 150);
    });
});
