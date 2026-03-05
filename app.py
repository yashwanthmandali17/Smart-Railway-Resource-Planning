"""
app.py  —  Smart Railway Resource Planning System
Run:  streamlit run app.py
"""

import streamlit as st
import pandas as pd
import numpy as np
import plotly.express as px
import plotly.graph_objects as go
from sklearn.linear_model import LinearRegression
from sklearn.ensemble import RandomForestRegressor
from sklearn.preprocessing import LabelEncoder
from sklearn.metrics import mean_absolute_error, r2_score
import warnings
warnings.filterwarnings("ignore")

# ── Column normalisation ───────────────────────────────────────────────────────
COL_ALIASES = {
    "route_id":        ["route_id", "routeid", "route_id", "id"],
    "route":           ["route", "route_name", "origin_destination"],
    "passenger_count": ["passenger_count", "passengers", "pax", "num_passengers", "total_passengers"],
    "occupancy_pct":   ["occupancy_pct", "occupancy", "seat_occupancy", "occupancy_percent", "load_factor"],
    "num_coaches":     ["num_coaches", "coaches", "coach_count", "number_of_coaches"],
    "delay_minutes":   ["delay_minutes", "delay", "delay_mins", "departure_delay"],
    "platform_number": ["platform_number", "platform", "platform_no"],
    "is_weekend":      ["is_weekend", "weekend"],
    "is_holiday":      ["is_holiday", "holiday", "public_holiday"],
    "day_of_week":     ["day_of_week", "day", "weekday"],
    "date_time":       ["date_time", "datetime", "departure_datetime", "date_and_time", "timestamp"],
}

def normalise_columns(df):
    col_lower = {c.lower().strip().replace(" ", "_"): c for c in df.columns}
    rename_map = {}
    for target, aliases in COL_ALIASES.items():
        if target in df.columns:
            continue
        for alias in aliases:
            key = alias.lower().strip().replace(" ", "_")
            if key in col_lower:
                rename_map[col_lower[key]] = target
                break
    df = df.rename(columns=rename_map)
    if "route_id" not in df.columns:
        if "route" in df.columns:
            unique_routes = {r: f"R{i+1:02d}" for i, r in enumerate(df["route"].unique())}
            df["route_id"] = df["route"].map(unique_routes)
        else:
            df["route_id"] = "R01"
    if "route" not in df.columns:
        if "source" in df.columns and "destination" in df.columns:
            df["route"] = df["source"] + " -> " + df["destination"]
        else:
            df["route"] = df["route_id"]
    if "occupancy_pct" not in df.columns:
        if "passenger_count" in df.columns and "seat_capacity" in df.columns:
            df["occupancy_pct"] = (df["passenger_count"] / df["seat_capacity"] * 100).round(1)
        elif "passenger_count" in df.columns and "num_coaches" in df.columns:
            df["occupancy_pct"] = (df["passenger_count"] / (df["num_coaches"] * 72) * 100).round(1)
        else:
            df["occupancy_pct"] = 75.0
    defaults = {
        "passenger_count": 400, "num_coaches": 10, "delay_minutes": 5,
        "platform_number": 1, "is_weekend": 0, "is_holiday": 0, "day_of_week": "Monday",
    }
    for col, val in defaults.items():
        if col not in df.columns:
            df[col] = val
    return df


# ── Page config ───────────────────────────────────────────────────────────────
st.set_page_config(
    page_title="RailSmart Planner",
    page_icon="🚂",
    layout="wide",
    initial_sidebar_state="expanded",
)

# ── Custom CSS ────────────────────────────────────────────────────────────────
st.markdown("""
<style>
    .stMetric { background: #111827; border-radius: 12px; padding: 1rem; }
    .block-container { padding-top: 1rem; }
    h1, h2, h3 { font-weight: 800; }
    .priority-critical { background: #7F1D1D; border-left: 4px solid #EF4444;
        border-radius: 8px; padding: 12px 16px; margin: 8px 0; }
    .priority-high { background: #78350F; border-left: 4px solid #F59E0B;
        border-radius: 8px; padding: 12px 16px; margin: 8px 0; }
    .priority-medium { background: #1E3A5F; border-left: 4px solid #3B82F6;
        border-radius: 8px; padding: 12px 16px; margin: 8px 0; }
    .priority-low { background: #064E3B; border-left: 4px solid #10B981;
        border-radius: 8px; padding: 12px 16px; margin: 8px 0; }
</style>
""", unsafe_allow_html=True)


# ── Data loading ──────────────────────────────────────────────────────────────
@st.cache_data
def load_data(csv_path="railway_data.csv"):
    try:
        df = pd.read_csv(csv_path, parse_dates=["date"])
    except FileNotFoundError:
        from generate_data import generate
        generate(output_csv=csv_path)
        df = pd.read_csv(csv_path)
    if "date" in df.columns: df["date"] = pd.to_datetime(df["date"], errors="coerce")
    if "date_time" in df.columns: df["date_time"] = pd.to_datetime(df["date_time"], errors="coerce")
    return df


# ── ML: demand forecasting ────────────────────────────────────────────────────
@st.cache_data
def train_forecast_model(df: pd.DataFrame):
    daily = df.groupby("date").agg(
        avg_passengers=("passenger_count", "mean"),
    ).reset_index().sort_values("date")

    daily["day_num"]  = range(len(daily))
    daily["dow"]      = daily["date"].dt.dayofweek
    daily["month"]    = daily["date"].dt.month
    daily["is_weekend"] = (daily["dow"] >= 5).astype(int)

    features = ["day_num", "dow", "month", "is_weekend"]
    X = daily[features]
    y = daily["avg_passengers"]

    model = RandomForestRegressor(n_estimators=100, random_state=42)
    model.fit(X, y)

    split = int(len(daily) * 0.8)
    y_pred_test = model.predict(X.iloc[split:])
    mae = mean_absolute_error(y.iloc[split:], y_pred_test)
    r2 = r2_score(y.iloc[split:], y_pred_test)

    return model, daily, mae, r2, features


@st.cache_data
def forecast_next_days(_model, daily, features, horizon=30):
    last_day_num = daily["day_num"].max()
    last_date    = daily["date"].max()
    rows = []
    for i in range(1, horizon + 1):
        d = last_date + pd.Timedelta(days=i)
        rows.append({
            "date":       d,
            "day_num":    last_day_num + i,
            "dow":        d.dayofweek,
            "month":      d.month,
            "is_weekend": int(d.dayofweek >= 5),
        })
    future = pd.DataFrame(rows)
    future["predicted_passengers"] = _model.predict(future[features]).round().astype(int)
    return future


# ── Recommendation engine ─────────────────────────────────────────────────────
def compute_recommendations(df: pd.DataFrame) -> pd.DataFrame:
    grp = df.groupby("route_id").agg(
        route          = ("route", "first"),
        avg_passengers = ("passenger_count", "mean"),
        avg_occupancy  = ("occupancy_pct",   "mean"),
        avg_coaches    = ("num_coaches",     "mean"),
        avg_delay      = ("delay_minutes",   "mean"),
        high_demand_pct= ("occupancy_pct",   lambda x: (x > 85).mean() * 100),
    ).reset_index().round(1)

    def classify(occ):
        if occ >= 90: return "CRITICAL"
        if occ >= 78: return "HIGH"
        if occ >= 62: return "MEDIUM"
        return "LOW"

    def rec_text(row):
        lines = []
        occ = row.avg_occupancy
        if occ >= 90:
            add = int(np.ceil(row.avg_coaches * 0.3))
            lines += [f"Add {add} coaches immediately",
                      "Deploy reserve train during peak windows",
                      "Enable dynamic pricing to spread demand"]
        elif occ >= 78:
            add = int(np.ceil(row.avg_coaches * 0.15))
            lines += [f"Add {add} coaches on weekends/holidays",
                      "Schedule maintenance during off-peak hours"]
        elif occ >= 62:
            lines += ["Monitor trend; pre-position spare coaches",
                      "Optimise departure times for better load spread"]
        else:
            lines += ["Reduce coach count by 1-2 on low-demand days",
                      "Consider combined service to cut costs"]
        if row.avg_delay > 8:
            lines.append("Investigate platform turnaround bottlenecks")
        return " | ".join(lines)

    grp["priority"]       = grp["avg_occupancy"].apply(classify)
    grp["recommendations"] = grp.apply(rec_text, axis=1)
    grp["extra_coaches"]  = grp.apply(
        lambda r: int(np.ceil(r.avg_coaches * (0.3 if r.avg_occupancy >= 90 else 0.15)))
        if r.avg_occupancy >= 78 else 0, axis=1
    )
    return grp.sort_values("avg_occupancy", ascending=False)


# ─── APP ──────────────────────────────────────────────────────────────────────
def main():
    # Sidebar
    st.sidebar.title("Rail Planner")
    st.sidebar.caption("Smart Railway Resource Planning")

    page = st.sidebar.radio("Navigate", [
        "📊 Overview",
        "📈 Demand Analysis",
        "🔮 Forecast",
        "🚉 Platform Usage",
        "💡 Recommendations",
        "📋 Raw Data",
    ])

    # File upload
    uploaded = st.sidebar.file_uploader("Upload your CSV (optional)", type="csv")
    if uploaded:
        df = pd.read_csv(uploaded)
        date_col = next((c for c in df.columns if "date" in c.lower()), None)
        if date_col and date_col != "date":
            df = df.rename(columns={date_col: "date"})
        if "date" in df.columns:
            df["date"] = pd.to_datetime(df["date"], errors="coerce")
        else:
            st.sidebar.warning("No date column found — time-based charts may not render.")
        df = normalise_columns(df)
        st.sidebar.success(f"Loaded {len(df):,} rows from upload.")
    else:
        df = load_data()
        st.sidebar.info(f"Using synthetic dataset: {len(df):,} trips")

    recs = compute_recommendations(df)

    # ── KPIs ──────────────────────────────────────────────────────────────────
    total_pass  = df["passenger_count"].sum()
    avg_occ     = df["occupancy_pct"].mean()
    critical_n  = (recs["priority"] == "CRITICAL").sum()
    avg_delay   = df["delay_minutes"].mean()

    # ── PAGE: Overview ────────────────────────────────────────────────────────
    if page == "📊 Overview":
        st.title("Smart Railway Resource Planning")

        c1, c2, c3, c4 = st.columns(4)
        c1.metric("Total Passengers", f"{total_pass/1e6:.2f}M")
        c2.metric("Avg Seat Occupancy", f"{avg_occ:.1f}%",
                  delta="⚠️ Above Target" if avg_occ > 80 else "✅ Healthy")
        c3.metric("Critical Routes", critical_n,
                  delta="Needs immediate action" if critical_n else "All good")
        c4.metric("Avg Delay", f"{avg_delay:.1f} min",
                  delta="🔴 High" if avg_delay > 8 else "🟢 OK")

        # Monthly passengers
        monthly = df.groupby(df["date"].dt.to_period("M")).agg(
            avg_pass=("passenger_count", "mean")).reset_index()
        monthly["date"] = monthly["date"].astype(str)
        fig = px.area(monthly, x="date", y="avg_pass",
                      title="Monthly Avg Passengers per Train",
                      labels={"avg_pass": "Avg Passengers", "date": "Month"},
                      color_discrete_sequence=["#00D4FF"])
        st.plotly_chart(fig, use_container_width=True)

        col1, col2 = st.columns(2)
        # Route occupancy bar
        fig2 = px.bar(recs, x="route", y="avg_occupancy",
                      color="priority",
                      color_discrete_map={"CRITICAL": "#EF4444", "HIGH": "#F59E0B",
                                         "MEDIUM": "#3B82F6", "LOW": "#10B981"},
                      title="Average Occupancy by Route",
                      labels={"avg_occupancy": "Occupancy %", "route": "Route"})
        fig2.add_hline(y=85, line_dash="dash", line_color="red",
                       annotation_text="85% Critical Threshold")
        col1.plotly_chart(fig2, use_container_width=True)

        # Weekday heatmap
        dow_data = df.groupby("day_of_week")["passenger_count"].mean().reindex(
            ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"])
        fig3 = px.bar(x=dow_data.index, y=dow_data.values,
                      title="Avg Passengers by Day of Week",
                      labels={"x": "Day", "y": "Avg Passengers"},
                      color=dow_data.values, color_continuous_scale="Turbo")
        col2.plotly_chart(fig3, use_container_width=True)

    # ── PAGE: Demand Analysis ─────────────────────────────────────────────────
    elif page == "📈 Demand Analysis":
        st.title("📈 Demand Analysis")

        route_sel = st.selectbox("Select Route", ["All"] + df["route"].unique().tolist())
        df_f = df if route_sel == "All" else df[df["route"] == route_sel]

        # Occupancy distribution
        fig = px.histogram(df_f, x="occupancy_pct", nbins=20,
                           color_discrete_sequence=["#7C3AED"],
                           title="Occupancy Distribution (%)",
                           labels={"occupancy_pct": "Occupancy %"})
        fig.add_vline(x=85, line_dash="dash", line_color="red",
                      annotation_text="85% Crowd Threshold")
        st.plotly_chart(fig, use_container_width=True)

        col1, col2 = st.columns(2)

        # Weekend vs Weekday
        wknd = df_f.groupby("is_weekend")["passenger_count"].mean().reset_index()
        wknd["type"] = wknd["is_weekend"].map({0: "Weekday", 1: "Weekend"})
        fig2 = px.bar(wknd, x="type", y="passenger_count",
                      color="type", title="Weekday vs Weekend Avg Passengers",
                      color_discrete_sequence=["#00D4FF", "#FF6B35"])
        col1.plotly_chart(fig2, use_container_width=True)

        # Holiday effect
        hol = df_f.groupby("is_holiday")["passenger_count"].mean().reset_index()
        hol["type"] = hol["is_holiday"].map({0: "Regular", 1: "Holiday"})
        fig3 = px.bar(hol, x="type", y="passenger_count",
                      color="type", title="Holiday vs Regular Day",
                      color_discrete_sequence=["#10B981", "#EF4444"])
        col2.plotly_chart(fig3, use_container_width=True)

        # Scatter: passengers vs delay
        fig4 = px.scatter(df_f, x="occupancy_pct", y="delay_minutes",
                          color="route", title="Occupancy vs Delay (all routes)",
                          labels={"occupancy_pct": "Occupancy %",
                                  "delay_minutes": "Delay (min)"})
        st.plotly_chart(fig4, use_container_width=True)

    # ── PAGE: Forecast ────────────────────────────────────────────────────────
    elif page == "🔮 Forecast":
        st.title("🔮 Demand Forecast")

        model, daily, mae, r2, features = train_forecast_model(df)
        future = forecast_next_days(model, daily, features, horizon=30)

        st.markdown(f"""
        **Model:** Random Forest Regressor  
        **MAE (test set):** {mae:.1f} passengers/day  
        **R² score:** {r2:.3f}  
        **Forecast horizon:** 30 days
        """)

        # Historical + forecast chart
        hist_chart = daily[["date", "avg_passengers"]].copy()
        hist_chart["type"] = "Historical"
        hist_chart.rename(columns={"avg_passengers": "passengers"}, inplace=True)

        fut_chart = future[["date", "predicted_passengers"]].copy()
        fut_chart["type"] = "Forecast"
        fut_chart.rename(columns={"predicted_passengers": "passengers"}, inplace=True)

        combined = pd.concat([hist_chart, fut_chart])
        fig = px.line(combined, x="date", y="passengers", color="type",
                      title="Avg Daily Passenger Demand — Historical + 30-Day Forecast",
                      color_discrete_map={"Historical": "#00D4FF", "Forecast": "#7C3AED"})
        st.plotly_chart(fig, use_container_width=True)

        st.subheader("Next 30 Days — Predicted Demand")
        future["demand_level"] = future["predicted_passengers"].apply(
            lambda x: "🔴 High" if x > 550 else ("🟡 Medium" if x > 430 else "🟢 Low"))
        st.dataframe(
            future[["date", "predicted_passengers", "demand_level"]].rename(
                columns={"date": "Date", "predicted_passengers": "Predicted Avg Passengers",
                         "demand_level": "Demand Level"}),
            use_container_width=True, hide_index=True
        )

    # ── PAGE: Platform Usage ──────────────────────────────────────────────────
    elif page == "🚉 Platform Usage":
        st.title("🚉 Platform Usage")

        plat = df.groupby("platform_number").agg(
            avg_delay=("delay_minutes", "mean"),
            avg_passengers=("passenger_count", "mean"),
        )
        plat["trips"] = df.groupby("platform_number").size()
        plat = plat.reset_index().round(1)

        col1, col2 = st.columns(2)

        fig1 = px.bar(plat, x="platform_number", y="trips",
                      color="trips", color_continuous_scale="Blues",
                      title="Total Trips per Platform",
                      labels={"platform_number": "Platform", "trips": "Trips"})
        col1.plotly_chart(fig1, use_container_width=True)

        fig2 = px.bar(plat, x="platform_number", y="avg_delay",
                      color="avg_delay", color_continuous_scale="RdYlGn_r",
                      title="Avg Delay per Platform (min)",
                      labels={"platform_number": "Platform", "avg_delay": "Avg Delay (min)"})
        col2.plotly_chart(fig2, use_container_width=True)

        st.subheader("Platform Summary Table")
        st.dataframe(plat.rename(columns={
            "platform_number": "Platform", "trips": "Total Trips",
            "avg_delay": "Avg Delay (min)", "avg_passengers": "Avg Passengers"
        }), use_container_width=True, hide_index=True)

    # ── PAGE: Recommendations ─────────────────────────────────────────────────
    elif page == "💡 Recommendations":
        st.title("💡 Smart Recommendations")

        priority_filter = st.multiselect(
            "Filter by Priority",
            options=["CRITICAL", "HIGH", "MEDIUM", "LOW"],
            default=["CRITICAL", "HIGH", "MEDIUM", "LOW"],
        )
        filtered = recs[recs["priority"].isin(priority_filter)]

        for _, row in filtered.iterrows():
            priority_class = f"priority-{row['priority'].lower()}"
            icon = {"CRITICAL": "🔴", "HIGH": "🟠", "MEDIUM": "🔵", "LOW": "🟢"}[row["priority"]]
            st.markdown(f"""
<div class="{priority_class}">
<strong>{icon} {row['route']}</strong>  
<small>Occupancy: <b>{row['avg_occupancy']:.1f}%</b> | Avg Passengers: <b>{int(row['avg_passengers']):,}</b> | 
Avg Coaches: <b>{row['avg_coaches']:.0f}</b> | Avg Delay: <b>{row['avg_delay']:.1f} min</b> | 
High-Demand Days: <b>{row['high_demand_pct']:.0f}%</b></small><br><br>
📋 <b>Actions:</b> {row['recommendations']}<br>
{"🚃 <b>Add " + str(row['extra_coaches']) + " extra coaches</b>" if row['extra_coaches'] > 0 else ""}
</div>
""", unsafe_allow_html=True)

    # ── PAGE: Raw Data ────────────────────────────────────────────────────────
    elif page == "📋 Raw Data":
        st.title("📋 Raw Dataset")

        route_f = st.selectbox("Filter Route", ["All"] + df["route"].unique().tolist())
        df_show = df if route_f == "All" else df[df["route"] == route_f]

        cols_to_show = [c for c in [
        "train_id", "route", "date_time", "departure_time", "date",
        "passenger_count", "num_coaches", "seat_capacity", "occupancy_pct",
        "platform_number", "delay_minutes", "is_weekend", "is_holiday"
    ] if c in df_show.columns]
        st.dataframe(df_show[cols_to_show].head(200), use_container_width=True, hide_index=True)

        csv = df_show.to_csv(index=False).encode()
        st.download_button("⬇️ Download CSV", csv, "railway_data.csv", "text/csv")


if __name__ == "__main__":
    main()
