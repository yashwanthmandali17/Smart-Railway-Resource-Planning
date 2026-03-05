# 🚂 RailSmart Planner — Smart Railway Resource Planning System

> A data-driven hackathon project that helps railway planners make smarter decisions about train allocation, passenger demand forecasting, platform utilization, and resource optimization.

---

## 📌 Problem Statement

Manual railway planning leads to overcrowding, inefficient coach/platform usage, and reactive decision-making. **RailSmart Planner** uses historical operational data and ML to:

- **Predict passenger demand** across routes and time windows
- **Recommend optimal coach allocation** to prevent overcrowding
- **Visualize platform usage** and identify bottlenecks
- **Support proactive scheduling** during peak travel periods

---

## 🖥️ Live Demo

> **React Dashboard (Artifact):** Full interactive dashboard in `railway_planner.jsx`  
> **Streamlit App:** Run locally with `streamlit run app.py`

---

## 🗂️ Project Structure

```
railsmart-planner/
├── app.py                  # Main Streamlit application
├── generate_data.py        # Synthetic dataset generator
├── railway_planner.jsx     # React dashboard (self-contained artifact)
├── railway_data.csv        # Generated dataset (auto-created on first run)
├── requirements.txt        # Python dependencies
└── README.md               # This file
```

---

## 📊 Dataset

**Synthetic dataset** generated using realistic Indian Railways parameters.

| Field | Description |
|---|---|
| `train_id` | Unique identifier (e.g., TRN-1042) |
| `route_id` | Route code (R01–R08) |
| `source` / `destination` | Station names |
| `date` | Service date |
| `day_of_week` | Monday–Sunday |
| `month` | January–December |
| `is_weekend` | 1 = weekend, 0 = weekday |
| `is_holiday` | 1 = public holiday, 0 = regular |
| `passenger_count` | Actual passengers aboard |
| `num_coaches` | Coaches attached |
| `seat_capacity` | Total seat capacity |
| `occupancy_pct` | Seat utilization percentage |
| `platform_number` | Assigned platform (1–8) |
| `delay_minutes` | Departure delay in minutes |
| `distance_km` | Route distance |

**8 routes · 120 days · ~960 trips**

### Data Generation Logic

- **Base passengers** per route derived from approximate real-world demand
- **Seasonal multipliers** applied month-by-month (Dec–Jan peak = ×1.4)
- **Holiday multiplier:** ×1.45 (Republic Day, Independence Day, Gandhi Jayanti, Diwali)
- **Weekend multiplier:** ×1.25
- **Gaussian noise** (±15%) added for realism
- **Delay model:** Correlated with occupancy (>90% → higher delay probability)

---

## 🤖 ML / Forecasting Approach

### Demand Forecasting
- **Model:** Random Forest Regressor (100 estimators)
- **Features:** `day_number`, `day_of_week`, `month`, `is_weekend`
- **Target:** Average daily passengers per train
- **Evaluation:** MAE + R² on held-out 20% test set
- **Output:** 30-day ahead demand forecast with demand level classification (High / Medium / Low)

### Recommendation Engine (Rule-Based)
Thresholds based on seat occupancy:

| Occupancy | Priority | Actions |
|---|---|---|
| ≥ 90% | 🔴 CRITICAL | Add 30% more coaches, deploy reserve train, dynamic pricing |
| 78–89% | 🟠 HIGH | Add 15% coaches on weekends/holidays |
| 62–77% | 🔵 MEDIUM | Monitor; pre-position spares |
| < 62% | 🟢 LOW | Reduce coaches to cut costs |

---

## 🚀 Setup & Usage

### Prerequisites
- Python 3.9+
- pip

### Installation

```bash
git clone https://github.com/<your-username>/railsmart-planner.git
cd railsmart-planner
pip install -r requirements.txt
```

### Run Streamlit App

```bash
streamlit run app.py
```

The app will auto-generate `railway_data.csv` on first launch if it doesn't exist.

### Generate Dataset Manually

```bash
python generate_data.py
```

### React Dashboard

Open `railway_planner.jsx` as a React artifact (e.g., in Claude.ai or a Vite React project with Recharts installed).

---

## 🧩 Technology Stack

| Layer | Technology |
|---|---|
| Language | Python 3.12 |
| Data | Pandas, NumPy |
| ML | scikit-learn (Random Forest, Linear Regression) |
| Visualization | Plotly Express + Plotly Graph Objects |
| Dashboard | Streamlit |
| React Dashboard | React 18, Recharts, Tailwind CSS |
| Data Generation | Custom synthetic generator |

---

## 📈 Dashboard Sections

1. **Overview** — KPIs, monthly trends, route comparison, day-of-week analysis
2. **Demand Analysis** — Occupancy distributions, weekend/holiday uplift, scatter analysis
3. **Forecast** — 30-day ML demand projection with confidence levels
4. **Platform Usage** — Load per platform, delay heatmap, optimization tips
5. **Recommendations** — Priority-ranked action cards with specific coach additions
6. **Raw Data** — Filterable, downloadable dataset explorer

---

## 🎯 Evaluation Alignment

| Criterion | How Addressed |
|---|---|
| Problem Understanding | 8 real Indian railway routes with realistic demand patterns |
| Innovation | ML forecasting + rule-based recommendation engine combined |
| Quality of Insights | 5 dashboard views with actionable, prioritized insights |
| Technical Approach | Random Forest ML + occupancy-driven recommendation logic |
| Ease of Use | Single `streamlit run app.py` command; no config needed |
| Presentation | Color-coded priorities, progress bars, KPI cards |

---

## 📝 Assumptions

1. Average coach capacity = **72 seats** (AC 3-tier standard)
2. Maximum coaches per train = **24** (operational constraint)
3. Occupancy above **85%** is classified as high-demand
4. Public holidays modeled: Republic Day (Jan 26), Independence Day (Aug 15), Gandhi Jayanti (Oct 2)
5. All data is **synthetic** — no real or confidential railway data used

---

## 👤 Author

Submitted for the **Smart Railway Resource Planning Hackathon**  
Solo participation · Original work

---

## 📄 License

MIT License — see `LICENSE` for details.
