"""
generate_data.py
Generates a synthetic railway dataset for the Smart Railway Resource Planning System.
All required hackathon fields are included:
  Train ID, Route (Source-Destination), Date & Time, Passenger Count / Seat Occupancy,
  Number of Coaches, Platform Number, Delay Records, Holiday/Weekend Indicator.
"""

import pandas as pd
import numpy as np
from datetime import date, datetime, timedelta, time
import random

random.seed(42)
np.random.seed(42)

ROUTES = [
    {"route_id": "R01", "source": "Mumbai",    "destination": "Delhi",      "distance_km": 1384, "base_passengers": 820},
    {"route_id": "R02", "source": "Bangalore", "destination": "Chennai",    "distance_km": 362,  "base_passengers": 540},
    {"route_id": "R03", "source": "Kolkata",   "destination": "Patna",      "distance_km": 582,  "base_passengers": 460},
    {"route_id": "R04", "source": "Hyderabad", "destination": "Pune",       "distance_km": 559,  "base_passengers": 390},
    {"route_id": "R05", "source": "Ahmedabad", "destination": "Jaipur",     "distance_km": 661,  "base_passengers": 310},
    {"route_id": "R06", "source": "Delhi",     "destination": "Lucknow",    "distance_km": 511,  "base_passengers": 570},
    {"route_id": "R07", "source": "Mumbai",    "destination": "Goa",        "distance_km": 590,  "base_passengers": 480},
    {"route_id": "R08", "source": "Chennai",   "destination": "Coimbatore", "distance_km": 496,  "base_passengers": 350},
]

# Realistic departure times (hour, minute) per route
DEPARTURE_TIMES = {
    "R01": [(6, 0),  (8, 30), (15, 45), (22,  0)],
    "R02": [(5, 30), (11, 0), (18, 15), (23, 30)],
    "R03": [(7, 0),  (13,30), (20,  0)],
    "R04": [(6, 45), (14, 0), (21, 30)],
    "R05": [(8, 0),  (16,30), (23,  0)],
    "R06": [(5, 0),  (10,30), (17,  0), (22, 45)],
    "R07": [(7, 30), (13, 0), (19, 30)],
    "R08": [(6, 15), (12,45), (20, 30)],
}

SEASONAL = [1.2, 1.0, 0.9, 0.85, 0.8, 0.75, 0.9, 1.1, 1.0, 1.15, 1.3, 1.4]
HOLIDAYS  = {(0, 26), (7, 15), (9, 2)}


def is_holiday(d):
    return (d.month - 1, d.day) in HOLIDAYS


def generate(start="2024-01-01", days=120, output_csv="railway_data.csv"):
    start_date = date.fromisoformat(start)
    records = []
    train_counter = 1000

    for delta in range(days):
        current    = start_date + timedelta(days=delta)
        month_idx  = current.month - 1
        dow        = current.weekday()
        is_weekend = dow >= 5
        holiday    = is_holiday(current)
        season_mult = SEASONAL[month_idx]
        day_mult    = 1.45 if holiday else (1.25 if is_weekend else 1.0)

        for route in ROUTES:
            for (dep_hour, dep_min) in DEPARTURE_TIMES[route["route_id"]]:
                hour_mult = 1.2 if (6 <= dep_hour <= 9 or 17 <= dep_hour <= 21) else 1.0
                noise      = np.random.uniform(0.85, 1.15)
                passengers    = int(round(route["base_passengers"] * season_mult * day_mult * hour_mult * noise))
                coaches       = min(24, max(8, int(np.ceil(passengers / 72))))
                capacity      = coaches * 72
                occupancy_pct = round((passengers / capacity) * 100, 1)
                delay_base = 12 if occupancy_pct > 90 else (6 if occupancy_pct > 75 else 2)
                delay_min  = max(0, int(round(delay_base * np.random.uniform(0.5, 1.5))))
                dep_dt = datetime.combine(current, time(dep_hour, dep_min))

                records.append({
                    "train_id":        "TRN-" + str(train_counter),
                    "route_id":        route["route_id"],
                    "source":          route["source"],
                    "destination":     route["destination"],
                    "route":           route["source"] + " - " + route["destination"],
                    "date_time":       dep_dt.strftime("%Y-%m-%d %H:%M"),
                    "date":            current.isoformat(),
                    "departure_time":  dep_dt.strftime("%H:%M"),
                    "day_of_week":     current.strftime("%A"),
                    "month":           current.strftime("%B"),
                    "is_weekend":      int(is_weekend),
                    "is_holiday":      int(holiday),
                    "passenger_count": passengers,
                    "num_coaches":     coaches,
                    "seat_capacity":   capacity,
                    "occupancy_pct":   occupancy_pct,
                    "platform_number": random.randint(1, 8),
                    "delay_minutes":   delay_min,
                    "distance_km":     route["distance_km"],
                })
                train_counter += 1

    df = pd.DataFrame(records)
    df.to_csv(output_csv, index=False)
    print("Generated " + str(len(df)) + " records -> " + output_csv)
    print("\nColumns:", list(df.columns))
    print("\nSample:")
    print(df[["train_id","route","date_time","departure_time","passenger_count",
              "occupancy_pct","num_coaches","platform_number","delay_minutes",
              "is_weekend","is_holiday"]].head(6).to_string(index=False))
    return df


if __name__ == "__main__":
    generate()
