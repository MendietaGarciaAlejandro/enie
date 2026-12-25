class Punto { x: number; y: number; constructor(x: number, y: number) { this.x = x; this.y = y; } mas(o: Punto) { return new Punto(this.x + o.x, this.y + o.y); } }

/** El mismo trabajo en Ñ y en JavaScript, escrito como lo escribiría una persona en cada uno. */
export interface Caso { enie: string; js: () => unknown }

export const CASOS: Record<string, Caso> = {
  "llamadas y cuentas": {
    enie: `
función fib(n: Número): Número { devolver si n < 2 entonces n sino fib(n - 1) + fib(n - 2) }
exportar función prueba(): Número { devolver fib(30) }
`,
    js() { const fib = (n: number): number => (n < 2 ? n : fib(n - 1) + fib(n - 2)); return fib(30); },
  },
  "restos y divisiones": {
    enie: `
exportar función prueba(): Número {
    variable suma = 0
    para i en 1..3_000_000 {
        si i % 3 == 0 o i % 5 == 0 { suma += i / 2 }
    }
    devolver suma
}
`,
    js() { let s = 0; for (let i = 1; i <= 3_000_000; i++) if (i % 3 === 0 || i % 5 === 0) s += i / 2; return s; },
  },
  "leer y escribir en listas": {
    enie: `
exportar función prueba(): Número {
    constante n = 1_000_000
    constante criba = (0..n).mapear(_ => verdadero)
    variable cuántos = 0
    para i en 2..n {
        si criba[i] {
            cuántos += 1
            variable j = i * i
            mientras j <= n {
                criba[j] = falso
                j += i
            }
        }
    }
    devolver cuántos
}
`,
    js() {
      const n = 1_000_000, criba = Array.from({ length: n + 1 }, () => true);
      let c = 0;
      for (let i = 2; i <= n; i++) if (criba[i]) { c++; for (let j = i * i; j <= n; j += i) criba[j] = false; }
      return c;
    },
  },
  "listas de listas": {
    enie: `
exportar función prueba(): Número {
    constante n = 120
    constante a = (0..<n).mapear(i => (0..<n).mapear(j => i + j))
    constante b = (0..<n).mapear(i => (0..<n).mapear(j => i - j))
    variable traza = 0
    para i en 0..<n {
        para j en 0..<n {
            variable suma = 0
            para k en 0..<n { suma += a[i][k] * b[k][j] }
            si i == j { traza += suma }
        }
    }
    devolver traza
}
`,
    js() {
      const n = 120, hacer = (f: (i: number, j: number) => number) => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => f(i, j)));
      const a = hacer((i, j) => i + j), b = hacer((i, j) => i - j);
      let t = 0;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { let s = 0; for (let k = 0; k < n; k++) s += a[i][k] * b[k][j]; if (i === j) t += s; }
      return t;
    },
  },
  "estructuras y métodos": {
    enie: `
estructura Punto {
    x: Número
    y: Número
    función más(otro: Punto): Punto { devolver Punto(este.x + otro.x, este.y + otro.y) }
}
exportar función prueba(): Número {
    variable p = Punto(0, 0)
    constante paso = Punto(1, 2)
    repetir 2_000_000 veces { p = p.más(paso) }
    devolver p.x + p.y
}
`,
    js() {
      let p = new Punto(0, 0); const paso = new Punto(1, 2);
      for (let i = 0; i < 2_000_000; i++) p = p.mas(paso);
      return p.x + p.y;
    },
  },
  "recorrer, transformar y reducir": {
    enie: `
exportar función prueba(): Número {
    constante xs = 0..<300_000
    variable suma = 0
    repetir 5 veces {
        suma += xs.mapear(x => x * 2).filtrar(x => x % 3 == 0).reducir(0, (a, x) => a + x)
        para x en xs { suma += x }
    }
    devolver suma
}
`,
    js() {
      const xs = Array.from({ length: 300_000 }, (_, i) => i);
      let s = 0;
      for (let i = 0; i < 5; i++) { s += xs.map((x) => x * 2).filter((x) => x % 3 === 0).reduce((a, x) => a + x, 0); for (const x of xs) s += x; }
      return s;
    },
  },
  "funciones que reciben funciones": {
    enie: `
función aplicar(f: (Número) => Número, n: Número): Número {
    variable x = 0
    para i en 0..<n { x = f(x + i) }
    devolver x
}
exportar función prueba(): Número { devolver aplicar(x => x % 1000, 1_000_000) + aplicar(x => x - 1, 1_000_000) }
`,
    js() {
      const aplicar = (f: (x: number) => number, n: number) => { let x = 0; for (let i = 0; i < n; i++) x = f(x + i); return x; };
      return aplicar((x) => x % 1000, 1_000_000) + aplicar((x) => x - 1, 1_000_000);
    },
  },
  "textos y mapas": {
    enie: `
exportar función prueba(): Número {
    constante palabras = "la casa de la playa es la casa de todos los que pasan por la playa".dividir(" ")
    constante cuentas: Mapa<Número> = {}
    repetir 20_000 veces {
        para p en palabras { cuentas[p] = (cuentas.obtener(p) ?? 0) + 1 }
    }
    variable largo = 0
    para i en 0..<200_000 { largo += "{i}: {palabras[i % 15]}".longitud() }
    devolver cuentas["la"] + largo
}
`,
    js() {
      const ps = "la casa de la playa es la casa de todos los que pasan por la playa".split(" "), c: Record<string, number> = Object.create(null);
      for (let i = 0; i < 20_000; i++) for (const p of ps) c[p] = (c[p] ?? 0) + 1;
      let l = 0;
      for (let i = 0; i < 200_000; i++) l += `${i}: ${ps[i % 15]}`.length;
      return c.la + l;
    },
  },
  "ordenar números y textos": {
    enie: `
exportar función prueba(): Número {
    constante xs = (0..<60_000).mapear(i => (i * 7919) % 60_013)
    constante a = xs.ordenada(x => x)
    constante b = xs.parte(0, 20_000).ordenada(x => "cosa {x}")
    devolver a[10] + b[10]
}
`,
    js() {
      const xs = Array.from({ length: 60_000 }, (_, i) => (i * 7919) % 60_013), o = new Intl.Collator("es");
      const a = xs.toSorted((x, y) => x - y), b = xs.slice(0, 20_000).map((x) => [x, `cosa ${x}`] as const).sort((x, y) => o.compare(x[1], y[1])).map((x) => x[0]);
      return a[10] + b[10];
    },
  },
  "dinero con Decimal": {
    enie: `
exportar función prueba(): Número {
    variable total: Decimal = 0
    para i en 1..100_000 {
        constante base = Decimal(i) * 1.25
        total += (base * 1.21).redondear(2)
    }
    devolver Número(total)
}
`,
    // Con number, los céntimos no salen: aquí sobran 37,60 €. Para que sea exacto, enteros de los grandes.
    js() { let t = 0n; for (let i = 1; i <= 100_000; i++) t += (BigInt(i) * 125n * 121n + 50n) / 100n; return Number(t) / 100; },
  },
  "según y enumeraciones": {
    enie: `
enumeración Forma {
    Círculo(radio: Número)
    Cuadrado(lado: Número)
    Nada
}
función área(f: Forma): Número {
    devolver según f {
        Círculo(r) => 3 * r * r
        Cuadrado(l) => l * l
        Nada => 0
    }
}
exportar función prueba(): Número {
    constante fs = [Forma.Círculo(2), Forma.Cuadrado(3), Forma.Nada]
    variable suma = 0
    para i en 0..<1_500_000 { suma += área(fs[i % 3]) }
    devolver suma
}
`,
    js() {
      const fs = [{ c: "a", v: 2 }, { c: "b", v: 3 }, { c: "n", v: 0 }], area = (f: { c: string; v: number }) => { switch (f.c) { case "a": return 3 * f.v * f.v; case "b": return f.v * f.v; default: return 0; } };
      let s = 0;
      for (let i = 0; i < 1_500_000; i++) s += area(fs[i % 3]);
      return s;
    },
  },
};
