STATE OF CHARGE (SoC) AND STATE OF HEALTH (SoH) ESTIMATION OF LI-ION BATTERY PACKS
Prepared for: Ayush Srivastava | Roll No. 2507340130022

FILES
- index.html: Interactive browser-based estimator with a 3D / VR battery-pack view.
- js/battery-vr.js: WebGL / WebXR scene (cells, HUD panels, simulation, VR input).
- lib/three.min.js: three.js r152 (MIT licence in lib/three.LICENSE.txt), bundled so it works offline.
- illustrative_battery_dataset.csv: Illustrative time-series dataset.
- capacity_fade_dataset.csv: Illustrative capacity-fade dataset.
- SoC_SoH_Project_Report_Ayush_Srivastava.pdf: Project report.

RUN
1. Extract the ZIP.
2. Open index.html in a modern browser.
3. Enter values and use the Estimate buttons.

3D / VR VIEW
- The pack is built from your Ns x Np inputs (columns = series, rows = parallel strings).
- Liquid height = SoC of the usable capacity; the grey hatched zone on top = capacity lost (100% - SoH).
- Click the 3D DISCHARGE / CHARGE / RESET buttons to run a live simulation (1 s = 20 min).
- Drag = orbit, scroll / pinch = zoom, Fullscreen button for a bigger view.
- Enter VR: WebXR headsets (Meta Quest browser, PC-VR). Needs the page served over HTTPS
  (e.g. GitHub Pages / Netlify) - WebXR is blocked for plain file:// on most headsets.
  Point a controller at a button and pull the trigger.
- Phone VR: split-screen stereo for a phone in a Cardboard-style viewer; head tracking uses the
  phone gyroscope, look at a button for 1.5 s to press it. (No lens-distortion correction.)

SIGN CONVENTION
Positive current = discharge.
Negative current = charge.

EQUATIONS
SoC_new = SoC_old - 100 * I * elapsed_time_hours / usable_capacity_Ah
SoH_percent = measured_capacity_Ah / rated_capacity_Ah * 100
V_pack = series_cells * nominal_cell_voltage
C_pack = parallel_strings * cell_capacity
E_nominal_Wh = V_pack * C_pack

IMPORTANT
This is an educational demonstrator. It is not a certified BMS and does not monitor,
control, balance or protect a physical battery. CSV data are illustrative generated
examples, not measurements from a laboratory battery test.
