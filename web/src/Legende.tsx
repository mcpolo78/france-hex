import { fmt } from "./data";
import { nodataOf, rgb, TERRAIN, zeroOf, type Scale } from "./color";

type Props = {
  titre: string;
  unit?: string;
  scale: Scale | null; // null : lentille Terrain
  hover: number | null;
  setHover: (i: number | null) => void;
  light: boolean;
};

/** Légende en bande dégradée posée sur la carte. Survoler une classe isole ses cases. */
export default function Legende({ titre, unit, scale, hover, setHover, light }: Props) {
  const segs = scale
    ? scale.classes.map((c) => ({ color: rgb(c.color), from: c.from, to: c.to, label: `${fmt(c.from)} à ${fmt(c.to)}` }))
    : TERRAIN.map((t, i) => ({ color: rgb(t.color), from: i ? TERRAIN[i - 1].max : 0, to: t.max, label: t.label }));
  const ticks = segs.slice(0, -1).map((s) => s.to);

  return (
    <div className="legende" onPointerLeave={() => setHover(null)}>
      <div className="legende-titre">
        {titre}{unit && <span className="muted"> · {unit}</span>}
      </div>
      <div className="legende-ligne">
        {scale?.zeroClass && (
          <div className={`legende-extra ${hover === -1 ? "on" : ""}`} onPointerEnter={() => setHover(-1)}>
            <span style={{ background: rgb(zeroOf(light)) }} />0
          </div>
        )}
        <div className="legende-bande">
          <div className="legende-cases">
            {segs.map((s, i) => (
              <span key={i} title={s.label} className={hover === i ? "on" : hover !== null ? "off" : ""}
                style={{ background: s.color }} onPointerEnter={() => setHover(i)} />
            ))}
          </div>
          <div className="legende-ticks">
            {ticks.map((t, i) => (
              <span key={i} style={{ left: `${((i + 1) / segs.length) * 100}%` }}>{fmt(t)}</span>
            ))}
          </div>
        </div>
        <div className="legende-extra">
          <span style={{ background: rgb(nodataOf(light)), outline: "1px solid var(--border)" }} />n.d.
        </div>
      </div>
    </div>
  );
}
