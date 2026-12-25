import { ChartContainer, ChartLegendContent, ChartTooltipContent, useFormat } from 'erxes-ui';
import type * as Recharts from 'recharts';

/** One figure of each bar's days: a column, or a line across them. */
export interface Series {
  key: 'created' | 'published' | 'views' | 'average';
  /** Already translated. */
  label: string;
  color: string;
  line?: boolean;
}

export type ChartRow = { from: string } & Partial<Record<Series['key'], number>>;

export interface BarsChartProps {
  rows: ChartRow[];
  series: Series[];
  /** A bar's date under it, and in full. */
  label: (day: string) => string;
  named: (day: string) => string;
  /** The bar picked, or in focus. */
  marked?: string;
  onPick: (day: string) => void;
}

/** A series' columns, or its line. */
const markOf = ({ Bar, Line }: typeof Recharts, { key, line }: Series) =>
  line ? (
    <Line key={key} dataKey={key} stroke={`var(--color-${key})`} strokeWidth={2} dot={false} />
  ) : (
    <Bar
      key={key}
      dataKey={key}
      fill={`var(--color-${key})`}
      maxBarSize={32}
      radius={[4, 4, 0, 0]}
    />
  );

/**
 * Columns over time with recharts, a click anywhere in a column's days picking them. Out of
 * reach of the keyboard and screen readers: `PeriodChart` gives them buttons that say the same.
 */
export const BarsChart = ({
  recharts,
  rows,
  series,
  label,
  named,
  marked,
  onPick,
}: BarsChartProps & { recharts: typeof Recharts }) => {
  const { CartesianGrid, ComposedChart, Legend, ReferenceArea, Tooltip, XAxis, YAxis } = recharts;
  const format = useFormat();

  return (
    <ChartContainer
      config={Object.fromEntries(series.map(({ key, ...rest }) => [key, rest]))}
      className="aspect-auto h-56 w-full"
      aria-hidden
    >
      <ComposedChart
        responsive
        accessibilityLayer={false}
        data={rows}
        margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
        barGap={2}
      >
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="from"
          tickLine={false}
          axisLine={false}
          interval="preserveStartEnd"
          minTickGap={12}
          tickFormatter={label}
        />
        <YAxis
          allowDecimals={false}
          tickLine={false}
          axisLine={false}
          width="auto"
          tickFormatter={(value: number) => format.number(value)}
        />
        {marked && <ReferenceArea x1={marked} x2={marked} fill="var(--muted)" fillOpacity={1} />}
        <Tooltip
          content={
            <ChartTooltipContent
              labelFormatter={(day) => (typeof day === 'string' ? named(day) : day)}
            />
          }
        />
        {series.length > 1 && <Legend content={<ChartLegendContent />} />}
        {series.map((each) => markOf(recharts, each))}
        {/* The whole height of a bar's days takes the click, on top of everything: the chart's own
            click names the bar hovered, which a tap may come before. */}
        {rows.map(({ from }) => (
          <ReferenceArea
            key={from}
            x1={from}
            x2={from}
            fill="transparent"
            zIndex={1500}
            className="cursor-pointer"
            onClick={() => onPick(from)}
          />
        ))}
      </ComposedChart>
    </ChartContainer>
  );
};
