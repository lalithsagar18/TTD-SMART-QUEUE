# TTD Live Smart Queue - Hackathon Demonstration Guide

This guide outlines a step-by-step script for demonstrating this project during live presentations.

---

## The Presentation Narrative
*“Traditional temple wait times force devotees to stand inside congested compartments for 10 to 20 hours. Our system introduces a digital queue token, smart queue allocation, live countdown notifications, and ML-based wait-time estimation, allowing devotees to wait in their hotel rooms and report to the gate only when their queue slot is active.”*

---

## Demo Step-by-Step Script

### Step 1: Devotee Registration & Booking
1. Open the landing screen: [http://localhost:5173](http://localhost:5173)
2. Switch language to **Telugu (తెలుగు)** using the floating dropdown. Notice how titles, login forms, and status fields translate instantly.
3. Click **Register Here** and create a Devotee account:
   - Full Name: `Lalith Sagar`
   - Mobile: `9090909090`
   - Password: `Password123`
4. Log in. Point out the welcome card and the empty state: *"No active queue token. Book your darshan."*
5. Click **Book Srivari Darshanam**. Schedule a slot for tomorrow, pick **Special Entry Darshan**, and set size to **4 pilgrims**. Check **Requires Special Assistance** and write: *“Infant stroller needed.”*
6. Click **Confirm**. You are redirected to bookings history.

### Step 2: Running Smart Allocation
1. Under your booking, click **Generate Digital Token**.
2. Explain what happens during the loading indicator: *“The backend checks Queue A, B, and C's capacities, status, and throughput rate, running a scoring formula. It assigns us to the optimal queue to balance crowd density.”*
3. The success page appears: *“We have been allocated to Queue B, Gate 2. Our estimated wait is 0 mins (since it is a fresh queue). Reporting time is scheduled.”*
4. Click **Go to Dashboard**. Show the active pass pass-code and the SVG QR code.
5. In another tab or on your phone, open the notifications bell. Point out the in-app push notification confirming token generation.

### Step 3: Admin Console & Scaling Simulator
1. Log out. Sign in as Administrator:
   - Mobile: `9999999999`
   - Password: `AdminSecurePassword123`
2. Point out the empty charts: *“Under empty initial conditions, we have no active traffic. Let's populate the system.”*
3. Click **Populate Devotees** on the Demo Simulator card.
4. Show how the database is populated with 150 tokens instantly. The Recharts occupancy bar charts and hourly transaction lines populate with data.
5. In the Queues table, point out:
   - Queue A: 104 devotees, crowd density shifts to **MEDIUM** or **HIGH**.
   - Queue wait times recalculated to reflect the new densities.
6. Click **Trigger Emergency Hold**. Check how all queue status badges switch to red `EMERGENCY` holds, locking entry verifications.

### Step 4: Gate Scanning
1. Log out. Log in as Staff:
   - Mobile: `8888888881`
   - Password: `StaffSecurePassword123`
2. Click **Launch Camera QR Scanner** and click **Simulate Valid Scan**.
3. Point out the green verification window confirming gate entry. Click **Devotee Exited Queue** to simulate them completing the visit.
