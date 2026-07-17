/**
 * Edge-AI Dashboard Controller Application
 * Integrates vision analytics, conveyor physics simulator, and metrics UI.
 */

// Initialize core components
let simulator;
let dashboard;
let lastTime = 0;

// Program-specific defect configuration data
const programDefects = {
    gear: [
        { id: 'missingTooth', name: 'Missing Tooth', desc: 'Shorthorned count' },
        { id: 'eccentricHub', name: 'Hub Eccentricity', desc: 'Bore off-center' },
        { id: 'damagedTooth', name: 'Damaged Tooth', desc: 'Broken gear profile' }
    ],
    pcb: [
        { id: 'missingC1', name: 'Missing Cap C1', desc: 'Capacitor vacant' },
        { id: 'missingR1', name: 'Missing Res R1', desc: 'Resistor vacant' },
        { id: 'missingIC', name: 'Missing IC Chip', desc: 'Microprocessor vacant' },
        { id: 'misalignedIC', name: 'Misaligned IC', desc: 'IC offset shift' },
        { id: 'solderBridge', name: 'Solder Bridge', desc: 'Short-circuit pins' }
    ],
    washer: [
        { id: 'scratch', name: 'Surface Scratch', desc: 'Structural scrapings' },
        { id: 'ovality', name: 'Washer Ovality', desc: 'Deformed diameter ratio' },
        { id: 'offCenterHub', name: 'Eccentric Bore', desc: 'Hub drilling offset' }
    ]
};

// Global event handlers for window bindings (like inline onclicks)
window.appOpenCaptureDetails = function(index) {
    if (!dashboard || !dashboard.inspectionLogs[index]) return;
    const log = dashboard.inspectionLogs[index];
    const modal = document.getElementById('details-modal');
    modal.classList.add('active');

    // Draw the part centered inside the modal's capture canvas (640x360)
    const mCanvas = document.getElementById('modal-capture-canvas');
    const mCtx = mCanvas.getContext('2d');
    
    // Draw visual representation inside modal capture
    mCtx.fillStyle = '#0f1422';
    mCtx.fillRect(0, 0, mCanvas.width, mCanvas.height);
    
    // Conveyor guidelines
    mCtx.fillStyle = '#181f33';
    mCtx.fillRect(0, 110, mCanvas.width, 140);
    
    mCtx.strokeStyle = '#2d3752';
    mCtx.lineWidth = 4;
    mCtx.beginPath();
    mCtx.moveTo(0, 110); mCtx.lineTo(mCanvas.width, 110);
    mCtx.moveTo(0, 250); mCtx.lineTo(mCanvas.width, 250);
    mCtx.stroke();
    
    // Render copy of the part at the center of modal feed (x = 320, y = 180)
    const mockPart = {
        type: log.type,
        x: 320,
        y: 180,
        radius: log.type === 'washer' ? 38 : 40,
        width: 90,
        height: 70,
        defects: {}
    };

    // Reconstruct defect status from class label to draw correctly
    const labelLower = log.classLabel.toLowerCase();
    if (labelLower.includes('missing tooth')) mockPart.defects.missingTooth = true;
    if (labelLower.includes('hub alignment') || labelLower.includes('centering')) mockPart.defects.eccentricHub = true;
    if (labelLower.includes('damaged gear') || labelLower.includes('wear')) mockPart.defects.damagedTooth = true;
    if (labelLower.includes('capacitor')) mockPart.defects.missingC1 = true;
    if (labelLower.includes('resistor')) mockPart.defects.missingR1 = true;
    if (labelLower.includes('missing ic') || labelLower.includes('microprocessor')) mockPart.defects.missingIC = true;
    if (labelLower.includes('ic alignment') || labelLower.includes('drift')) mockPart.defects.misalignedIC = true;
    if (labelLower.includes('short bridge') || labelLower.includes('solder')) mockPart.defects.solderBridge = true;
    if (labelLower.includes('scratch')) mockPart.defects.scratch = true;
    if (labelLower.includes('ovality') || labelLower.includes('roundness')) mockPart.defects.ovality = true;
    if (labelLower.includes('eccentric bore') || labelLower.includes('center hub')) mockPart.defects.offCenterHub = true;

    // Draw part and defect highlights
    if (simulator) {
        simulator.drawPart.call(simulator, mockPart);
        
        // Draw defect annotation highlights
        const resultMock = {
            passed: log.passed,
            classLabel: log.classLabel
        };
        simulator.drawDefectHighlight.call(simulator, mockPart, resultMock);
    }
    
    // Draw mock bounding box
    mCtx.strokeStyle = log.passed ? 'var(--color-ok)' : 'var(--color-ng)';
    mCtx.lineWidth = 2;
    let bW = mockPart.radius * 2;
    if (mockPart.type === 'pcb') {
        mCtx.strokeRect(320 - 45, 180 - 35, 90, 70);
    } else {
        mCtx.strokeRect(320 - mockPart.radius, 180 - mockPart.radius, bW, bW);
    }
    
    // Render scan overlay text
    mCtx.fillStyle = 'rgba(255,255,255,0.05)';
    mCtx.font = '36px JetBrains Mono';
    mCtx.fillText("CAPTURE FREEZE", 180, 80);

    // Populate metadata
    let metadataHtml = `
        <div class="metadata-row">
            <span class="key">Serial Key</span>
            <span class="val">${log.id}</span>
        </div>
        <div class="metadata-row">
            <span class="key">Verdict Type</span>
            <span class="val" style="color: ${log.passed ? 'var(--color-ok)' : 'var(--color-ng)'}">${log.passed ? 'PASS (OK)' : 'REJECT (NG)'}</span>
        </div>
        <div class="metadata-row">
            <span class="key">Defect Classification</span>
            <span class="val">${log.classLabel}</span>
        </div>
        <div class="metadata-row">
            <span class="key">Model Confidence</span>
            <span class="val">${Math.round(log.confidence * 100)}%</span>
        </div>
    `;

    // Add program-specific metrics
    for (let key in log.metrics) {
        let m = log.metrics[key];
        metadataHtml += `
            <div class="metadata-row">
                <span class="key">${m.label}</span>
                <span class="val">${m.val}${m.unit} <span style="font-size:0.7rem; color:var(--text-muted)">(Nom: ${m.nominal})</span></span>
            </div>
        `;
    }
    document.getElementById('modal-metadata-content').innerHTML = metadataHtml;

    // Bind Override actions to active log index
    document.getElementById('btn-override-ok').onclick = function() {
        if (!log.passed) {
            log.passed = true;
            log.classLabel = "OK - Operator Override";
            log.confidence = 0.99;
            
            // Adjust dashboard stats counters
            dashboard.passed++;
            dashboard.failed--;
            
            // Adjust defect breakdown counters
            let reason = log.classLabel.replace("NG - ", "");
            if (dashboard.defectDistribution[reason] > 0) {
                dashboard.defectDistribution[reason]--;
                if (dashboard.defectDistribution[reason] === 0) {
                    delete dashboard.defectDistribution[reason];
                }
            }

            dashboard.updateCountersUI();
            dashboard.updateDefectListUI();
            dashboard.updateLogsTableUI();
            
            appConsoleLog(`Operator override: Component ${log.id} manually accepted.`, "warning");
        }
        modal.classList.remove('active');
    };

    document.getElementById('btn-override-ng').onclick = function() {
        if (log.passed) {
            log.passed = false;
            log.classLabel = "NG - Operator Override";
            log.confidence = 0.99;

            dashboard.passed--;
            dashboard.failed++;
            
            let reason = "Operator Override";
            dashboard.defectDistribution[reason] = (dashboard.defectDistribution[reason] || 0) + 1;
            dashboard.triggerAlarm();

            dashboard.updateCountersUI();
            dashboard.updateDefectListUI();
            dashboard.updateLogsTableUI();
            
            appConsoleLog(`Operator override: Component ${log.id} manually rejected.`, "error");
        }
        modal.classList.remove('active');
    };
};

/**
 * System Logger function
 */
function appConsoleLog(msg, level = 'info') {
    const consoleLogs = document.getElementById('console-logs');
    if (!consoleLogs) return;

    const time = new Date().toLocaleTimeString();
    const div = document.createElement('div');
    
    let prefix = "[INFO]";
    let cssClass = "system";
    
    if (level === 'success') {
        prefix = "[OK]";
        cssClass = "success";
    } else if (level === 'error') {
        prefix = "[NG]";
        cssClass = "error";
    } else if (level === 'warning') {
        prefix = "[WARN]";
        cssClass = "warning";
    }
    
    div.className = `log-line ${cssClass}`;
    div.innerText = `${time} ${prefix} ${msg}`;
    
    consoleLogs.appendChild(div);
    consoleLogs.scrollTop = consoleLogs.scrollHeight; // scroll down
}

window.appConsoleLog = appConsoleLog;

// Initialize on page load
document.addEventListener('DOMContentLoaded', () => {
    // 1. Initialize Objects
    simulator = new ConveyorSimulator('camera-canvas');
    dashboard = new QualityDashboard();

    // 2. Set conveyor triggers
    simulator.onPartTriggered = function(part) {
        // Run AI Inference
        let result = EdgeVision.inspect(part, simulator.roi);
        
        // Link result back to part to draw bounding boxes
        part.isEvaluated = true;
        part.inspectionResult = result;
        
        // Push result to dashboard
        dashboard.logInspection(result, null);
        
        // Display toast overlay on screen for failures
        if (!result.passed) {
            const toast = document.getElementById('fail-toast');
            const desc = document.getElementById('fail-toast-desc');
            
            desc.innerText = `${part.id}: ${result.classLabel.replace("NG - ", "")}`;
            toast.classList.add('active');
            
            appConsoleLog(`DEFECT DETECTED on ${part.id} - ${result.classLabel}`, 'error');

            setTimeout(() => {
                toast.classList.remove('active');
            }, 1800);
        } else {
            appConsoleLog(`Inference OK on ${part.id}`, 'success');
        }
    };

    // 3. UI Bindings - Program Select
    const programSelect = document.getElementById('inspect-program');
    programSelect.addEventListener('change', (e) => {
        const val = e.target.value;
        simulator.setProgram(val);
        updateDefectSelectorUI(val);
        appConsoleLog(`Changed active inspection program to: ${e.target.options[e.target.selectedIndex].text}`, 'system');
    });

    // 4. UI Bindings - Calibration Panel
    const btnCalibrate = document.getElementById('btn-calibrate');
    const calibTip = document.getElementById('calib-tip');
    const canvas = document.getElementById('camera-canvas');

    btnCalibrate.addEventListener('click', () => {
        simulator.isCalibrating = !simulator.isCalibrating;
        
        if (simulator.isCalibrating) {
            btnCalibrate.classList.add('calibrating');
            btnCalibrate.querySelector('span').innerText = "Calibrating...";
            calibTip.classList.add('active');
            appConsoleLog("Calibration Mode Active: Click and drag ROI on camera feed.", "warning");
        } else {
            btnCalibrate.classList.remove('calibrating');
            btnCalibrate.querySelector('span').innerText = "Calibrate ROI";
            calibTip.classList.remove('active');
            appConsoleLog("Calibration complete. New ROI stored in flash memory.", "success");
        }
    });

    // Drag-to-calibrate mouse events
    canvas.addEventListener('mousedown', (e) => {
        if (!simulator.isCalibrating) return;
        const rect = canvas.getBoundingClientRect();
        
        // Scale mouse coords to canvas internal 640x360 bounds
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        
        simulator.calibStart = {
            x: (e.clientX - rect.left) * scaleX,
            y: (e.clientY - rect.top) * scaleY
        };
    });

    canvas.addEventListener('mousemove', (e) => {
        if (!simulator.isCalibrating || !simulator.calibStart) return;
        const rect = canvas.getBoundingClientRect();
        
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        
        const currentX = (e.clientX - rect.left) * scaleX;
        const currentY = (e.clientY - rect.top) * scaleY;
        
        const x = Math.min(simulator.calibStart.x, currentX);
        const y = Math.min(simulator.calibStart.y, currentY);
        const width = Math.max(20, Math.abs(simulator.calibStart.x - currentX));
        const height = Math.max(20, Math.abs(simulator.calibStart.y - currentY));

        // Limit bounds inside 640x360 canvas
        simulator.roi = {
            x: Math.max(0, Math.min(x, 640 - width)),
            y: Math.max(0, Math.min(y, 360 - height)),
            width: Math.min(width, 640),
            height: Math.min(height, 360)
        };
    });

    canvas.addEventListener('mouseup', () => {
        if (simulator.isCalibrating) {
            simulator.calibStart = null;
        }
    });

    // 5. UI Bindings - Conveyor sliders & Toggle buttons
    const beltSpeedSlider = document.getElementById('belt-speed');
    const beltSpeedVal = document.getElementById('belt-speed-val');
    beltSpeedSlider.addEventListener('input', (e) => {
        const val = parseInt(e.target.value);
        simulator.speed = val;
        beltSpeedVal.innerText = `${val} px/s`;
        
        // Live update spawning speed
        if (val === 0) {
            appConsoleLog("Conveyor Line: HALTED.", "warning");
        } else {
            appConsoleLog(`Conveyor speed adjusted to ${val} px/sec.`, "info");
        }
    });

    const btnToggleBelt = document.getElementById('btn-toggle-belt');
    btnToggleBelt.addEventListener('click', () => {
        simulator.isRunning = !simulator.isRunning;
        if (simulator.isRunning) {
            btnToggleBelt.innerText = "Pause Line";
            btnToggleBelt.className = "btn btn-primary";
            appConsoleLog("Conveyor Line: RESUMED.", "success");
        } else {
            btnToggleBelt.innerText = "Resume Line";
            btnToggleBelt.className = "btn btn-secondary";
            appConsoleLog("Conveyor Line: PAUSED.", "warning");
        }
    });

    const btnManualTrigger = document.getElementById('btn-manual-trigger');
    btnManualTrigger.addEventListener('click', () => {
        simulator.spawnPart();
        dashboard.triggerBeep(800, 0.08, 0.05);
    });

    // Export & Clear buttons
    document.getElementById('btn-export-csv').addEventListener('click', () => {
        dashboard.exportCSV();
    });
    document.getElementById('btn-clear-logs').addEventListener('click', () => {
        dashboard.clearSession();
    });

    // Modal Close
    document.getElementById('btn-close-modal').addEventListener('click', () => {
        document.getElementById('details-modal').classList.remove('active');
    });
    document.getElementById('details-modal').addEventListener('click', (e) => {
        if (e.target.id === 'details-modal') {
            document.getElementById('details-modal').classList.remove('active');
        }
    });

    // 6. UI Bindings - Calibration Sliders
    const sliderConf = document.getElementById('param-confidence');
    const labelConf = document.getElementById('conf-val');
    sliderConf.addEventListener('input', (e) => {
        const val = e.target.value;
        EdgeVision.config.confidenceThreshold = val / 100;
        labelConf.innerText = `${val}%`;
    });

    const sliderSens = document.getElementById('param-sensitivity');
    const labelSens = document.getElementById('sens-val');
    sliderSens.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        EdgeVision.config.sensitivity = val;
        labelSens.innerText = `${val}px`;
    });

    const sliderTol = document.getElementById('param-tolerance');
    const labelTol = document.getElementById('tolerance-val');
    sliderTol.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value) / 100;
        EdgeVision.config.tolerance = val;
        labelTol.innerText = `±${val.toFixed(2)}mm`;
    });

    // 7. Initial UI updates
    updateDefectSelectorUI('gear');
    
    // Draw initial charts
    dashboard.drawYieldTrendChart();

    // 8. Start Application Tick loop
    requestAnimationFrame(appLoop);
});

/**
 * Dynamically re-create Defect Injector buttons
 */
function updateDefectSelectorUI(program) {
    const container = document.getElementById('defect-triggers');
    container.innerHTML = "";
    
    const defects = programDefects[program] || [];

    defects.forEach(def => {
        const btn = document.createElement('button');
        btn.className = "btn-defect";
        btn.innerHTML = `
            <span class="name">${def.name}</span>
            <span class="desc">${def.desc}</span>
        `;
        
        btn.addEventListener('click', () => {
            // Toggle highlight state
            const wasActive = btn.classList.contains('active');
            
            // Reset all injector button styles
            document.querySelectorAll('.btn-defect').forEach(b => b.classList.remove('active'));
            
            if (!wasActive) {
                btn.classList.add('active');
                simulator.injectDefect(def.id);
                appConsoleLog(`Injected physical defect for next spawn: [${def.name}]`, 'warning');
                dashboard.triggerBeep(450, 0.1, 0.05);
            } else {
                simulator.clearPendingDefects();
                appConsoleLog("Defect injector cleared.", "info");
            }
        });
        
        container.appendChild(btn);
    });
}

/**
 * Main game loop driving canvas render updates and physical time calculations
 */
function appLoop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    const elapsedSeconds = (timestamp - lastTime) / 1000;
    lastTime = timestamp;

    // Tick simulator physics
    if (simulator) {
        // limit large frame jumps
        const dt = Math.min(0.1, elapsedSeconds);
        simulator.update(dt);
        simulator.draw();
    }

    // Dynamic Simulated Hardware stats updater
    updateHardwareStats();

    requestAnimationFrame(appLoop);
}

// Fluctuates CPU temperatures and inference lag details for visual realism
let hwUpdateTimer = 0;
function updateHardwareStats() {
    hwUpdateTimer += 0.016; // roughly 60Hz tick
    if (hwUpdateTimer < 1.0) return; // limit to 1s intervals
    hwUpdateTimer = 0;

    const tempVal = document.getElementById('hw-temp');
    const infVal = document.getElementById('hw-inference');
    const fpsVal = document.getElementById('hw-fps');
    
    // CPU temperature fluctuations (40 - 46 degrees)
    const baseTemp = 42.0;
    const noise = Math.sin(Date.now() / 8000) * 2.2;
    const currentTemp = (baseTemp + noise + Math.random() * 0.4).toFixed(1);
    
    tempVal.innerText = `${currentTemp}°C`;
    
    // Temperature caution alerts
    if (currentTemp > 44.0) {
        tempVal.className = "val font-mono warning";
    } else {
        tempVal.className = "val font-mono";
    }

    // Inference speed fluctuations (14-22ms)
    let currentInf = Math.round(15 + Math.sin(Date.now() / 5000) * 2 + Math.random() * 3);
    if (simulator && simulator.speed === 0) currentInf = 0; // engine idle
    
    infVal.innerText = currentInf > 0 ? `${currentInf} ms` : "IDLE";

    // FPS readout
    const fps = simulator && simulator.isRunning && simulator.speed > 0 ? Math.round(29 + Math.random() * 2) : 30;
    fpsVal.innerText = `${fps} FPS`;
}
