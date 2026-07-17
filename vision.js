/**
 * Edge-AI Computer Vision Inspection Logic
 * Simulates AI feature extraction, contour mapping, and threshold comparisons.
 */

const EdgeVision = {
    // Calibration parameters (defaults, overridden by UI)
    config: {
        confidenceThreshold: 0.80, // e.g. 80%
        sensitivity: 4.5,          // noise filter in px
        tolerance: 0.25,            // dimensional tolerance in mm
        pixelToMmRatio: 0.35        // 1 pixel = 0.35 mm
    },

    /**
     * Inspect a manufactured part within the Region of Interest
     * @param {Object} part - The simulated part object
     * @param {Object} roi - The boundary of inspection {x, y, width, height}
     * @returns {Object} Inspection result summary
     */
    inspect(part, roi) {
        // Calculate simulated inference latency based on complexity
        let baseLatency = 12; // ms
        let jitter = Math.random() * 6;
        let inferenceTime = Math.round(baseLatency + jitter);

        // Core verdict results
        let verdict = {
            id: part.id,
            type: part.type,
            passed: true,
            classLabel: "OK - Nominal",
            confidence: 0.95 + (Math.random() * 0.04), // default high confidence
            inferenceTime: inferenceTime,
            metrics: {},
            boundingBox: {
                x: part.x - part.radius,
                y: part.y - part.radius,
                width: part.radius * 2,
                height: part.radius * 2
            },
            contours: [] // for visual rendering of contours
        };

        // Special handling for PCB bounding box shape
        if (part.type === 'pcb') {
            verdict.boundingBox = {
                x: part.x - part.width / 2,
                y: part.y - part.height / 2,
                width: part.width,
                height: part.height
            };
        }

        // Apply inspection based on product category
        switch (part.type) {
            case 'gear':
                this._inspectGear(part, verdict);
                break;
            case 'pcb':
                this._inspectPCB(part, verdict);
                break;
            case 'washer':
                this._inspectWasher(part, verdict);
                break;
        }

        // Apply threshold checks based on the Calibrated parameters
        this._applyCalibrations(part, verdict);

        return verdict;
    },

    /**
     * Gear inspection logic
     */
    _inspectGear(gear, verdict) {
        const mmRatio = this.config.pixelToMmRatio;
        
        // 1. Check Teeth Count
        let teethCount = gear.defects.missingTooth ? 7 : 8;
        
        // 2. Hub Off-Center (Eccentricity)
        // Convert pixel center offsets to mm
        let eccentricityPx = 0;
        if (gear.defects.eccentricHub) {
            eccentricityPx = 5.2; // significant drift
        } else {
            eccentricityPx = 0.4 + (Math.random() * 0.5); // minor natural jitter
        }
        let eccentricityMm = parseFloat((eccentricityPx * mmRatio).toFixed(3));

        // 3. Tooth Deformation (length check)
        let toothDeformationPx = 0;
        if (gear.defects.damagedTooth) {
            toothDeformationPx = 8.5; // tooth broken by 8.5px
        } else {
            toothDeformationPx = 0.2 + (Math.random() * 0.4);
        }
        let toothDeformationMm = parseFloat((toothDeformationPx * mmRatio).toFixed(3));

        // Package metrics
        verdict.metrics = {
            teethCount: { label: "Teeth Count", val: teethCount, unit: "pcs", nominal: 8 },
            eccentricity: { label: "Hub Centering", val: eccentricityMm, unit: "mm", nominal: 0.00 },
            damagedTooth: { label: "Teeth Wear", val: toothDeformationMm, unit: "mm", nominal: 0.00 }
        };

        // Determine raw defect status before calibration tolerance check
        if (gear.defects.missingTooth) {
            verdict.passed = false;
            verdict.classLabel = "NG - Missing Tooth";
            verdict.confidence = 0.94 + (Math.random() * 0.04);
        } else if (gear.defects.eccentricHub) {
            verdict.passed = false;
            verdict.classLabel = "NG - Hub Alignment Error";
            verdict.confidence = 0.88 + (Math.random() * 0.05);
        } else if (gear.defects.damagedTooth) {
            verdict.passed = false;
            verdict.classLabel = "NG - Damaged Gear Profile";
            verdict.confidence = 0.84 + (Math.random() * 0.07);
        }
    },

    /**
     * PCB inspection logic
     */
    _inspectPCB(pcb, verdict) {
        // PCB checks 3 elements: Capacitor C1, Resistor R1, Microcontroller IC1
        let c1Present = !pcb.defects.missingC1;
        let r1Present = !pcb.defects.missingR1;
        let ic1Present = !pcb.defects.missingIC;
        
        let ic1AlignmentPx = 0;
        if (pcb.defects.misalignedIC) {
            ic1AlignmentPx = 4.8; // shifted by 4.8px
        } else {
            ic1AlignmentPx = 0.3 + (Math.random() * 0.4);
        }
        const mmRatio = this.config.pixelToMmRatio;
        let ic1AlignmentMm = parseFloat((ic1AlignmentPx * mmRatio).toFixed(3));
        
        let solderBridgeCount = pcb.defects.solderBridge ? 1 : 0;

        verdict.metrics = {
            components: { label: "Placement Count", val: (c1Present + r1Present + ic1Present), unit: "/3", nominal: 3 },
            alignment: { label: "IC Offset Deviation", val: ic1AlignmentMm, unit: "mm", nominal: 0.00 },
            solderBridges: { label: "Solder Bridging", val: solderBridgeCount, unit: "faults", nominal: 0 }
        };

        if (pcb.defects.missingC1) {
            verdict.passed = false;
            verdict.classLabel = "NG - Missing Capacitor C1";
            verdict.confidence = 0.96 + (Math.random() * 0.03);
        } else if (pcb.defects.missingR1) {
            verdict.passed = false;
            verdict.classLabel = "NG - Missing Resistor R1";
            verdict.confidence = 0.95 + (Math.random() * 0.03);
        } else if (pcb.defects.missingIC) {
            verdict.passed = false;
            verdict.classLabel = "NG - Missing IC Chip U1";
            verdict.confidence = 0.98 + (Math.random() * 0.01);
        } else if (pcb.defects.misalignedIC) {
            verdict.passed = false;
            verdict.classLabel = "NG - IC Alignment Drift";
            verdict.confidence = 0.85 + (Math.random() * 0.06);
        } else if (pcb.defects.solderBridge) {
            verdict.passed = false;
            verdict.classLabel = "NG - Pin Short Bridge";
            verdict.confidence = 0.82 + (Math.random() * 0.08);
        }
    },

    /**
     * Washer inspection logic
     */
    _inspectWasher(washer, verdict) {
        const mmRatio = this.config.pixelToMmRatio;

        // 1. Check ovality (Ideal = 1.0, damaged is e.g. 1.08)
        let ovalityFactor = 1.0;
        if (washer.defects.ovality) {
            ovalityFactor = 1.09 + (Math.random() * 0.03);
        } else {
            ovalityFactor = 1.002 + (Math.random() * 0.005);
        }
        // Calculate max diameter dev in mm
        let maxDiameterDevMm = parseFloat(((ovalityFactor - 1.0) * washer.radius * 2 * mmRatio).toFixed(3));

        // 2. Center hub drilling displacement
        let concentricDevPx = 0;
        if (washer.defects.offCenterHub) {
            concentricDevPx = 4.2;
        } else {
            concentricDevPx = 0.2 + (Math.random() * 0.3);
        }
        let concentricDevMm = parseFloat((concentricDevPx * mmRatio).toFixed(3));

        // 3. Surface Scratches
        let scratchLengthPx = 0;
        if (washer.defects.scratch) {
            scratchLengthPx = 12.5 + (Math.random() * 8.0); // 12-20px scratch
        } else {
            scratchLengthPx = 0;
        }
        let scratchLengthMm = parseFloat((scratchLengthPx * mmRatio).toFixed(3));

        verdict.metrics = {
            ovality: { label: "Dimensional Ovality", val: parseFloat(ovalityFactor.toFixed(3)), unit: "ratio", nominal: 1.00 },
            hubCenter: { label: "Bore Concentricity", val: concentricDevMm, unit: "mm", nominal: 0.00 },
            scratches: { label: "Surface Scratch Len", val: scratchLengthMm, unit: "mm", nominal: 0.00 }
        };

        if (washer.defects.scratch) {
            verdict.passed = false;
            verdict.classLabel = "NG - Surface Scratch";
            verdict.confidence = 0.81 + (Math.random() * 0.09);
        } else if (washer.defects.ovality) {
            verdict.passed = false;
            verdict.classLabel = "NG - Out of Roundness (Oval)";
            verdict.confidence = 0.91 + (Math.random() * 0.05);
        } else if (washer.defects.offCenterHub) {
            verdict.passed = false;
            verdict.classLabel = "NG - Eccentric Bore";
            verdict.confidence = 0.87 + (Math.random() * 0.06);
        }
    },

    /**
     * Evaluates metrics against user calibrations
     */
    _applyCalibrations(part, verdict) {
        // If it's already marked failed by the base physical model, we verify if it passes confidence thresholds.
        // If the AI confidence for the defect is lower than the threshold config, we classify it as OK (False alarm filtered)
        // OR if the dimensional metric is actually within user configured tolerance, we auto-pass it!
        const tolerance = this.config.tolerance; // user configurable tolerance in mm
        const confidenceThreshold = this.config.confidenceThreshold;

        // Apply tolerance rules dynamically
        if (!verdict.passed) {
            let isFiltered = false;

            if (part.type === 'gear') {
                const ecc = verdict.metrics.eccentricity.val;
                const wear = verdict.metrics.damagedTooth.val;
                // If the hub displacement is smaller than tolerance, we let it pass
                if (part.defects.eccentricHub && ecc <= tolerance) {
                    isFiltered = true;
                }
                // If tooth wear is smaller than tolerance, we let it pass
                if (part.defects.damagedTooth && wear <= tolerance) {
                    isFiltered = true;
                }
            } else if (part.type === 'pcb') {
                const shift = verdict.metrics.alignment.val;
                if (part.defects.misalignedIC && shift <= tolerance) {
                    isFiltered = true;
                }
            } else if (part.type === 'washer') {
                const innerShift = verdict.metrics.hubCenter.val;
                const scratch = verdict.metrics.scratches.val;
                // Sensitivities check for scratches (if scratch length is smaller than sensitivity in mm, filter it)
                const scratchSensitivityMm = this.config.sensitivity * this.config.pixelToMmRatio;
                if (part.defects.scratch && scratch <= scratchSensitivityMm) {
                    isFiltered = true;
                }
                if (part.defects.offCenterHub && innerShift <= tolerance) {
                    isFiltered = true;
                }
            }

            // Confidence validation
            if (verdict.confidence < confidenceThreshold) {
                // If confidence is lower than setting, we classify it as Vague/Passed or warn in logs
                isFiltered = true;
            }

            if (isFiltered) {
                verdict.passed = true;
                verdict.classLabel = "OK - Tolerated Drift";
                verdict.confidence = confidenceThreshold - 0.05; // lower confidence pass
            }
        }
    }
};

// Export to window object for browser access
window.EdgeVision = EdgeVision;
