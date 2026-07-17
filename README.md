# Edge-AI Quality Inspection System (MSME Suite)

An interactive, responsive edge computer vision dashboard simulation built for Micro, Small, and Medium Enterprises (MSMEs). This dashboard is designed to showcase real-time defect analysis, calibration of Region of Interest (ROI), visual overlays, and industrial alarm triggers.

It runs **100% offline-first** on local edge machines with zero cloud dependencies, making it perfect for manufacturing environments with intermittent network connectivity.

---

## Technical Features

1. **Camera Inspection Stream**: Uses HTML5 Canvas to simulate a physical conveyor line carrying metallic components (Gears, PCBs, Washers) under an inspection camera lens.
2. **Interactive ROI Calibration**: Allows operators to enter "Calibrate" mode and draw custom bounding boxes directly on the video viewport.
3. **No-Code Calibration Sliders**: Adjust confidence thresholds, noise filtering (sensitivity), and dimensional tolerances in real-time.
4. **Interactive Defect Injection**: Test the vision engine instantly by injecting anomalies like missing gear teeth, component misalignment, solder bridges, or metallic surface scratches.
5. **Web Audio Alerts**: Synthesizes industrial warning buzzers, sirens, and beeps client-side when defects cross tolerances.
6. **Shift Diagnostics**: Includes rolling statistics (Yield rates, throughput charts) and a log table of recently checked parts.
7. **Report Exporter**: Generates a standard `.csv` log file of the shift's quality inspections for audit compliance.
8. **Operator Overrides**: Includes a modal inspector allowing humans to manually override AI decisions (Force Accept / Force Reject).

---

## How to Run Locally

Since this dashboard is written in clean, vanilla HTML5, CSS3, and ES6 JavaScript, it does not require complex compiler setups or third-party package managers. You can host it instantly using your local Python runtime.

### Step 1: Launch Python Web Server
Open a terminal (Command Prompt, PowerShell, or Bash) in the project directory:

```powershell
python -m http.server 8000
```

### Step 2: Open Browser
Open your web browser and navigate to:
```
http://localhost:8000
```

### Step 3: Run Operations
1. Click **Trigger Manual Part** or adjust the **Conveyor Belt Speed** to start items moving on the belt.
2. In the **Active Program** dropdown, toggle between **Gears**, **PCBs**, and **Washers**.
3. Under **Real-Time Defect Injector**, click a defect (e.g. *Hub Eccentricity*) and watch the AI catch the anomaly, sound the buzzer, and add a warning log in red.
4. Click **Calibrate ROI** and drag a new inspection zone rectangle to restrict search limits.
5. Click **View Capture** on any row in the shift log to review measurements, confidence metrics, and manually accept or reject the item (overriding the AI verdict).
6. Click **Export CSV Report** to download the shift quality audit sheet.
