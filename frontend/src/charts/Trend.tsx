import { Scope, type Source } from "../components/Scope";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

type Props = {
  source: Source;
  window: string;
  data: Record<string, any>[];
  axis: string;
  actual: string;
  prediction?: string;
  unit: string;
  name?: string;
  height?: number;
  tick: (value: any) => string;
  label?: (value: any) => string;
  timeScale?: boolean;
};
export default function Trend({
  source,
  window,
  data,
  axis,
  actual,
  prediction,
  unit,
  name = "Actual",
  height = 248,
  tick,
  label = String,
  timeScale = false,
}: Props) {
  // Keep the reported samples intact. Predictions are only drawn where the API supplied them.
  const sparse = data.filter((row) => row[actual] != null).length < 3;
  let end = data.length - 1;
  while (end >= 0 && data[end][actual] == null) end--;
  return (
    <div className="trend">
      <Scope source={source} window={window} />
      <div className="legend">
        <span>
          {name} ({unit})
        </span>
        {prediction && (
          <span>
            {prediction === "forecast" ? "Predicted" : prediction} ({unit})
          </span>
        )}
      </div>
      <ResponsiveContainer width="100%" height={height} minWidth={0}>
        <LineChart
          data={data}
          margin={{ top: 12, right: 20, bottom: 0, left: 0 }}
          title={name + " in " + unit}
        >
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis
            dataKey={axis}
            tick={{ fill: "var(--secondary)", fontFamily: "var(--mono)" }}
            minTickGap={28}
            tickFormatter={tick}
            tickLine={false}
            tickMargin={9}
            axisLine={{ stroke: "var(--border)" }}
            height={34}
            {...(timeScale
              ? {
                  type: "number" as const,
                  domain: ["dataMin", "dataMax"],
                  scale: "time" as const,
                }
              : {})}
          />
          <YAxis
            tick={{ fill: "var(--secondary)", fontFamily: "var(--mono)" }}
            width={48}
            axisLine={false}
            tickLine={false}
            tickMargin={8}
            tickFormatter={(v) => Number(v.toPrecision(4)).toString()}
          />
          <Tooltip
            isAnimationActive={false}
            labelFormatter={(v) => label(v)}
            formatter={(v) =>
              Number(v).toLocaleString("en-GB", { maximumFractionDigits: 4 }) +
              " " +
              unit
            }
            cursor={{ stroke: "var(--muted)", strokeDasharray: "3 3" }}
          />
          <Line
            name={name}
            dataKey={actual}
            stroke="var(--actual)"
            strokeWidth={2.4}
            isAnimationActive={false}
            dot={
              timeScale
                ? ({ cx, cy, index }) => {
                    const isolated =
                      data[index - 1]?.[actual] == null &&
                      data[index + 1]?.[actual] == null;
                    return (
                      <circle
                        key={index}
                        cx={cx}
                        cy={cy}
                        r={
                          data[index]?.[actual] != null &&
                          (sparse || isolated || index === end)
                            ? 4
                            : 0
                        }
                        fill="var(--actual)"
                        stroke="var(--surface)"
                        strokeWidth={1.5}
                      />
                    );
                  }
                : sparse
                  ? { r: 3 }
                  : false
            }
            activeDot={{ r: 4 }}
          />
          {prediction && (
            <Line
              name={prediction === "forecast" ? "Predicted" : prediction}
              dataKey={prediction}
              stroke="var(--predicted)"
              strokeWidth={2.2}
              strokeDasharray="6 4"
              dot={sparse || timeScale ? { r: 2 } : false}
              activeDot={{ r: 4 }}
              isAnimationActive={false}
            />
          )}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
