/**
 * Quality Dashboard Manager & Audio Alarm Synthesizer
 * Manages stats counters, dynamic canvas charts, log table entries,
 * Web Audio alarms, and CSV report exports.
 */

class QualityDashboard {
    constructor() {
        this.total = 0;
        this.passed = 0;
        this.failed = 0;
        
        // Log histories
        this.inspectionLogs = [];
        this.defectDistribution = {};
        
        // Chart rendering
        this.chartCanvas = document.getElementById('yield-chart');
        this.chartCtx = this.chartCanvas.getContext('2d');
        this.historySize = 25; // max elements in rolling history
        this.yieldHistory = []; // array of boolean (true = pass, false = fail)

        // Web Audio system
        this.audioCtx = null;
        this.soundType = 'industrial'; // 'industrial', 'beep', 'warning', 'mute'
        
        // Setup initial sound binding from HTML dropdown
        const soundSelect = document.getElementById('alert-sound-type');
        if (soundSelect) {
            this.soundType = soundSelect.value;
            soundSelect.addEventListener('change', (e) => {
                this.soundType = e.target.value;
                this.triggerBeep(300, 0.15, 0.05); // feedback beep
            });
        }
    }

    /**
     * Synthesize audio warning beep/alarm using Web Audio API
     */
    triggerAlarm() {
        if (this.soundType === 'mute') return;

        // Initialize Web Audio context lazily on user interaction
        if (!this.audioCtx) {
            const AudioContextClass = window.AudioContext || window.webkitAudioContext;
            this.audioCtx = new AudioContextClass();
        }
        
        const ctx = this.audioCtx;
        
        // Check if context was suspended by browser security, resume if needed
        if (ctx.state === 'suspended') {
            ctx.resume();
        }

        const now = ctx.currentTime;

        if (this.soundType === 'beep') {
            // Short high beep
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.connect(gain);
            gain.connect(ctx.destination);
            
            osc.frequency.setValueAtTime(1200, now);
            gain.gain.setValueAtTime(0, now);
            gain.gain.linearRampToValueAtTime(0.2, now + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
            
            osc.start(now);
            osc.stop(now + 0.16);
        } else if (this.soundType === 'warning') {
            // Sweep siren sound
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.connect(gain);
            gain.connect(ctx.destination);
            
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(400, now);
            osc.frequency.linearRampToValueAtTime(800, now + 0.2);
            osc.frequency.linearRampToValueAtTime(400, now + 0.4);
            
            gain.gain.setValueAtTime(0, now);
            gain.gain.linearRampToValueAtTime(0.12, now + 0.05);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
            
            osc.start(now);
            osc.stop(now + 0.42);
        } else if (this.soundType === 'industrial') {
            // Industrial buzz klaxon (Two detuned oscillators + distortion)
            const osc1 = ctx.createOscillator();
            const osc2 = ctx.createOscillator();
            const gain = ctx.createGain();
            
            osc1.connect(gain);
            osc2.connect(gain);
            gain.connect(ctx.destination);
            
            osc1.type = 'sawtooth';
            osc2.type = 'square';
            
            osc1.frequency.setValueAtTime(140, now);
            osc2.frequency.setValueAtTime(141.5, now); // detuned by 1.5Hz for chorus beating
            
            // Double pulse
            gain.gain.setValueAtTime(0, now);
            gain.gain.linearRampToValueAtTime(0.15, now + 0.02);
            gain.gain.setValueAtTime(0.15, now + 0.15);
            gain.gain.linearRampToValueAtTime(0, now + 0.18);
            
            gain.gain.linearRampToValueAtTime(0.15, now + 0.22);
            gain.gain.setValueAtTime(0.15, now + 0.38);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
            
            osc1.start(now);
            osc2.start(now);
            osc1.stop(now + 0.46);
            osc2.stop(now + 0.46);
        }
    }

    /**
     * Short helper beep for UI actions
     */
    triggerBeep(freq = 600, duration = 0.1, volume = 0.1) {
        try {
            if (!this.audioCtx) {
                const AudioContextClass = window.AudioContext || window.webkitAudioContext;
                this.audioCtx = new AudioContextClass();
            }
            if (this.audioCtx.state === 'suspended') {
                this.audioCtx.resume();
            }
            const ctx = this.audioCtx;
            const now = ctx.currentTime;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.frequency.setValueAtTime(freq, now);
            gain.gain.setValueAtTime(0, now);
            gain.gain.linearRampToValueAtTime(volume, now + 0.01);
            gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
            osc.start(now);
            osc.stop(now + duration + 0.01);
        } catch(e) {
            // audio context blocked or unsupported
        }
    }

    /**
     * Register a new inspection result into the dashboard
     * @param {Object} result - CV Inspection result object
     * @param {ImageData} snapData - Image context snapshot for log details
     */
    logInspection(result, partSnapshot) {
        this.total++;
        if (result.passed) {
            this.passed++;
        } else {
            this.failed++;
            this.triggerAlarm();
            
            // Increment defect metrics breakdown
            let reason = result.classLabel.replace("NG - ", "");
            this.defectDistribution[reason] = (this.defectDistribution[reason] || 0) + 1;
        }

        // Add to logs array
        const logEntry = {
            timestamp: new Date().toLocaleTimeString(),
            id: result.id,
            type: result.type,
            passed: result.passed,
            classLabel: result.classLabel,
            confidence: result.confidence,
            metrics: result.metrics,
            boundingBox: result.boundingBox,
            partSnapshot: partSnapshot // offscreen canvas data URL or object reference
        };
        
        this.inspectionLogs.unshift(logEntry); // push to top of log

        // Manage rolling yield chart history
        this.yieldHistory.push(result.passed);
        if (this.yieldHistory.length > this.historySize) {
            this.yieldHistory.shift();
        }

        // Limit local UI logs to 100 entries to prevent DOM performance lag
        if (this.inspectionLogs.length > 100) {
            this.inspectionLogs.pop();
        }

        // Update display UI elements
        this.updateCountersUI();
        this.updateDefectListUI();
        this.updateLogsTableUI();
        this.drawYieldTrendChart();
    }

    /**
     * Reset session logs
     */
    clearSession() {
        this.total = 0;
        this.passed = 0;
        this.failed = 0;
        this.inspectionLogs = [];
        this.defectDistribution = {};
        this.yieldHistory = [];
        
        this.updateCountersUI();
        this.updateDefectListUI();
        this.updateLogsTableUI();
        this.drawYieldTrendChart();
        
        if (window.appConsoleLog) {
            window.appConsoleLog("Shift logs and session statistics cleared by operator.", "warning");
        }
    }

    /**
     * Update numeric yield metrics
     */
    updateCountersUI() {
        document.getElementById('stat-total').innerText = this.total;
        document.getElementById('stat-passed').innerText = this.passed;
        document.getElementById('stat-failed').innerText = this.failed;
        
        let yieldRate = 100.0;
        let passPercent = 0;
        let failPercent = 0;
        
        if (this.total > 0) {
            yieldRate = (this.passed / this.total) * 100;
            passPercent = Math.round((this.passed / this.total) * 100);
            failPercent = Math.round((this.failed / this.total) * 100);
        }

        document.getElementById('stat-yield').innerText = yieldRate.toFixed(1) + "%";
        document.getElementById('stat-pass-percent').innerText = `${passPercent}% of total`;
        document.getElementById('stat-fail-percent').innerText = `${failPercent}% of total`;

        // Toggle glow classes depending on yield safety
        const yieldCard = document.getElementById('yield-card');
        const yieldStatusLabel = document.getElementById('yield-status');
        
        if (yieldRate >= 95.0) {
            yieldCard.className = "stat-card glow-card";
            yieldCard.style.borderColor = "var(--color-ok-glow)";
            yieldStatusLabel.innerText = "OPTIMAL";
            yieldStatusLabel.className = "stat-change text-success";
        } else if (yieldRate >= 88.0) {
            yieldCard.className = "stat-card glow-card";
            yieldCard.style.borderColor = "var(--color-warning-glow)";
            yieldStatusLabel.innerText = "WARNING LIMIT";
            yieldStatusLabel.className = "stat-change text-warning";
        } else {
            yieldCard.className = "stat-card glow-card alert-ng";
            yieldCard.style.borderColor = "var(--color-ng-glow)";
            yieldStatusLabel.innerText = "REJECT THRESHOLD MET";
            yieldStatusLabel.className = "stat-change text-danger";
        }
    }

    /**
     * Update defect list charts on the sidebar
     */
    updateDefectListUI() {
        const container = document.getElementById('defect-breakdown');
        container.innerHTML = "";

        let defectsArr = Object.entries(this.defectDistribution);
        if (defectsArr.length === 0) {
            container.innerHTML = '<div class="empty-state">No defects logged in this session yet.</div>';
            return;
        }

        // Sort defects descending by count
        defectsArr.sort((a, b) => b[1] - a[1]);

        let maxCount = Math.max(...defectsArr.map(d => d[1]));

        defectsArr.forEach(([name, count]) => {
            let percentage = Math.round((count / this.failed) * 100);
            let fillWidth = percentage + "%";
            
            const div = document.createElement('div');
            div.className = "breakdown-item";
            div.innerHTML = `
                <div class="breakdown-info" style="flex: 1;">
                    <span class="breakdown-color" style="background: var(--color-ng); width: ${fillWidth === '0%' ? '4px' : fillWidth}; min-width: 4px;"></span>
                    <span class="breakdown-name">${name}</span>
                </div>
                <div style="display: flex; align-items: center; gap: 8px;">
                    <span class="breakdown-count">${count}</span>
                    <span class="breakdown-percent">${percentage}%</span>
                </div>
            `;
            container.appendChild(div);
        });
    }

    /**
     * Render the table log grid
     */
    updateLogsTableUI() {
        const tbody = document.getElementById('logs-tbody');
        tbody.innerHTML = "";

        if (this.inspectionLogs.length === 0) {
            tbody.innerHTML = `
                <tr class="empty-row">
                    <td colspan="8" style="text-align: center; color: var(--text-secondary); padding: 40px 0;">
                        <div style="display: flex; flex-direction: column; align-items: center; gap: 8px;">
                            <svg viewBox="0 0 24 24" width="32" height="32" style="opacity: 0.3;"><path fill="currentColor" d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-2 10H7v-2h10v2z"/></svg>
                            <span>Waiting for conveyor parts to cross inspection threshold...</span>
                        </div>
                    </td>
                </tr>`;
            return;
        }

        this.inspectionLogs.forEach((log, index) => {
            const tr = document.createElement('tr');
            
            // Format metric strings
            let metricsText = "";
            let idx = 0;
            for (let mKey in log.metrics) {
                let m = log.metrics[mKey];
                metricsText += `${m.label}: ${m.val}${m.unit}`;
                if (idx < Object.keys(log.metrics).length - 1) {
                    metricsText += " | ";
                }
                idx++;
            }

            let classLabelFormatted = log.classLabel;
            if (log.classLabel === "OK - Nominal") {
                classLabelFormatted = "Nominal Quality";
            }

            tr.innerHTML = `
                <td class="font-mono">${log.timestamp}</td>
                <td class="font-mono" style="font-weight:600;">${log.id}</td>
                <td style="text-transform: capitalize;">${log.type}</td>
                <td>${classLabelFormatted}</td>
                <td class="font-mono">${Math.round(log.confidence * 100)}%</td>
                <td style="font-size:0.75rem; color:var(--text-secondary);">${metricsText}</td>
                <td>
                    <span class="verdict-badge ${log.passed ? 'ok' : 'ng'}">
                        ${log.passed ? 'PASS (OK)' : 'REJECT (NG)'}
                    </span>
                </td>
                <td style="text-align: right;">
                    <button class="btn btn-secondary btn-sm" onclick="appOpenCaptureDetails(${index})">View Capture</button>
                </td>
            `;
            tbody.appendChild(tr);
        });
    }

    /**
     * Draw rolling real-time throughput yield trend graph on Canvas
     */
    drawYieldTrendChart() {
        const ctx = this.chartCtx;
        const w = this.chartCanvas.width;
        const h = this.chartCanvas.height;

        ctx.clearRect(0, 0, w, h);
        
        // Grid background lines
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let y = 15; y < h; y += 30) {
            ctx.moveTo(0, y);
            ctx.lineTo(w, y);
        }
        ctx.stroke();

        if (this.yieldHistory.length === 0) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
            ctx.font = '11px Outfit';
            ctx.textAlign = 'center';
            ctx.fillText("Waiting for inspection queue metrics...", w / 2, h / 2 + 4);
            return;
        }

        // Draw rolling vertical bars showing pass/fail status
        const padding = 6;
        const totalBars = this.historySize;
        const barWidth = (w - (padding * (totalBars + 1))) / totalBars;

        ctx.textAlign = 'left';

        for (let i = 0; i < totalBars; i++) {
            const val = this.yieldHistory[i]; // true = pass, false = fail, undefined = empty
            const x = padding + i * (barWidth + padding);
            
            if (val === undefined) {
                // Draw hollow grey dashed slots for future parts
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
                ctx.lineWidth = 1;
                ctx.setLineDash([2, 2]);
                ctx.strokeRect(x, 15, barWidth, h - 30);
                ctx.setLineDash([]);
                continue;
            }

            ctx.fillStyle = val ? 'var(--color-ok)' : 'var(--color-ng)';
            
            // Add subtle glow shadow to active elements
            ctx.shadowColor = val ? 'var(--color-ok-glow)' : 'var(--color-ng-glow)';
            ctx.shadowBlur = 4;
            
            // Render Bar height
            const barH = h - 35;
            ctx.fillRect(x, 15, barWidth, barH);
            ctx.shadowBlur = 0; // reset shadow

            // Small text indicator below bar
            ctx.fillStyle = val ? 'var(--color-ok)' : 'var(--color-ng)';
            ctx.font = '8px JetBrains Mono';
            ctx.fillText(val ? "OK" : "NG", x + (barWidth/2) - 5, h - 6);
        }
    }

    /**
     * Download log data as .CSV shift report
     */
    exportCSV() {
        if (this.inspectionLogs.length === 0) {
            alert("No logs available in current shift. Spawning parts first.");
            return;
        }

        let csvRows = [];
        // Header
        csvRows.push(["Timestamp", "Inspection Serial ID", "Component Type", "AI Verdict Class", "Confidence Score", "Metrics Data", "Shift Verdict (OK/NG)"]);

        this.inspectionLogs.forEach(log => {
            let metricsDesc = [];
            for (let mKey in log.metrics) {
                let m = log.metrics[mKey];
                metricsDesc.push(`${m.label}=${m.val}${m.unit}`);
            }
            let metricString = metricsDesc.join("; ");

            csvRows.push([
                log.timestamp,
                log.id,
                log.type,
                log.classLabel,
                (log.confidence * 100).toFixed(1) + "%",
                `"${metricString}"`,
                log.passed ? "PASS" : "REJECT"
            ]);
        });

        // Convert rows to CSV format
        let csvContent = "data:text/csv;charset=utf-8," 
            + csvRows.map(e => e.join(",")).join("\n");

        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", `EdgeAI_ShiftReport_${new Date().toISOString().slice(0,10)}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        
        if (window.appConsoleLog) {
            window.appConsoleLog("Shift CSV quality report compiled and downloaded successfully.", "success");
        }
    }
}

window.QualityDashboard = QualityDashboard;
