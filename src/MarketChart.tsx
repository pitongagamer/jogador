import {
  LineChart,
  Line,
  Tooltip,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from "recharts";
import { date, type Row } from "./core";
const money = (value: number) => "J$ " + Number(value).toLocaleString("pt-BR");
export default function MarketChart({
  rows,
  worth,
}: {
  rows: Row[];
  worth: number;
}) {
  let total = 1000;
  const points = [
    { label: "Início", valor: 1000 },
    ...rows.map((x: Row) => ({
      label: date(x.created),
      valor: (total += x.delta),
    })),
  ];
  return (
    <div>
      <small>Valor de mercado</small>
      <h2>{money(worth)}</h2>
      <ResponsiveContainer width="100%" height={120}>
        <LineChart data={points}>
          <XAxis hide dataKey="label" />
          <YAxis hide domain={["auto", "auto"]} />
          <Tooltip />
          <Line dataKey="valor" stroke="#238353" strokeWidth={3} />
        </LineChart>
      </ResponsiveContainer>
      <small>J$ virtuais · sem valor financeiro</small>
    </div>
  );
}
