# Drone-mission-sandbox
Interactive 3D drone flight-path simulator built with JavaScript and Three.js. A* pathfinding finds energy-saving routes around buildings and no-fly zones, then re-plans in real time when wind or obstacles change. Features a moving obstacle, battery simulation and live telemetry. An engineering and physics learning project.
# Drone Mission Sandbox

# Drone Mission Sandbox

A 3D drone flight simulator that runs in the browser, built with JavaScript and Three.js.

**Live demo:** https://chalatilahun99.github.io/Drone-mission-sandbox/

## Why I made this project
I am interested in coding, physics and engineering. At Ambo Ifa Boru I took part in the Aviation Club and the Science and Technology Club. I chose a drone simulator because it brings these interests together: it lets me see how wind, speed, time and energy affect a flight.

## What it does
A drone flies from a start point (green) to a target (red) without hitting buildings or no-fly zones. You can add obstacles, move the target or change the wind while it flies, and it plans a new route.

## The physics

### 1. Adding velocities
The drone flies at 12 m/s through the air, but the air is also moving. Its velocity over the ground is the sum of the two velocities (vector addition).

The wind is split into two parts:
- **a**, along the route: a tailwind helps and a headwind slows the drone
- **c**, across the route: it pushes the drone sideways

### 2. Crab angle
To stay on its route, the drone turns slightly into the crosswind. This angle is `asin(c / 12)`.

### 3. Ground speed
Part of the drone's airspeed is used to cancel the crosswind. By Pythagoras, the ground speed is `a + √(12² − c²)`.

For example, with an 8 m/s wind, a tailwind gives 20 m/s and a headwind only 4 m/s.

### 4. Time, power and energy
- Time = distance ÷ ground speed
- Power = 180 W, plus 20 W for each 1 m/s of climbing speed
- Energy (Wh) = power (W) × time (s) ÷ 3600

A headwind makes the flight take longer, so it uses more battery.

## How the route is found
The program uses the **A\* (A-star)** algorithm.
- The sky is divided into a grid of 24 × 24 cells with 8 height levels. Each cell is 20 m.
- From each cell, the drone can move to up to 26 neighbouring cells.
- For each possible step, A* adds the energy used so far to an estimate of the energy still needed.
- It explores the most promising cell first until it reaches the target.
- The estimate assumes the best possible tailwind, so it is never too high. This lets A* find the lowest-energy route on the grid.

## How to play
1. Press **Launch drone**.
2. Click the map to add or remove buildings and no-fly zones.
3. Change the wind speed, wind direction and battery.
4. Tick **Moving obstacle** for a harder flight.
5. Drag to rotate the view and scroll to zoom.

## Files
- `index.html`: page layout
- `style.css`: design
- `sim.js`: physics and route finding
- `app.js`: 3D graphics and controls

## Limitations
This is a simplified model. It does not include drag, thrust or inertia, and the power values are examples, not measurements. The flight plays at 3× speed.

## Author
Chala Tilahun Kebaba. The code were written by me but i check my mistake AI(claude)
