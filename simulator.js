/**
 * Factory Conveyor Belt Physical Simulator
 * Handles item spawning, physics movement, user-injected defect shapes,
 * and high-fidelity rendering on the 2D canvas.
 */

class ConveyorSimulator {
    constructor(canvasId) {
        this.canvas = document.getElementById(canvasId);
        this.ctx = this.canvas.getContext('2d');
        
        // Simulation parameters
        this.isRunning = true;
        this.speed = 120; // px per second
        this.parts = [];
        this.spawnTimer = 0;
        this.spawnInterval = 2.8; // seconds
        
        // Active item selection program
        this.activeProgram = 'gear'; // 'gear', 'pcb', 'washer'
        
        // Defect injection flags (which defect will be applied to the NEXT spawned part)
        this.pendingDefects = {
            // Gear defects
            missingTooth: false,
            eccentricHub: false,
            damagedTooth: false,
            // PCB defects
            missingC1: false,
            missingR1: false,
            missingIC: false,
            misalignedIC: false,
            solderBridge: false,
            // Washer defects
            scratch: false,
            ovality: false,
            offCenterHub: false
        };

        // Calibration ROI boundary (x, y, width, height) relative to 640x360 canvas
        this.roi = {
            x: 220,
            y: 50,
            width: 200,
            height: 260
        };
        
        this.isCalibrating = false;
        this.calibStart = null;
        
        // Part counter for unique serial keys
        this.partSerialCounter = 10420;
        
        // Callback hooks for application coordination
        this.onPartTriggered = null; // Fired when part enters ROI center
        this.onPartCleared = null;   // Fired when part exits camera frame
    }

    /**
     * Set active inspection program and clear existing conveyor items
     */
    setProgram(programName) {
        this.activeProgram = programName;
        this.parts = [];
        this.clearPendingDefects();
    }

    /**
     * Clear all current defect injector selections
     */
    clearPendingDefects() {
        for (let key in this.pendingDefects) {
            this.pendingDefects[key] = false;
        }
    }

    /**
     * Inject a defect into the conveyor queue
     */
    injectDefect(defectName) {
        // Clear conflicting defects
        this.clearPendingDefects();
        if (defectName in this.pendingDefects) {
            this.pendingDefects[defectName] = true;
        }
    }

    /**
     * Spawn a part onto the belt
     */
    spawnPart(forceManual = false) {
        this.partSerialCounter++;
        let type = this.activeProgram;
        
        let newPart = {
            id: `SN-${type.toUpperCase()}-${this.partSerialCounter}`,
            type: type,
            x: -60, // start off-screen left
            y: 180 + (Math.random() * 8 - 4), // center around 180px with small shift
            speed: this.speed,
            radius: 40, // default radial bounds
            isEvaluated: false,
            isTriggered: false,
            defects: Object.assign({}, this.pendingDefects)
        };

        // Custom dimension metrics for PCB rect
        if (type === 'pcb') {
            newPart.width = 90;
            newPart.height = 70;
            newPart.radius = 50; // bounding check radius
        } else if (type === 'washer') {
            newPart.radius = 38;
        }

        this.parts.push(newPart);
        
        // Reset pending defects after spawning
        this.clearPendingDefects();
        
        // Fire UI callback to notify console log
        if (window.appConsoleLog) {
            window.appConsoleLog(`Part spawned: ${newPart.id} on conveyor belt.`, 'info');
        }
    }

    /**
     * Main simulation loop step
     * @param {number} deltaTime - elapsed time in seconds
     */
    update(deltaTime) {
        if (!this.isRunning) return;

        // Spawn timer logic
        this.spawnTimer += deltaTime;
        const currentInterval = Math.max(1.2, this.spawnInterval * (120 / (this.speed || 1)));
        if (this.spawnTimer >= currentInterval) {
            this.spawnPart();
            this.spawnTimer = 0;
        }

        // Move items
        for (let i = this.parts.length - 1; i >= 0; i--) {
            let part = this.parts[i];
            part.x += this.speed * deltaTime;

            // Inspection Line trigger check
            // Trigger is met when the part center crosses the horizontal middle of the ROI
            let roiCenter = this.roi.x + this.roi.width / 2;
            if (!part.isTriggered && part.x >= roiCenter) {
                part.isTriggered = true;
                if (this.onPartTriggered) {
                    this.onPartTriggered(part);
                }
            }

            // Off-screen clean up
            if (part.x > this.canvas.width + 100) {
                this.parts.splice(i, 1);
                if (this.onPartCleared) {
                    this.onPartCleared();
                }
            }
        }
    }

    /**
     * Render the conveyor belt scene, products, and HUD overlays
     */
    draw() {
        const ctx = this.ctx;
        const w = this.canvas.width;
        const h = this.canvas.height;
        
        ctx.clearRect(0, 0, w, h);

        // 1. Draw Factory Conveyor Belt Background
        ctx.fillStyle = '#111520';
        ctx.fillRect(0, 0, w, h);
        
        // Draw conveyor frame guidelines
        ctx.fillStyle = '#181f33';
        ctx.fillRect(0, 110, w, 140);
        
        ctx.strokeStyle = '#2d3752';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(0, 110); ctx.lineTo(w, 110);
        ctx.moveTo(0, 250); ctx.lineTo(w, 250);
        ctx.stroke();

        // Draw conveyor belt rollers (small gray lines that move)
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
        ctx.lineWidth = 2;
        let spacing = 30;
        let offset = (Date.now() / 1000 * this.speed) % spacing;
        ctx.beginPath();
        for (let x = -offset; x < w; x += spacing) {
            ctx.moveTo(x, 112);
            ctx.lineTo(x, 248);
        }
        ctx.stroke();

        // Draw conveyor steel belt track textures (inner dark lines)
        ctx.fillStyle = '#0a0d17';
        ctx.fillRect(0, 125, w, 110);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.02)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, 180); ctx.lineTo(w, 180); // center division line
        ctx.stroke();

        // 2. Draw Moving Parts
        for (let part of this.parts) {
            this.drawPart(part);
        }

        // 3. Draw ROI Box Overlays
        ctx.strokeStyle = this.isCalibrating ? 'var(--color-warning)' : 'var(--accent-blue)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(this.roi.x, this.roi.y, this.roi.width, this.roi.height);
        ctx.setLineDash([]);

        // ROI Fill (very faint blue tint)
        ctx.fillStyle = this.isCalibrating ? 'rgba(245, 158, 11, 0.02)' : 'rgba(59, 130, 246, 0.03)';
        ctx.fillRect(this.roi.x, this.roi.y, this.roi.width, this.roi.height);

        // ROI Bounding Labels
        ctx.fillStyle = this.isCalibrating ? 'var(--color-warning)' : 'var(--accent-blue)';
        ctx.font = '10px JetBrains Mono';
        ctx.fillText("ROI - INSPECTING AREA", this.roi.x + 6, this.roi.y + 16);
        ctx.fillText(`[x:${this.roi.x} y:${this.roi.y} w:${this.roi.width}]`, this.roi.x + 6, this.roi.y + 28);

        // 4. Draw Detection Trigger Sensor (laser lines inside ROI)
        let centerLineX = this.roi.x + this.roi.width / 2;
        ctx.strokeStyle = 'rgba(59, 130, 246, 0.2)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(centerLineX, this.roi.y);
        ctx.lineTo(centerLineX, this.roi.y + this.roi.height);
        ctx.stroke();

        // Draw Sensor trigger dot indicators
        ctx.fillStyle = 'rgba(59, 130, 246, 0.6)';
        ctx.beginPath();
        ctx.arc(centerLineX, this.roi.y, 4, 0, Math.PI * 2);
        ctx.arc(centerLineX, this.roi.y + this.roi.height, 4, 0, Math.PI * 2);
        ctx.fill();

        // If a part is actively under evaluation, draw bounding box indicators
        let partInRoi = this.parts.find(p => p.x > this.roi.x && p.x < this.roi.x + this.roi.width);
        if (partInRoi && partInRoi.isEvaluated && partInRoi.inspectionResult) {
            let res = partInRoi.inspectionResult;
            ctx.lineWidth = 2;
            ctx.strokeStyle = res.passed ? 'var(--color-ok)' : 'var(--color-ng)';
            
            // Draw box around part
            let box = res.boundingBox;
            ctx.strokeRect(box.x, box.y, box.width, box.height);

            // Bounding box label
            ctx.fillStyle = res.passed ? 'var(--color-ok)' : 'var(--color-ng)';
            ctx.font = '12px Outfit';
            let labelText = `${res.classLabel} (${Math.round(res.confidence * 100)}%)`;
            ctx.fillText(labelText, box.x, box.y - 8);

            // Draw defect overlays inside the image to highlight anomaly coordinates
            this.drawDefectHighlight(partInRoi, res);
        }
    }

    /**
     * Draw specific component (Gear, PCB, Washer)
     */
    drawPart(part) {
        const ctx = this.ctx;
        ctx.save();
        ctx.translate(part.x, part.y);

        if (part.type === 'gear') {
            this._drawGearShape(ctx, part);
        } else if (part.type === 'pcb') {
            this._drawPCBShape(ctx, part);
        } else if (part.type === 'washer') {
            this._drawWasherShape(ctx, part);
        }

        ctx.restore();
    }

    _drawGearShape(ctx, gear) {
        // Gear outer ring color
        ctx.fillStyle = '#64748b'; // steel color
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 2.5;

        // Apply rotation based on belt movement to look realistic
        let rot = (gear.x / 40) % (Math.PI * 2);
        ctx.rotate(rot);

        // Draw outer gear base circle
        let rOuter = 35;
        let rInner = 28;
        
        ctx.beginPath();
        ctx.arc(0, 0, rInner, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Draw 8 teeth
        let toothCount = gear.defects.missingTooth ? 7 : 8;
        let angleStep = (Math.PI * 2) / 8; // spaced as 8, even if drawing 7

        ctx.fillStyle = '#475569';
        for (let i = 0; i < toothCount; i++) {
            let angle = i * angleStep;
            
            // Determine tooth length (damaged defect reduces tooth length)
            let currentOuterR = rOuter;
            if (i === 3 && gear.defects.damagedTooth) {
                currentOuterR = rInner + 2; // shorn down tooth
            }

            ctx.save();
            ctx.rotate(angle);
            
            // Draw trapezoid tooth
            ctx.beginPath();
            ctx.moveTo(-5, -rInner);
            ctx.lineTo(-3.5, -currentOuterR);
            ctx.lineTo(3.5, -currentOuterR);
            ctx.lineTo(5, -rInner);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();
        }

        // Draw central hub ring (with offset if eccentric)
        let hubX = 0;
        let hubY = 0;
        if (gear.defects.eccentricHub) {
            hubX = 5.2; // 5.2px offset offset
            hubY = 2.0;
        }

        // Draw hub center hole
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(hubX, hubY, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Draw steel shaft center pin
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.arc(hubX, hubY, 5, 0, Math.PI * 2);
        ctx.fill();
    }

    _drawPCBShape(ctx, pcb) {
        // PCB Body
        ctx.fillStyle = '#065f46'; // forest green solder mask
        ctx.strokeStyle = '#047857';
        ctx.lineWidth = 3;
        
        let w = pcb.width;
        let h = pcb.height;
        ctx.fillRect(-w/2, -h/2, w, h);
        ctx.strokeRect(-w/2, -h/2, w, h);

        // Solder tracks (lines)
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-w/2 + 10, -10); ctx.lineTo(0, -10); ctx.lineTo(0, 10);
        ctx.moveTo(w/2 - 10, -15); ctx.lineTo(15, -15); ctx.lineTo(15, 0);
        ctx.stroke();

        // Component C1 (Capacitor blue box)
        if (!pcb.defects.missingC1) {
            ctx.fillStyle = '#2563eb';
            ctx.fillRect(-w/2 + 10, -h/2 + 12, 16, 10);
            // solder joints
            ctx.fillStyle = '#94a3b8';
            ctx.fillRect(-w/2 + 7, -h/2 + 15, 3, 4);
            ctx.fillRect(-w/2 + 26, -h/2 + 15, 3, 4);
        }

        // Component R1 (Resistor orange tube)
        if (!pcb.defects.missingR1) {
            ctx.fillStyle = '#ea580c';
            ctx.fillRect(w/2 - 28, -h/2 + 13, 18, 8);
            // bands
            ctx.fillStyle = '#f59e0b';
            ctx.fillRect(w/2 - 23, -h/2 + 13, 3, 8);
            ctx.fillStyle = '#854d0e';
            ctx.fillRect(w/2 - 17, -h/2 + 13, 3, 8);
        }

        // Component IC1 (Microcontroller square)
        if (!pcb.defects.missingIC) {
            ctx.save();
            
            // Apply misalignment if present
            if (pcb.defects.misalignedIC) {
                ctx.translate(4.8, -2);
                ctx.rotate(14 * Math.PI / 180); // 14 deg twist
            }

            // Draw Pin traces & silver leads on the sides
            ctx.fillStyle = '#94a3b8';
            // Left leads
            ctx.fillRect(-22, -10, 6, 3);
            ctx.fillRect(-22, -3, 6, 3);
            ctx.fillRect(-22, 4, 6, 3);
            // Right leads
            ctx.fillRect(16, -10, 6, 3);
            ctx.fillRect(16, -3, 6, 3);
            ctx.fillRect(16, 4, 6, 3);

            // IC Chip Body
            ctx.fillStyle = '#1e293b'; // black mold compound
            ctx.fillRect(-16, -15, 32, 32);
            ctx.strokeStyle = '#334155';
            ctx.lineWidth = 1;
            ctx.strokeRect(-16, -15, 32, 32);

            // Pin 1 dot marker
            ctx.fillStyle = '#64748b';
            ctx.beginPath();
            ctx.arc(-11, -10, 2, 0, Math.PI * 2);
            ctx.fill();

            // Text on chip
            ctx.fillStyle = '#94a3b8';
            ctx.font = '7px JetBrains Mono';
            ctx.fillText("CORE-A", -13, 2);

            // Draw solder bridge defect if active
            if (pcb.defects.solderBridge) {
                ctx.fillStyle = 'rgba(203, 213, 225, 0.95)'; // messy solder blobbing
                ctx.beginPath();
                ctx.arc(18, -6, 6, 0, Math.PI * 2); // merges top two pins
                ctx.fill();
            }

            ctx.restore();
        }
    }

    _drawWasherShape(ctx, washer) {
        // Metallic Silver color
        ctx.fillStyle = '#cbd5e1';
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 3;

        // Apply ovality scaling if oval defect
        if (washer.defects.ovality) {
            ctx.scale(1.09, 0.92); // deformed aspect ratio
        }

        // Draw outer ring
        ctx.beginPath();
        ctx.arc(0, 0, washer.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Inner hub hole coordinates (shifting center if eccentric hub defect)
        let innerX = 0;
        let innerY = 0;
        if (washer.defects.offCenterHub) {
            innerX = 4.2;
            innerY = -2.0;
        }

        // Draw center hole
        ctx.fillStyle = '#0f172a'; // hollow center showing belt color
        ctx.beginPath();
        ctx.arc(innerX, innerY, 17, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Draw surface scratch if active
        if (washer.defects.scratch) {
            ctx.strokeStyle = 'rgba(71, 85, 105, 0.85)';
            ctx.lineWidth = 2.0;
            ctx.beginPath();
            ctx.moveTo(-washer.radius + 15, -12);
            ctx.lineTo(washer.radius - 20, 10);
            ctx.stroke();
        }
    }

    /**
     * Draw defect zoom annotation boxes
     */
    drawDefectHighlight(part, result) {
        const ctx = this.ctx;
        if (result.passed) return;

        ctx.save();
        ctx.translate(part.x, part.y);

        ctx.strokeStyle = 'rgba(239, 68, 68, 0.7)';
        ctx.fillStyle = 'rgba(239, 68, 68, 0.1)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([3, 2]);

        if (part.type === 'gear') {
            if (part.defects.eccentricHub) {
                // Highlight offset center
                ctx.beginPath();
                ctx.arc(5.2, 2.0, 16, 0, Math.PI * 2);
                ctx.stroke(); ctx.fill();
            } else if (part.defects.damagedTooth) {
                // Highlight tooth location
                ctx.rotate((part.x / 40) % (Math.PI * 2));
                ctx.rotate(3 * Math.PI / 4); // tooth #3
                ctx.strokeRect(-8, -38, 16, 14);
            } else if (part.defects.missingTooth) {
                // Highlight tooth gap
                ctx.rotate((part.x / 40) % (Math.PI * 2));
                ctx.rotate(7 * Math.PI / 4); // missing location
                ctx.beginPath();
                ctx.arc(0, -32, 10, 0, Math.PI*2);
                ctx.stroke(); ctx.fill();
            }
        } else if (part.type === 'pcb') {
            if (part.defects.missingC1) {
                ctx.strokeRect(-part.width/2 + 5, -part.height/2 + 7, 24, 18);
            } else if (part.defects.missingR1) {
                ctx.strokeRect(part.width/2 - 32, -part.height/2 + 8, 26, 16);
            } else if (part.defects.misalignedIC) {
                ctx.translate(4.8, -2);
                ctx.rotate(14 * Math.PI / 180);
                ctx.strokeRect(-22, -18, 44, 38);
            } else if (part.defects.solderBridge) {
                // Highlighting pin bridge on the right
                ctx.beginPath();
                ctx.arc(18, -6, 10, 0, Math.PI*2);
                ctx.stroke(); ctx.fill();
            }
        } else if (part.type === 'washer') {
            if (part.defects.scratch) {
                ctx.beginPath();
                ctx.moveTo(-part.radius + 10, -16);
                ctx.lineTo(part.radius - 16, 14);
                ctx.stroke();
            } else if (part.defects.offCenterHub) {
                ctx.beginPath();
                ctx.arc(4.2, -2.0, 22, 0, Math.PI * 2);
                ctx.stroke(); ctx.fill();
            }
        }

        ctx.restore();
    }
}

window.ConveyorSimulator = ConveyorSimulator;
