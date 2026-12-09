Theory

Lithium-Ion Battery

A lithium-ion battery is a rechargeable electrochemical energy storage device that stores and releases electrical energy through the movement of lithium ions between two electrodes. It consists mainly of an anode (negative electrode), cathode (positive electrode), electrolyte and separator.

During charging, lithium ions move from the cathode towards the anode. During discharging, they move back towards the cathode, producing an electric current through the external circuit.

Main Components of a Lithium-Ion Battery

- Anode: The negative electrode, commonly made of graphite, which stores lithium ions during charging.
- Cathode: The positive electrode, made of lithium-based compounds.
- Electrolyte: A medium that allows lithium ions to move between the electrodes.
- Separator: A porous insulating material that prevents direct contact between the electrodes while allowing ion movement.

Battery Parameters

1. Voltage (V)

Voltage is the electrical potential difference between the two terminals of a battery. It represents the energy available per unit charge.

The SI unit of voltage is Volt (V).

2. Current (I)

Electric current represents the rate of flow of electric charge through a circuit.

Its SI unit is Ampere (A).

The relationship between current, charge and time is:

Q = I × t

Where:

- Q = Electric charge (Ah)
- I = Current (A)
- t = Time (hours)

3. Battery Capacity

Battery capacity represents the amount of electric charge a battery can deliver under specified operating conditions.

It is commonly expressed in Ampere-hour (Ah).

For example, a battery rated at 100 Ah can theoretically deliver 10 A for 10 hours under suitable conditions.

4. Electrical Power

Electrical power represents the rate at which electrical energy is transferred or consumed.

The formula is:

P = V × I

Where:

- P = Electrical power (W)
- V = Voltage (V)
- I = Current (A)

State of Charge (SoC)

State of Charge (SoC) represents the remaining charge available in a battery relative to its current full-charge capacity. It is expressed as a percentage.

SoC is an important parameter in Battery Management Systems (BMS), as it helps determine how much energy is available for further use.

SoC Calculation

The basic formula for calculating SoC is:

SoC (%) = (Remaining Capacity / Full Charge Capacity) × 100

Where:

- Remaining Capacity = Charge currently available in the battery.
- Full Charge Capacity = Maximum available capacity under the specified conditions.

Example

Consider a battery with a full-charge capacity of 100 Ah and a remaining capacity of 60 Ah.

SoC = (60 / 100) × 100

SoC = 60%

Therefore, the battery has a State of Charge of 60%.

Methods of SoC Estimation

1. Coulomb Counting Method

Coulomb Counting is a commonly used method for estimating battery SoC. It calculates the remaining charge by measuring the current entering or leaving the battery over time.

The mathematical expression is:

SoC(t) = SoC(0) - [1 / C] × ∫ I(t) dt × 100

Where:

- SoC(t) = SoC at the present time.
- SoC(0) = Initial SoC.
- C = Battery capacity in Ah.
- I(t) = Battery current.
- t = Time.

The sign convention used here considers discharge current as positive.

Key Features:

- Estimates SoC using current measurements.
- Tracks charge entering and leaving the battery.
- Provides continuous SoC estimation.
- Errors in current measurement can accumulate over time.
- Requires an initial SoC value.

2. Open Circuit Voltage (OCV) Method

The Open Circuit Voltage method estimates SoC by measuring the battery terminal voltage when no external current is flowing.

The measured voltage is compared with a predefined voltage-versus-SoC relationship for the particular battery chemistry.

Key Features:

- Uses battery voltage measurements.
- Requires a suitable OCV-SoC relationship.
- Usually requires the battery to rest before measurement.
- Can provide a useful reference for SoC estimation.
- Accuracy depends on battery chemistry and operating conditions.

State of Health (SoH)

State of Health (SoH) indicates the overall condition of a battery compared with its original condition when new.

As a lithium-ion battery ages, its ability to store energy gradually decreases and its internal resistance may increase.

SoH is generally expressed as a percentage.

SoH Calculation Based on Capacity

A commonly used capacity-based formula is:

SoH (%) = (Present Maximum Capacity / Original Rated Capacity) × 100

Where:

- Present Maximum Capacity = Maximum capacity the aged battery can currently store.
- Original Rated Capacity = Capacity of the battery when new.

Example

Consider a battery with an original rated capacity of 100 Ah. Due to ageing, its present maximum capacity has decreased to 80 Ah.

SoH = (80 / 100) × 100

SoH = 80%

Therefore, the battery retains 80% of its original rated capacity.

Factors Affecting Battery SoH

1. Charge-Discharge Cycles: Repeated charging and discharging gradually affect battery performance.
2. Temperature: Unsuitable operating temperatures can accelerate battery degradation.
3. Ageing: Chemical changes inside the battery reduce its performance over time.
4. Internal Resistance: Increasing internal resistance can reduce power delivery and efficiency.
5. Charging Conditions: Improper charging conditions can contribute to battery degradation.

Battery Management System (BMS)

A Battery Management System is an electronic system responsible for monitoring and managing the operation of a battery pack.

It helps maintain safe and efficient battery operation.

Main Functions of BMS

- Monitors battery voltage and current.
- Monitors battery temperature.
- Estimates State of Charge (SoC).
- Estimates State of Health (SoH).
- Provides protection against overcharging and excessive discharging.
- Helps maintain balanced operation of battery cells.

Lithium-Ion Battery Packs

A battery pack consists of multiple individual cells connected together to achieve the required voltage and capacity.

Series Connection

When cells are connected in series:

- The total voltage increases.
- The capacity in Ah remains approximately the same for identical cells.

For n identical cells:

V(pack) = n × V(cell)

Parallel Connection

When identical cells are connected in parallel:

- The voltage remains approximately the same.
- The total capacity increases.

For n identical cells:

C(pack) = n × C(cell)

These relationships assume identical cells operating under suitable conditions.

Applications of SoC and SoH Estimation

- Electric vehicles (EVs).
- Renewable energy storage systems.
- Battery-powered electronic devices.
- Electric energy storage in power grids.
- Industrial battery backup systems.
- Battery monitoring and management systems.

Conclusion

State of Charge and State of Health are two important parameters used to understand the performance and condition of lithium-ion batteries. SoC indicates the remaining available charge, whereas SoH indicates the battery's condition relative to its original capacity. Their estimation helps in monitoring battery performance, improving energy management and supporting the safe operation of battery packs.
