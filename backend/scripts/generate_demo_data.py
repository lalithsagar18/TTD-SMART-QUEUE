import os
import datetime
import random
import pandas as pd
import numpy as np

# Ensure scripts and data directories exist
os.makedirs("backend/app/data", exist_ok=True)
os.makedirs("backend/scripts", exist_ok=True)

def generate_synthetic_data(num_days=365):
    print(f"Generating {num_days} days of hourly synthetic crowd data...")
    
    # Coordinates and Info for locations
    locations = [
        {"id": "a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d", "name": "Tirumala Temple", "capacity": 20000},
        {"id": "b2c3d4e5-f67a-8b9c-0d1e-2f3a4b5c6d7e", "name": "Vaikuntam Queue Complex", "capacity": 15000},
        {"id": "c3d4e5f6-7a8b-9c0d-1e2f-3a4b5c6d7e8f", "name": "Entry Gate 1", "capacity": 5000}
    ]
    
    start_date = datetime.datetime(2025, 8, 1, 0, 0, 0)
    records = []
    
    # Calendar properties
    festivals = [
        (datetime.date(2025, 10, 2), "Brahmotsavam"),
        (datetime.date(2025, 10, 3), "Brahmotsavam"),
        (datetime.date(2025, 10, 4), "Brahmotsavam"),
        (datetime.date(2025, 11, 1), "Deepavali"),
        (datetime.date(2026, 1, 1), "New Year"),
        (datetime.date(2026, 1, 14), "Sankranti"),
        (datetime.date(2026, 3, 28), "Rama Navami"),
        (datetime.date(2026, 4, 14), "Tamil New Year")
    ]
    festival_dates = {date: name for date, name in festivals}
    
    holidays = [
        datetime.date(2025, 8, 15), # Independence Day
        datetime.date(2025, 10, 2),  # Gandhi Jayanti
        datetime.date(2026, 1, 26),  # Republic Day
        datetime.date(2026, 5, 1)    # May Day
    ]
    
    weather_options = ["Sunny", "Rainy", "Cloudy", "Humid"]
    weather_weights = [0.6, 0.1, 0.2, 0.1]
    
    for loc in locations:
        capacity = loc["capacity"]
        loc_id = loc["id"]
        
        # Track running state for auto-correlation (previous crowd)
        last_crowd = int(capacity * 0.3)
        
        for hour_idx in range(num_days * 24):
            current_time = start_date + datetime.timedelta(hours=hour_idx)
            curr_date = current_time.date()
            hour = current_time.hour
            day_of_week = current_time.weekday() # 0 = Monday, 6 = Sunday
            is_weekend = int(day_of_week >= 5)
            
            # 1. Base diurnal pattern (morning and evening spikes)
            # TTD peaks typically around 6 AM - 11 AM, and 4 PM - 9 PM
            if 6 <= hour <= 11:
                diurnal_factor = 1.5 + 0.5 * math_sin(hour)
            elif 16 <= hour <= 21:
                diurnal_factor = 1.6 + 0.4 * math_sin(hour)
            elif 0 <= hour <= 4:
                diurnal_factor = 0.3 + 0.1 * math_sin(hour)
            else:
                diurnal_factor = 0.9 + 0.2 * math_sin(hour)
                
            # 2. Weekend multiplier
            weekend_multiplier = 1.35 if is_weekend else 1.0
            
            # 3. Festival multiplier
            is_festival = curr_date in festival_dates
            festival_name = festival_dates.get(curr_date, "None")
            festival_multiplier = 2.2 if is_festival else 1.0
            
            # 4. Holiday multiplier
            is_holiday = int(curr_date in holidays or is_festival)
            holiday_multiplier = 1.5 if (curr_date in holidays) else 1.0
            
            # Base target count
            target_crowd = int(capacity * 0.4 * diurnal_factor * weekend_multiplier * festival_multiplier * holiday_multiplier)
            
            # Random variations
            random_noise = random.randint(-int(capacity * 0.05), int(capacity * 0.05))
            current_crowd = max(10, min(capacity + 2000, target_crowd + random_noise))
            
            # Auto-regressive previous_crowd (smoothed change from last hour)
            previous_crowd = last_crowd
            current_crowd = int(0.7 * previous_crowd + 0.3 * current_crowd)
            last_crowd = current_crowd
            
            # Weather
            weather = random.choices(weather_options, weights=weather_weights)[0]
            
            # Wait time estimate (related to crowd occupancy and processing capacity)
            occupancy_percent = (current_crowd / capacity) * 100.0
            # Wait time formula with exponential congestion penalty above 80%
            base_wait = occupancy_percent * 2.0
            if occupancy_percent > 80:
                base_wait += (occupancy_percent - 80) ** 1.8
            waiting_time = max(5, round(base_wait + random.uniform(-10, 10), 1))
            
            records.append({
                "timestamp": current_time.isoformat() + "Z",
                "hour": hour,
                "day_of_week": day_of_week,
                "is_weekend": is_weekend,
                "is_holiday": is_holiday,
                "festival": festival_name,
                "weather": weather,
                "previous_crowd": previous_crowd,
                "current_crowd": current_crowd,
                "queue_capacity": capacity,
                "waiting_time": waiting_time,
                "location_id": loc_id
            })
            
    df = pd.DataFrame(records)
    # Save synthetic file
    output_path = "backend/app/data/synthetic_crowd_data.csv"
    df.to_csv(output_path, index=False)
    print(f"Dataset generated with {len(df)} rows and saved to {output_path}")

def math_sin(hour):
    # Safe sin wave for diurnal pattern simulation
    return np.sin((hour - 6) / 24 * 2 * np.pi)

if __name__ == "__main__":
    generate_synthetic_data()
