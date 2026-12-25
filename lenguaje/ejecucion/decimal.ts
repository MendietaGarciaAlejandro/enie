import { ErrorEjecucion } from "./errores.ts";

const POTENCIAS = Array.from({ length: 41 }, (_, i) => 10n ** BigInt(i));
const diez = (n: number) => POTENCIAS[n] ?? 10n ** BigInt(n);
const abs = (n: bigint) => (n < 0n ? -n : n);
/** Decimales que se conservan en una división que no es exacta. */
const PRECISION = 20;

/** División redondeando la mitad hacia fuera (2,5 → 3), como en una factura. */
function dividirRedondeando(a: bigint, b: bigint): bigint {
  const q = a / b, r = a - q * b;
  return abs(r) * 2n < abs(b) ? q : (a < 0n) === (b < 0n) ? q + 1n : q - 1n;
}

/** Número decimal exacto: `n / 10^escala`. */
export class Decimal {
  readonly n: bigint;
  readonly escala: number;
  constructor(n: bigint, escala: number) { this.n = n; this.escala = escala; }

  static leer(s: string): Decimal | undefined {
    // Un número con millones de cifras, que solo puede venir de fuera y con mala idea, pararía el programa.
    if (s.length > 10_000) return undefined;
    const m = /^\s*([+-]?)(\d+)(?:\.(\d*))?(?:[eE]([+-]?\d{1,3}))?\s*$/.exec(s);
    if (!m) return undefined;
    const frac = m[3] ?? "";
    let n = BigInt(m[2] + frac), escala = frac.length - Number(m[4] ?? 0);
    if (escala < 0) { n *= diez(-escala); escala = 0; }
    return new Decimal(m[1] === "-" ? -n : n, escala);
  }

  private a(escala: number): bigint { return escala === this.escala ? this.n : this.n * diez(escala - this.escala); }
  private static con(a: Decimal, b: Decimal, f: (x: bigint, y: bigint) => bigint): Decimal {
    const e = Math.max(a.escala, b.escala);
    return new Decimal(f(a.a(e), b.a(e)), e);
  }
  mas(b: Decimal): Decimal { return Decimal.con(this, b, (x, y) => x + y); }
  menos(b: Decimal): Decimal { return Decimal.con(this, b, (x, y) => x - y); }
  por(b: Decimal): Decimal { return new Decimal(this.n * b.n, this.escala + b.escala); }
  entre(b: Decimal): Decimal {
    if (b.n === 0n) throw new ErrorEjecucion("No se puede dividir entre cero");
    const e = Math.max(PRECISION, this.escala);
    return new Decimal(dividirRedondeando(this.n * diez(e + b.escala - this.escala), b.n), e).simple(Math.max(this.escala, b.escala));
  }
  resto(b: Decimal): Decimal {
    if (b.n === 0n) throw new ErrorEjecucion("No se puede dividir entre cero");
    return Decimal.con(this, b, (x, y) => x % y);
  }
  elevado(b: Decimal): Decimal {
    const e = b.simple(0);
    if (e.escala || e.n < 0n || e.n > 10000n) throw new ErrorEjecucion("Un Decimal solo se puede elevar a un entero entre 0 y 10000");
    return new Decimal(this.n ** e.n, this.escala * Number(e.n));
  }
  negado(): Decimal { return new Decimal(-this.n, this.escala); }
  comparar(b: Decimal): number {
    const e = Math.max(this.escala, b.escala), x = this.a(e), y = b.a(e);
    return x < y ? -1 : x > y ? 1 : 0;
  }
  redondear(decimales: number): Decimal {
    return decimales >= this.escala ? this : new Decimal(dividirRedondeando(this.n, diez(this.escala - decimales)), decimales);
  }
  /** Quita ceros finales, dejando al menos `minimo` decimales. */
  simple(minimo: number): Decimal {
    let { n, escala } = this;
    while (escala > minimo && n % 10n === 0n) { n /= 10n; escala--; }
    return new Decimal(n, escala);
  }
  fijo(decimales: number): string {
    const r = this.redondear(decimales);
    return new Decimal(r.a(decimales), decimales).toString();
  }
  toString(): string {
    const s = abs(this.n).toString().padStart(this.escala + 1, "0");
    const corte = s.length - this.escala;
    return (this.n < 0n ? "-" : "") + s.slice(0, corte) + (this.escala ? `.${s.slice(corte)}` : "");
  }
  toJSON(): string { return this.toString(); }
}
