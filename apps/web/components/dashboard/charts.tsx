"use client";

import { useId } from "react";
import { Area, AreaChart, Bar, CartesianGrid, Cell, ComposedChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { clock, day } from "../../lib/monitoring/format";
import type { MetricPoint, Range, Status } from "../../lib/monitoring/types";

type Series = {
  key: Exclude<keyof MetricPoint, "at">;
  label: string;
  color: string;
  kind?: "bar";
};

const tooltipStyle = {
  backgroundColor: "var(--panel)",
  borderColor: "var(--border)",
  borderRadius: "9px",
  color: "var(--ink)",
  fontSize: "12px",
};

export function TrendChart({ title, points, range, series, unit, domain }:
  { title: string; points: MetricPoint[]; range: Range; series: Series[]; unit: string; domain?: [number, number] }) {
  const id = useId().replace(/[^\w-]/g, "");
  const dateFormat = range === "1h" || range === "24h" ? clock : day;
  return <div className="chart-plot" aria-label={title}>
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <ComposedChart data={points} accessibilityLayer margin={{ left: -5, right: 8, top: 13, bottom: 0 }}>
        <defs>{series.map((item) => <linearGradient key={item.key} id={id + item.key} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={item.color} stopOpacity={0.22} /><stop offset="100%" stopColor={item.color} stopOpacity={0.015} />
        </linearGradient>)}</defs>
        <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 4" />
        <XAxis dataKey="at" axisLine={false} tickLine={false} minTickGap={36} tickMargin={11}
          tick={{ fill: "var(--muted)", fontSize: 11 }} tickFormatter={(value: string) => dateFormat.format(new Date(value))} />
        <YAxis axisLine={false} tickLine={false} width={49} tickCount={5} domain={domain} allowDecimals={unit === "%"}
          tick={{ fill: "var(--muted)", fontSize: 10 }} tickFormatter={(value: number) => value + unit} />
        <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: "var(--ink)" }} cursor={{ stroke: "var(--muted)", fill: "var(--hover)" }}
          labelFormatter={(value) => dateFormat.format(new Date(String(value))) + " UTC"}
          formatter={(value, name) => [String(value) + unit, name]} />
        {series.map((item) => item.kind === "bar"
          ? <Bar key={item.key} dataKey={item.key} name={item.label} fill={item.color} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
          : <Area key={item.key} type="monotone" dataKey={item.key} name={item.label} stroke={item.color} strokeWidth={2.5}
              fill={"url(#" + id + item.key + ")"} dot={points.filter((point) => point[item.key] !== null).length < 2} activeDot={{ r: 4 }} isAnimationActive={false} />)}
      </ComposedChart>
    </ResponsiveContainer>
  </div>;
}

export const colors: Record<Status, string> = {
  Healthy: "var(--green)", Degraded: "var(--amber)", Down: "var(--red)", Pending: "var(--subtle)",
};

export function AvailabilityChart({ counts }: { counts: { name: Status; value: number }[] }) {
  const total = counts.reduce((sum, item) => sum + item.value, 0);
  return <div className="availability-visual">
    <div className="donut-chart">
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <PieChart accessibilityLayer>
          <Pie data={total ? counts.filter((item) => item.value) : [{ name: "Pending", value: 1 }]}
            dataKey="value" nameKey="name" innerRadius="75%" outerRadius="92%" paddingAngle={total ? 4 : 0}
            stroke="none" cornerRadius={3} isAnimationActive={false}>
            {counts.filter((item) => item.value || (!total && item.name === "Pending")).map((item) => <Cell key={item.name} fill={colors[item.name]} />)}
          </Pie>
          {total > 0 && <Tooltip contentStyle={tooltipStyle} itemStyle={{ color: "var(--ink)" }} />}
        </PieChart>
      </ResponsiveContainer>
      <div className="donut-center"><strong>{total}</strong><span>Services</span></div>
    </div>
    <ul className="availability-legend">
      {counts.map(({ name, value }) => <li key={name}><i style={{ backgroundColor: colors[name] }} />{name}<strong>{value}</strong></li>)}
    </ul>
  </div>;
}

export function Sparkline({ points }: { points: MetricPoint[] }) {
  return <div className="hero-spark" aria-hidden="true"><ResponsiveContainer width="100%" height="100%" minWidth={0}>
    <AreaChart data={points} margin={{ top: 10, right: 1, left: 1, bottom: 0 }}>
      <Area type="monotone" dataKey="latency" stroke="#58e4bc" strokeWidth={2} fill="#58e4bc" fillOpacity={0.1} isAnimationActive={false} />
    </AreaChart>
  </ResponsiveContainer></div>;
}
