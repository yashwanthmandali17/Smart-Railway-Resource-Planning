import { useState, useEffect, useMemo } from "react";
import {
  LineChart, Line, BarChart, Bar, AreaChart, Area, ScatterChart, Scatter,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  PieChart, Pie, Cell, RadarChart, Radar, PolarGrid, PolarAngleAxis
} from "recharts";

// ─── SYNTHETIC DATA GENERATION ───────────────────────────────────────────────
function generateDataset() {
  const routes = [
    { id: "R01", src: "Mumbai", dst: "Delhi", distance: 1384, basePassengers: 820 },
    { id: "R02", src: "Bangalore", dst: "Chennai", distance: 362, basePassengers: 540 },
    { id: "R03", src: "Kolkata", dst: "Patna", distance: 582, basePassengers: 460 },
    { id: "R04", src: "Hyderabad", dst: "Pune", distance: 559, basePassengers: 390 },
    { id: "R05", src: "Ahmedabad", dst: "Jaipur", distance: 661, basePassengers: 310 },
    { id: "R06", src: "Delhi", dst: "Lucknow", distance: 511, basePassengers: 570 },
    { id: "R07", src: "Mumbai", dst: "Goa", distance: 590, basePassengers: 480 },
    { id: "R08", src: "Chennai", dst: "Coimbatore", distance: 496, basePassengers: 350 },
  ];

  const trains = [];
  const startDate = new Date("2024-01-01");
  let trainId = 1000;

  for (let d = 0; d < 120; d++) {
    const date = new Date(startDate);
    date.setDate(date.getDate() + d);
    const dow = date.getDay();
    const isWeekend = dow === 0 || dow === 6;
    const month = date.getMonth();
    const isHoliday =
      (month === 0 && date.getDate() === 26) ||
      (month === 7 && date.getDate() === 15) ||
      (month === 9 && date.getDate() === 2) ||
      (d >= 28 && d <= 35);  // Diwali cluster

    const seasonMultiplier = [1.2, 1.0, 0.9, 0.85, 0.8, 0.75, 0.9, 1.1, 1.0, 1.15, 1.3, 1.4][month];
    const dayMultiplier = isHoliday ? 1.45 : isWeekend ? 1.25 : 1.0;

    routes.forEach((route) => {
      const noise = 0.85 + Math.random() * 0.30;
      const passengers = Math.round(
        route.basePassengers * seasonMultiplier * dayMultiplier * noise
      );
      const coaches = Math.min(24, Math.max(8, Math.ceil(passengers / 72)));
      const capacity = coaches * 72;
      const occupancy = Math.round((passengers / capacity) * 100);
      const platforms = [1, 2, 3, 4, 5, 6, 7, 8];
      const platform = platforms[Math.floor(Math.random() * platforms.length)];
      const delayBase = occupancy > 90 ? 12 : occupancy > 75 ? 6 : 2;
      const delay = Math.max(0, Math.round(delayBase * (0.5 + Math.random())));

      trains.push({
        trainId: `TRN-${trainId++}`,
        routeId: route.id,
        route: `${route.src} → ${route.dst}`,
        source: route.src,
        destination: route.dst,
        date: date.toISOString().split("T")[0],
        dateObj: new Date(date),
        dow,
        month,
        isWeekend,
        isHoliday,
        passengers,
        coaches,
        capacity,
        occupancy,
        platform,
        delay,
        distance: route.distance,
        seasonMultiplier,
        dayMultiplier,
      });
    });
  }

  return { trains, routes };
}

// ─── SIMPLE LINEAR REGRESSION ─────────────────────────────────────────────────
function linearRegression(xs, ys) {
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  const num = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0);
  const den = xs.reduce((s, x) => s + (x - mx) ** 2, 0);
  const slope = den === 0 ? 0 : num / den;
  const intercept = my - slope * mx;
  return (x) => slope * x + intercept;
}

// ─── FORECASTING ──────────────────────────────────────────────────────────────
function forecastDemand(trains) {
  const byDate = {};
  trains.forEach((t) => {
    if (!byDate[t.date]) byDate[t.date] = { total: 0, count: 0 };
    byDate[t.date].total += t.passengers;
    byDate[t.date].count += 1;
  });

  const sorted = Object.entries(byDate)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, v], i) => ({ date, avg: Math.round(v.total / v.count), i }));

  const xs = sorted.map((d) => d.i);
  const ys = sorted.map((d) => d.avg);
  const predict = linearRegression(xs, ys);

  const forecast = [];
  for (let f = 1; f <= 30; f++) {
    const nextI = sorted.length + f - 1;
    const nextDate = new Date("2024-05-01");
    nextDate.setDate(nextDate.getDate() + f - 1);
    forecast.push({
      date: nextDate.toISOString().split("T")[0],
      predicted: Math.max(0, Math.round(predict(nextI))),
      isForecast: true,
    });
  }

  return { historical: sorted, forecast };
}

// ─── RECOMMENDATIONS ENGINE ───────────────────────────────────────────────────
function generateRecommendations(trains) {
  const routeStats = {};
  trains.forEach((t) => {
    if (!routeStats[t.routeId]) {
      routeStats[t.routeId] = {
        route: t.route, routeId: t.routeId,
        totalPassengers: 0, totalOccupancy: 0,
        highDemandDays: 0, avgCoaches: 0,
        totalDelay: 0, count: 0,
      };
    }
    const r = routeStats[t.routeId];
    r.totalPassengers += t.passengers;
    r.totalOccupancy += t.occupancy;
    r.totalDelay += t.delay;
    if (t.occupancy > 85) r.highDemandDays++;
    r.avgCoaches += t.coaches;
    r.count++;
  });

  return Object.values(routeStats).map((r) => {
    const avgOcc = Math.round(r.totalOccupancy / r.count);
    const avgCoaches = Math.round(r.avgCoaches / r.count);
    const avgDelay = Math.round(r.totalDelay / r.count);
    const highDemandPct = Math.round((r.highDemandDays / r.count) * 100);

    let priority = "LOW";
    let recommendations = [];
    let additionalCoaches = 0;

    if (avgOcc >= 90) {
      priority = "CRITICAL";
      additionalCoaches = Math.ceil(avgCoaches * 0.3);
      recommendations.push(`Add ${additionalCoaches} coaches immediately`);
      recommendations.push("Deploy reserve train during peak hours");
      recommendations.push("Enable dynamic pricing to redistribute demand");
    } else if (avgOcc >= 78) {
      priority = "HIGH";
      additionalCoaches = Math.ceil(avgCoaches * 0.15);
      recommendations.push(`Add ${additionalCoaches} coaches on weekends/holidays`);
      recommendations.push("Schedule maintenance during off-peak windows");
    } else if (avgOcc >= 62) {
      priority = "MEDIUM";
      recommendations.push("Monitor demand trend; pre-position spare coaches");
      recommendations.push("Optimize departure times for better load spread");
    } else {
      recommendations.push("Reduce coach count by 1–2 on low-demand days");
      recommendations.push("Consider combined service to cut operational costs");
    }

    if (avgDelay > 8) recommendations.push("Investigate platform turnaround bottlenecks");

    return {
      ...r, avgOcc, avgCoaches, avgDelay, highDemandPct,
      priority, recommendations, additionalCoaches,
      avgPassengers: Math.round(r.totalPassengers / r.count),
    };
  }).sort((a, b) => b.avgOcc - a.avgOcc);
}

// ─── PLATFORM UTILIZATION ─────────────────────────────────────────────────────
function getPlatformStats(trains) {
  const stats = {};
  for (let p = 1; p <= 8; p++) stats[p] = { platform: p, count: 0, avgDelay: 0, totalDelay: 0 };
  trains.forEach((t) => {
    stats[t.platform].count++;
    stats[t.platform].totalDelay += t.delay;
  });
  return Object.values(stats).map((s) => ({
    ...s,
    avgDelay: s.count ? Math.round(s.totalDelay / s.count) : 0,
    utilization: Math.round((s.count / trains.length) * 100 * 8),
  }));
}

// ─── COLORS & THEME ───────────────────────────────────────────────────────────
const COLORS = {
  primary: "#00D4FF",
  secondary: "#FF6B35",
  accent: "#7C3AED",
  success: "#10B981",
  warning: "#F59E0B",
  danger: "#EF4444",
  bg: "#0A0E1A",
  card: "#111827",
  border: "#1F2937",
  text: "#F9FAFB",
  muted: "#6B7280",
  chartColors: ["#00D4FF", "#FF6B35", "#7C3AED", "#10B981", "#F59E0B", "#EF4444", "#06B6D4", "#8B5CF6"],
};

const PRIORITY_CONFIG = {
  CRITICAL: { bg: "#7F1D1D", border: "#EF4444", text: "#FCA5A5", badge: "#DC2626" },
  HIGH:     { bg: "#78350F", border: "#F59E0B", text: "#FCD34D", badge: "#D97706" },
  MEDIUM:   { bg: "#1E3A5F", border: "#3B82F6", text: "#93C5FD", badge: "#2563EB" },
  LOW:      { bg: "#064E3B", border: "#10B981", text: "#6EE7B7", badge: "#059669" },
};

// ─── COMPONENTS ───────────────────────────────────────────────────────────────
const Card = ({ children, style = {}, className = "" }) => (
  <div style={{
    background: COLORS.card, border: `1px solid ${COLORS.border}`,
    borderRadius: 16, padding: 24, ...style
  }} className={className}>{children}</div>
);

const KPICard = ({ label, value, sub, color = COLORS.primary, icon }) => (
  <div style={{
    background: `linear-gradient(135deg, ${COLORS.card} 0%, #161D2E 100%)`,
    border: `1px solid ${COLORS.border}`, borderRadius: 16, padding: "20px 24px",
    position: "relative", overflow: "hidden"
  }}>
    <div style={{
      position: "absolute", top: -20, right: -20, fontSize: 80,
      opacity: 0.06, userSelect: "none"
    }}>{icon}</div>
    <div style={{ color: COLORS.muted, fontSize: 12, fontWeight: 600, letterSpacing: 2, textTransform: "uppercase", marginBottom: 8 }}>{label}</div>
    <div style={{ color, fontSize: 32, fontWeight: 800, lineHeight: 1, marginBottom: 4, fontFamily: "'Space Mono', monospace" }}>{value}</div>
    <div style={{ color: COLORS.muted, fontSize: 13 }}>{sub}</div>
  </div>
);

const PriorityBadge = ({ p }) => (
  <span style={{
    background: PRIORITY_CONFIG[p].badge, color: "#fff",
    padding: "3px 10px", borderRadius: 20, fontSize: 11, fontWeight: 700, letterSpacing: 1
  }}>{p}</span>
);

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{
      background: "#1F2937", border: `1px solid ${COLORS.border}`,
      borderRadius: 10, padding: "10px 14px", fontSize: 13
    }}>
      <div style={{ color: COLORS.muted, marginBottom: 6, fontWeight: 600 }}>{label}</div>
      {payload.map((p, i) => (
        <div key={i} style={{ color: p.color, display: "flex", gap: 8, alignItems: "center" }}>
          <span style={{ width: 8, height: 8, borderRadius: "50%", background: p.color, display: "inline-block" }} />
          <span style={{ color: COLORS.muted }}>{p.name}:</span>
          <strong style={{ color: "#fff" }}>{typeof p.value === "number" ? p.value.toLocaleString() : p.value}</strong>
        </div>
      ))}
    </div>
  );
};

// ─── MAIN APP ─────────────────────────────────────────────────────────────────
export default function RailwayPlanner() {
  const [activeTab, setActiveTab] = useState("overview");
  const [selectedRoute, setSelectedRoute] = useState("ALL");
  const [filterPriority, setFilterPriority] = useState("ALL");

  const { trains, routes } = useMemo(() => generateDataset(), []);
  const recommendations = useMemo(() => generateRecommendations(trains), [trains]);
  const platformStats = useMemo(() => getPlatformStats(trains), [trains]);
  const { historical, forecast } = useMemo(() => forecastDemand(trains), [trains]);

  // KPIs
  const totalPassengers = trains.reduce((s, t) => s + t.passengers, 0);
  const avgOccupancy = Math.round(trains.reduce((s, t) => s + t.occupancy, 0) / trains.length);
  const criticalRoutes = recommendations.filter((r) => r.priority === "CRITICAL").length;
  const avgDelay = Math.round(trains.reduce((s, t) => s + t.delay, 0) / trains.length);
  const highDemandTrips = trains.filter((t) => t.occupancy > 85).length;

  // Chart data
  const monthlyData = useMemo(() => {
    const months = ["Jan", "Feb", "Mar", "Apr"];
    return months.map((m, i) => {
      const monthTrains = trains.filter((t) => t.month === i);
      return {
        month: m,
        passengers: Math.round(monthTrains.reduce((s, t) => s + t.passengers, 0) / Math.max(1, monthTrains.length)),
        occupancy: Math.round(monthTrains.reduce((s, t) => s + t.occupancy, 0) / Math.max(1, monthTrains.length)),
        delay: Math.round(monthTrains.reduce((s, t) => s + t.delay, 0) / Math.max(1, monthTrains.length)),
      };
    });
  }, [trains]);

  const routeCompare = recommendations.map((r) => ({
    route: r.route.split("→")[0].trim() + "→" + r.route.split("→")[1]?.trim().substring(0, 8),
    occupancy: r.avgOcc,
    passengers: r.avgPassengers,
    delay: r.avgDelay,
  }));

  const occupancyDist = useMemo(() => {
    const buckets = [
      { range: "0–50%", min: 0, max: 50 },
      { range: "51–70%", min: 51, max: 70 },
      { range: "71–85%", min: 71, max: 85 },
      { range: "86–95%", min: 86, max: 95 },
      { range: "96–100%", min: 96, max: 100 },
    ];
    return buckets.map((b) => ({
      range: b.range,
      count: trains.filter((t) => t.occupancy >= b.min && t.occupancy <= b.max).length,
    }));
  }, [trains]);

  const forecastChartData = [
    ...historical.slice(-30).map((d) => ({ date: d.date.slice(5), actual: d.avg, predicted: null })),
    ...forecast.map((d) => ({ date: d.date.slice(5), actual: null, predicted: d.predicted })),
  ];

  const weekdayData = [
    { day: "Mon", avg: 0, count: 0 }, { day: "Tue", avg: 0, count: 0 },
    { day: "Wed", avg: 0, count: 0 }, { day: "Thu", avg: 0, count: 0 },
    { day: "Fri", avg: 0, count: 0 }, { day: "Sat", avg: 0, count: 0 },
    { day: "Sun", avg: 0, count: 0 },
  ];
  trains.forEach((t) => {
    const i = t.dow === 0 ? 6 : t.dow - 1;
    weekdayData[i].avg += t.passengers;
    weekdayData[i].count++;
  });
  weekdayData.forEach((d) => { if (d.count) d.avg = Math.round(d.avg / d.count); });

  const pieData = [
    { name: "Critical", value: recommendations.filter(r => r.priority === "CRITICAL").length },
    { name: "High", value: recommendations.filter(r => r.priority === "HIGH").length },
    { name: "Medium", value: recommendations.filter(r => r.priority === "MEDIUM").length },
    { name: "Low", value: recommendations.filter(r => r.priority === "LOW").length },
  ];
  const pieCols = [COLORS.danger, COLORS.warning, COLORS.primary, COLORS.success];

  const tabs = [
    { id: "overview", label: "📊 Overview", },
    { id: "demand", label: "📈 Demand Analysis" },
    { id: "forecast", label: "🔮 Forecast" },
    { id: "platform", label: "🚉 Platform Usage" },
    { id: "recommendations", label: "💡 Recommendations" },
    { id: "data", label: "📋 Raw Data" },
  ];

  const filteredRecs = recommendations.filter(
    (r) => filterPriority === "ALL" || r.priority === filterPriority
  );

  return (
    <div style={{
      background: COLORS.bg, minHeight: "100vh", color: COLORS.text,
      fontFamily: "'Inter', 'Segoe UI', sans-serif", fontSize: 14
    }}>
      {/* Header */}
      <div style={{
        background: `linear-gradient(135deg, #0D1117 0%, #111827 50%, #0A0E1A 100%)`,
        borderBottom: `1px solid ${COLORS.border}`, padding: "0 32px"
      }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingTop: 20, paddingBottom: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <div style={{
              background: `linear-gradient(135deg, ${COLORS.primary}, ${COLORS.accent})`,
              borderRadius: 12, width: 44, height: 44, display: "flex", alignItems: "center",
              justifyContent: "center", fontSize: 22
            }}>🚂</div>
            <div>
              <div style={{ fontSize: 20, fontWeight: 800, letterSpacing: -0.5 }}>
                RailSmart <span style={{ color: COLORS.primary }}>Planner</span>
              </div>
              <div style={{ color: COLORS.muted, fontSize: 12 }}>Smart Railway Resource Planning System</div>
            </div>
          </div>
          <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
            <div style={{
              background: "#0F2027", border: `1px solid #10B981`, color: "#10B981",
              borderRadius: 8, padding: "6px 14px", fontSize: 12, fontWeight: 600
            }}>● LIVE</div>
            <div style={{ color: COLORS.muted, fontSize: 12 }}>120-day dataset · 8 routes · {trains.length.toLocaleString()} trips</div>
          </div>
        </div>
        {/* Tabs */}
        <div style={{ display: "flex", gap: 4 }}>
          {tabs.map((tab) => (
            <button key={tab.id} onClick={() => setActiveTab(tab.id)} style={{
              background: activeTab === tab.id ? COLORS.primary : "transparent",
              color: activeTab === tab.id ? "#000" : COLORS.muted,
              border: "none", borderRadius: "8px 8px 0 0", padding: "10px 18px",
              cursor: "pointer", fontWeight: activeTab === tab.id ? 700 : 500,
              fontSize: 13, transition: "all 0.2s"
            }}>{tab.label}</button>
          ))}
        </div>
      </div>

      <div style={{ padding: "28px 32px", maxWidth: 1400, margin: "0 auto" }}>

        {/* ── OVERVIEW TAB ── */}
        {activeTab === "overview" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            {/* KPIs */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 16 }}>
              <KPICard label="Total Passengers" value={`${(totalPassengers / 1e6).toFixed(1)}M`} sub="Across all routes" color={COLORS.primary} icon="👥" />
              <KPICard label="Avg Occupancy" value={`${avgOccupancy}%`} sub="Seat utilization rate" color={avgOccupancy > 85 ? COLORS.danger : COLORS.success} icon="💺" />
              <KPICard label="Critical Routes" value={criticalRoutes} sub="Need immediate action" color={COLORS.danger} icon="⚠️" />
              <KPICard label="Avg Delay" value={`${avgDelay}m`} sub="Per train departure" color={avgDelay > 8 ? COLORS.warning : COLORS.success} icon="⏱️" />
              <KPICard label="High-Demand Trips" value={`${Math.round((highDemandTrips / trains.length) * 100)}%`} sub={`${highDemandTrips} trips >85% full`} color={COLORS.warning} icon="🔥" />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 24 }}>
              {/* Monthly Passengers */}
              <Card>
                <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 20 }}>Monthly Avg Passengers per Train</div>
                <ResponsiveContainer width="100%" height={260}>
                  <AreaChart data={monthlyData}>
                    <defs>
                      <linearGradient id="pg" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={COLORS.primary} stopOpacity={0.3} />
                        <stop offset="95%" stopColor={COLORS.primary} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke={COLORS.border} />
                    <XAxis dataKey="month" stroke={COLORS.muted} tick={{ fontSize: 12 }} />
                    <YAxis stroke={COLORS.muted} tick={{ fontSize: 12 }} />
                    <Tooltip content={<CustomTooltip />} />
                    <Area type="monotone" dataKey="passengers" name="Passengers" stroke={COLORS.primary} fill="url(#pg)" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </Card>

              {/* Priority Pie */}
              <Card>
                <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 16 }}>Route Priority Distribution</div>
                <ResponsiveContainer width="100%" height={180}>
                  <PieChart>
                    <Pie data={pieData} cx="50%" cy="50%" innerRadius={50} outerRadius={80} dataKey="value" paddingAngle={4}>
                      {pieData.map((_, i) => <Cell key={i} fill={pieCols[i]} />)}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center", marginTop: 8 }}>
                  {pieData.map((d, i) => (
                    <div key={i} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
                      <span style={{ width: 10, height: 10, borderRadius: "50%", background: pieCols[i], display: "inline-block" }} />
                      <span style={{ color: COLORS.muted }}>{d.name}: </span>
                      <strong>{d.value}</strong>
                    </div>
                  ))}
                </div>
              </Card>
            </div>

            {/* Route Comparison */}
            <Card>
              <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 20 }}>Route Occupancy vs Avg Delay</div>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={routeCompare} barCategoryGap="30%">
                  <CartesianGrid strokeDasharray="3 3" stroke={COLORS.border} />
                  <XAxis dataKey="route" stroke={COLORS.muted} tick={{ fontSize: 10 }} interval={0} angle={-15} textAnchor="end" height={50} />
                  <YAxis yAxisId="left" stroke={COLORS.muted} tick={{ fontSize: 12 }} />
                  <YAxis yAxisId="right" orientation="right" stroke={COLORS.warning} tick={{ fontSize: 12 }} />
                  <Tooltip content={<CustomTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar yAxisId="left" dataKey="occupancy" name="Occupancy %" fill={COLORS.primary} radius={[4, 4, 0, 0]} />
                  <Bar yAxisId="right" dataKey="delay" name="Avg Delay (min)" fill={COLORS.warning} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </Card>

            {/* Weekend vs Weekday */}
            <Card>
              <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 20 }}>Avg Passengers by Day of Week</div>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={weekdayData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={COLORS.border} />
                  <XAxis dataKey="day" stroke={COLORS.muted} tick={{ fontSize: 12 }} />
                  <YAxis stroke={COLORS.muted} tick={{ fontSize: 12 }} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="avg" name="Avg Passengers" radius={[6, 6, 0, 0]}>
                    {weekdayData.map((d, i) => (
                      <Cell key={i} fill={i >= 5 ? COLORS.secondary : COLORS.primary} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
              <div style={{ display: "flex", gap: 20, marginTop: 12, fontSize: 12 }}>
                <span style={{ color: COLORS.primary }}>■ Weekday</span>
                <span style={{ color: COLORS.secondary }}>■ Weekend (+~25% demand)</span>
              </div>
            </Card>
          </div>
        )}

        {/* ── DEMAND ANALYSIS TAB ── */}
        {activeTab === "demand" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16 }}>
              <KPICard label="Peak Season" value="Dec–Jan" sub="+40% demand surge" color={COLORS.danger} icon="❄️" />
              <KPICard label="Holiday Multiplier" value="×1.45" sub="vs average day" color={COLORS.warning} icon="🎉" />
              <KPICard label="Weekend Uplift" value="+25%" sub="Sat/Sun vs Mon–Fri" color={COLORS.primary} icon="📅" />
            </div>

            {/* Occupancy Distribution */}
            <Card>
              <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 20 }}>Occupancy Distribution (All Routes)</div>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={occupancyDist}>
                  <CartesianGrid strokeDasharray="3 3" stroke={COLORS.border} />
                  <XAxis dataKey="range" stroke={COLORS.muted} tick={{ fontSize: 12 }} />
                  <YAxis stroke={COLORS.muted} tick={{ fontSize: 12 }} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="count" name="No. of Trips" radius={[6, 6, 0, 0]}>
                    {occupancyDist.map((d, i) => {
                      const colors = [COLORS.success, COLORS.primary, COLORS.warning, COLORS.secondary, COLORS.danger];
                      return <Cell key={i} fill={colors[i]} />;
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
              <div style={{ display: "flex", gap: 16, marginTop: 12, fontSize: 12, flexWrap: "wrap" }}>
                {[["0–50%", COLORS.success, "Underutilized"], ["51–70%", COLORS.primary, "Healthy"], ["71–85%", COLORS.warning, "Busy"], ["86–95%", COLORS.secondary, "Crowded"], ["96–100%", COLORS.danger, "Overcrowded"]].map(([r, c, l]) => (
                  <span key={r} style={{ color: c }}>■ {r} <span style={{ color: COLORS.muted }}>({l})</span></span>
                ))}
              </div>
            </Card>

            {/* Route-wise breakdown */}
            <Card>
              <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 20 }}>Route-wise Demand Summary</div>
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ borderBottom: `2px solid ${COLORS.border}` }}>
                      {["Route", "Avg Passengers", "Avg Occupancy", "Peak Days %", "Avg Coaches", "Avg Delay", "Priority"].map((h) => (
                        <th key={h} style={{ padding: "10px 16px", textAlign: "left", color: COLORS.muted, fontWeight: 600, whiteSpace: "nowrap" }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {recommendations.map((r, i) => (
                      <tr key={i} style={{ borderBottom: `1px solid ${COLORS.border}` }}>
                        <td style={{ padding: "12px 16px", fontWeight: 600 }}>{r.route}</td>
                        <td style={{ padding: "12px 16px" }}>{r.avgPassengers.toLocaleString()}</td>
                        <td style={{ padding: "12px 16px" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                            <div style={{ flex: 1, background: COLORS.border, borderRadius: 4, height: 6 }}>
                              <div style={{ width: `${r.avgOcc}%`, height: "100%", borderRadius: 4, background: r.avgOcc > 85 ? COLORS.danger : r.avgOcc > 70 ? COLORS.warning : COLORS.success }} />
                            </div>
                            <span>{r.avgOcc}%</span>
                          </div>
                        </td>
                        <td style={{ padding: "12px 16px" }}>{r.highDemandPct}%</td>
                        <td style={{ padding: "12px 16px" }}>{r.avgCoaches}</td>
                        <td style={{ padding: "12px 16px", color: r.avgDelay > 8 ? COLORS.danger : COLORS.muted }}>{r.avgDelay} min</td>
                        <td style={{ padding: "12px 16px" }}><PriorityBadge p={r.priority} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            {/* Monthly multi-metric */}
            <Card>
              <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 20 }}>Monthly Occupancy & Delay Trends</div>
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={monthlyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={COLORS.border} />
                  <XAxis dataKey="month" stroke={COLORS.muted} tick={{ fontSize: 12 }} />
                  <YAxis stroke={COLORS.muted} tick={{ fontSize: 12 }} />
                  <Tooltip content={<CustomTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line type="monotone" dataKey="occupancy" name="Occupancy %" stroke={COLORS.primary} strokeWidth={2} dot={{ r: 4 }} />
                  <Line type="monotone" dataKey="delay" name="Avg Delay (min)" stroke={COLORS.warning} strokeWidth={2} dot={{ r: 4 }} strokeDasharray="5 5" />
                </LineChart>
              </ResponsiveContainer>
            </Card>
          </div>
        )}

        {/* ── FORECAST TAB ── */}
        {activeTab === "forecast" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            <div style={{
              background: `linear-gradient(135deg, #1E1B4B, #111827)`,
              border: `1px solid ${COLORS.accent}`, borderRadius: 16, padding: 20
            }}>
              <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 8 }}>
                <span style={{ fontSize: 24 }}>🔮</span>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>ML Demand Forecasting</div>
                  <div style={{ color: COLORS.muted, fontSize: 13 }}>Linear regression trained on 120 days of historical data · Projecting 30 days ahead</div>
                </div>
              </div>
              <div style={{ display: "flex", gap: 24, marginTop: 8 }}>
                {[
                  ["Model", "Linear Regression"],
                  ["Training Window", "120 days"],
                  ["Forecast Horizon", "30 days"],
                  ["Features", "Day-of-week, month, holiday"],
                ].map(([k, v]) => (
                  <div key={k}>
                    <div style={{ color: COLORS.muted, fontSize: 11 }}>{k}</div>
                    <div style={{ fontWeight: 600, fontSize: 13, color: COLORS.accent }}>{v}</div>
                  </div>
                ))}
              </div>
            </div>

            <Card>
              <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 20 }}>Passenger Demand Forecast — Avg per Train per Day</div>
              <ResponsiveContainer width="100%" height={320}>
                <AreaChart data={forecastChartData}>
                  <defs>
                    <linearGradient id="ag" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={COLORS.primary} stopOpacity={0.3} />
                      <stop offset="95%" stopColor={COLORS.primary} stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="fg" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={COLORS.accent} stopOpacity={0.3} />
                      <stop offset="95%" stopColor={COLORS.accent} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={COLORS.border} />
                  <XAxis dataKey="date" stroke={COLORS.muted} tick={{ fontSize: 11 }} interval={6} />
                  <YAxis stroke={COLORS.muted} tick={{ fontSize: 12 }} />
                  <Tooltip content={<CustomTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Area type="monotone" dataKey="actual" name="Historical Avg" stroke={COLORS.primary} fill="url(#ag)" strokeWidth={2} connectNulls={false} />
                  <Area type="monotone" dataKey="predicted" name="Forecast" stroke={COLORS.accent} fill="url(#fg)" strokeWidth={2} strokeDasharray="6 3" connectNulls={false} />
                </AreaChart>
              </ResponsiveContainer>
            </Card>

            {/* Next 7-day forecast table */}
            <Card>
              <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 16 }}>Next 7 Days — Predicted Demand & Recommendations</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 12 }}>
                {forecast.slice(0, 7).map((d, i) => {
                  const dateObj = new Date(d.date);
                  const dow = dateObj.getDay();
                  const isWE = dow === 0 || dow === 6;
                  const level = d.predicted > 550 ? "HIGH" : d.predicted > 430 ? "MEDIUM" : "LOW";
                  const cfg = PRIORITY_CONFIG[level === "HIGH" ? "CRITICAL" : level === "MEDIUM" ? "HIGH" : "LOW"];
                  return (
                    <div key={i} style={{
                      background: cfg.bg, border: `1px solid ${cfg.border}`,
                      borderRadius: 12, padding: 14, textAlign: "center"
                    }}>
                      <div style={{ color: cfg.text, fontSize: 11, fontWeight: 700, marginBottom: 4 }}>
                        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][dow]}
                      </div>
                      <div style={{ color: "#fff", fontSize: 18, fontWeight: 800, fontFamily: "monospace" }}>
                        {d.predicted}
                      </div>
                      <div style={{ color: cfg.text, fontSize: 10, marginTop: 4 }}>
                        {isWE ? "⚡ Weekend" : "Regular"}
                      </div>
                      <div style={{ color: cfg.text, fontSize: 10, marginTop: 6, fontWeight: 600 }}>
                        {level}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>

            {/* Peak windows */}
            <Card>
              <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 16 }}>Predicted High-Demand Windows</div>
              {[
                { period: "Weekends (Sat–Sun)", impact: "High", action: "Deploy 2–3 extra coaches; reserve trains on standby", icon: "🗓️" },
                { period: "Public Holidays", impact: "Critical", action: "Maximum train composition + advance booking enforcement", icon: "🎉" },
                { period: "December–January", impact: "Critical", action: "Winter surge — increase fleet by 20%, extend platform capacity", icon: "❄️" },
                { period: "July–August", impact: "Medium", action: "Monitor — moderate uplift expected", icon: "☀️" },
              ].map((w, i) => (
                <div key={i} style={{
                  display: "flex", alignItems: "center", gap: 16, padding: 14,
                  borderRadius: 10, border: `1px solid ${COLORS.border}`, marginBottom: 10
                }}>
                  <span style={{ fontSize: 24 }}>{w.icon}</span>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600 }}>{w.period}</div>
                    <div style={{ color: COLORS.muted, fontSize: 12, marginTop: 2 }}>{w.action}</div>
                  </div>
                  <PriorityBadge p={w.impact === "Critical" ? "CRITICAL" : w.impact === "High" ? "HIGH" : "MEDIUM"} />
                </div>
              ))}
            </Card>
          </div>
        )}

        {/* ── PLATFORM TAB ── */}
        {activeTab === "platform" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 16 }}>
              <KPICard label="Total Platforms" value="8" sub="Across all stations" color={COLORS.primary} icon="🚉" />
              <KPICard label="Most Loaded" value={`P${platformStats.sort((a, b) => b.count - a.count)[0].platform}`} sub={`${platformStats[0].count} trips`} color={COLORS.danger} icon="⚠️" />
              <KPICard label="Avg Delay/Platform" value={`${Math.round(platformStats.reduce((s, p) => s + p.avgDelay, 0) / platformStats.length)}m`} sub="Average departure delay" color={COLORS.warning} icon="⏱️" />
              <KPICard label="Ideal Utilization" value="12.5%" sub="Equal share per platform" color={COLORS.success} icon="⚖️" />
            </div>

            <Card>
              <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 20 }}>Platform Trip Load Distribution</div>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={platformStats.sort((a, b) => a.platform - b.platform)}>
                  <CartesianGrid strokeDasharray="3 3" stroke={COLORS.border} />
                  <XAxis dataKey="platform" stroke={COLORS.muted} tick={{ fontSize: 12 }} tickFormatter={(v) => `Platform ${v}`} />
                  <YAxis stroke={COLORS.muted} tick={{ fontSize: 12 }} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="count" name="Total Trips" radius={[6, 6, 0, 0]}>
                    {platformStats.map((p, i) => (
                      <Cell key={i} fill={COLORS.chartColors[i % COLORS.chartColors.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </Card>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
              <Card>
                <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 20 }}>Avg Delay per Platform (min)</div>
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={platformStats.sort((a, b) => a.platform - b.platform)} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke={COLORS.border} />
                    <XAxis type="number" stroke={COLORS.muted} tick={{ fontSize: 11 }} />
                    <YAxis dataKey="platform" type="category" stroke={COLORS.muted} tick={{ fontSize: 12 }} tickFormatter={(v) => `P${v}`} />
                    <Tooltip content={<CustomTooltip />} />
                    <Bar dataKey="avgDelay" name="Avg Delay (min)" radius={[0, 6, 6, 0]}>
                      {platformStats.map((p, i) => (
                        <Cell key={i} fill={p.avgDelay > 8 ? COLORS.danger : p.avgDelay > 5 ? COLORS.warning : COLORS.success} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </Card>

              <Card>
                <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 16 }}>Platform Optimization Insights</div>
                {platformStats.sort((a, b) => b.count - a.count).slice(0, 4).map((p) => (
                  <div key={p.platform} style={{
                    borderRadius: 10, border: `1px solid ${COLORS.border}`,
                    padding: 14, marginBottom: 10
                  }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                      <div style={{ fontWeight: 700 }}>Platform {p.platform}</div>
                      <span style={{ color: COLORS.muted, fontSize: 12 }}>{p.count} trips</span>
                    </div>
                    <div style={{ background: COLORS.border, borderRadius: 4, height: 6, marginBottom: 8 }}>
                      <div style={{
                        width: `${Math.min(100, (p.count / Math.max(...platformStats.map(x => x.count))) * 100)}%`,
                        height: "100%", borderRadius: 4, background: COLORS.primary
                      }} />
                    </div>
                    <div style={{ fontSize: 12, color: COLORS.muted }}>
                      {p.avgDelay > 8
                        ? "⚠️ High delay — consider reducing concurrent departures"
                        : p.count > trains.length / 6
                        ? "📋 Overloaded — redistribute some routes to adjacent platforms"
                        : "✅ Well-balanced utilization"
                      }
                    </div>
                  </div>
                ))}
              </Card>
            </div>
          </div>
        )}

        {/* ── RECOMMENDATIONS TAB ── */}
        {activeTab === "recommendations" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            {/* Filter */}
            <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
              <span style={{ color: COLORS.muted, fontSize: 13 }}>Filter by priority:</span>
              {["ALL", "CRITICAL", "HIGH", "MEDIUM", "LOW"].map((p) => (
                <button key={p} onClick={() => setFilterPriority(p)} style={{
                  background: filterPriority === p ? (p === "ALL" ? COLORS.primary : PRIORITY_CONFIG[p]?.badge || COLORS.primary) : COLORS.card,
                  color: filterPriority === p ? "#fff" : COLORS.muted,
                  border: `1px solid ${COLORS.border}`, borderRadius: 8, padding: "6px 14px",
                  cursor: "pointer", fontSize: 12, fontWeight: 600
                }}>{p}</button>
              ))}
            </div>

            {filteredRecs.map((r, i) => {
              const cfg = PRIORITY_CONFIG[r.priority];
              return (
                <div key={i} style={{
                  background: cfg.bg, border: `1px solid ${cfg.border}`,
                  borderRadius: 16, padding: 24
                }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 16 }}>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
                        <PriorityBadge p={r.priority} />
                        <span style={{ fontWeight: 700, fontSize: 17, color: "#fff" }}>{r.route}</span>
                      </div>
                      <div style={{ color: cfg.text, fontSize: 13 }}>Route ID: {r.routeId}</div>
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 16, textAlign: "center" }}>
                      {[
                        ["Avg Occupancy", `${r.avgOcc}%`],
                        ["Avg Passengers", r.avgPassengers.toLocaleString()],
                        ["High-Demand Days", `${r.highDemandPct}%`],
                        ["Avg Delay", `${r.avgDelay}m`],
                      ].map(([k, v]) => (
                        <div key={k}>
                          <div style={{ color: cfg.text, fontSize: 10, opacity: 0.8 }}>{k}</div>
                          <div style={{ color: "#fff", fontWeight: 700, fontSize: 16, fontFamily: "monospace" }}>{v}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Occupancy Bar */}
                  <div style={{ marginBottom: 16 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                      <span style={{ color: cfg.text, fontSize: 12 }}>Seat Occupancy</span>
                      <span style={{ color: "#fff", fontWeight: 700 }}>{r.avgOcc}%</span>
                    </div>
                    <div style={{ background: "rgba(0,0,0,0.3)", borderRadius: 6, height: 10 }}>
                      <div style={{
                        width: `${r.avgOcc}%`, height: "100%", borderRadius: 6,
                        background: r.avgOcc > 85 ? COLORS.danger : r.avgOcc > 70 ? COLORS.warning : COLORS.success
                      }} />
                    </div>
                  </div>

                  {/* Action Items */}
                  <div>
                    <div style={{ color: cfg.text, fontSize: 12, fontWeight: 700, marginBottom: 10, textTransform: "uppercase", letterSpacing: 1 }}>
                      📋 Recommended Actions
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {r.recommendations.map((rec, j) => (
                        <div key={j} style={{
                          display: "flex", alignItems: "flex-start", gap: 10,
                          background: "rgba(0,0,0,0.2)", borderRadius: 8, padding: "10px 14px"
                        }}>
                          <span style={{ color: cfg.border, marginTop: 1 }}>→</span>
                          <span style={{ color: "#fff", fontSize: 13 }}>{rec}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {r.additionalCoaches > 0 && (
                    <div style={{
                      marginTop: 14, background: "rgba(0,0,0,0.3)", borderRadius: 10, padding: 14,
                      display: "flex", alignItems: "center", gap: 12
                    }}>
                      <span style={{ fontSize: 24 }}>🚃</span>
                      <div>
                        <div style={{ color: "#fff", fontWeight: 700 }}>Coach Allocation Recommendation</div>
                        <div style={{ color: cfg.text, fontSize: 13 }}>
                          Current avg: <strong>{r.avgCoaches} coaches</strong> →
                          Recommended: <strong style={{ color: COLORS.primary }}>{r.avgCoaches + r.additionalCoaches} coaches</strong>
                          <span style={{ marginLeft: 8, color: COLORS.success }}>+{r.additionalCoaches} additional</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* ── RAW DATA TAB ── */}
        {activeTab === "data" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ color: COLORS.muted, fontSize: 13 }}>Showing 50 of {trains.length.toLocaleString()} records</div>
              <select
                value={selectedRoute}
                onChange={(e) => setSelectedRoute(e.target.value)}
                style={{
                  background: COLORS.card, color: COLORS.text, border: `1px solid ${COLORS.border}`,
                  borderRadius: 8, padding: "8px 14px", fontSize: 13
                }}
              >
                <option value="ALL">All Routes</option>
                {routes.map((r) => <option key={r.id} value={r.id}>{r.src} → {r.dst}</option>)}
              </select>
            </div>
            <Card style={{ padding: 0, overflow: "hidden" }}>
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                  <thead>
                    <tr style={{ background: "#161D2E" }}>
                      {["Train ID", "Route", "Date", "Passengers", "Coaches", "Capacity", "Occupancy", "Platform", "Delay (min)", "Weekend", "Holiday"].map((h) => (
                        <th key={h} style={{ padding: "12px 14px", textAlign: "left", color: COLORS.muted, fontWeight: 600, whiteSpace: "nowrap", borderBottom: `1px solid ${COLORS.border}` }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {trains
                      .filter((t) => selectedRoute === "ALL" || t.routeId === selectedRoute)
                      .slice(0, 50)
                      .map((t, i) => (
                        <tr key={i} style={{ borderBottom: `1px solid ${COLORS.border}` }}>
                          <td style={{ padding: "10px 14px", fontFamily: "monospace", color: COLORS.primary }}>{t.trainId}</td>
                          <td style={{ padding: "10px 14px", fontWeight: 600, whiteSpace: "nowrap" }}>{t.route}</td>
                          <td style={{ padding: "10px 14px", color: COLORS.muted }}>{t.date}</td>
                          <td style={{ padding: "10px 14px" }}>{t.passengers.toLocaleString()}</td>
                          <td style={{ padding: "10px 14px" }}>{t.coaches}</td>
                          <td style={{ padding: "10px 14px", color: COLORS.muted }}>{t.capacity.toLocaleString()}</td>
                          <td style={{ padding: "10px 14px" }}>
                            <span style={{
                              color: t.occupancy > 85 ? COLORS.danger : t.occupancy > 70 ? COLORS.warning : COLORS.success,
                              fontWeight: 700
                            }}>{t.occupancy}%</span>
                          </td>
                          <td style={{ padding: "10px 14px" }}>P{t.platform}</td>
                          <td style={{ padding: "10px 14px", color: t.delay > 8 ? COLORS.danger : COLORS.muted }}>{t.delay}</td>
                          <td style={{ padding: "10px 14px" }}>{t.isWeekend ? "✅" : "—"}</td>
                          <td style={{ padding: "10px 14px" }}>{t.isHoliday ? "🎉" : "—"}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        )}
      </div>

      {/* Footer */}
      <div style={{
        borderTop: `1px solid ${COLORS.border}`, padding: "16px 32px",
        display: "flex", justifyContent: "space-between", alignItems: "center",
        color: COLORS.muted, fontSize: 12
      }}>
        <span>RailSmart Planner · Smart Railway Resource Planning System · Hackathon 2024</span>
        <span>Synthetic dataset · 8 routes · 120 days · {trains.length.toLocaleString()} trips · Linear Regression Forecasting</span>
      </div>
    </div>
  );
}
