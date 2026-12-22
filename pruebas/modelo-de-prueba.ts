/**
 * Un modelo diminuto con las mismas entradas y salidas que el que separa los instrumentos: da la mezcla entera como cada parte.
 * Así se prueba todo el camino, con el motor de verdad, sin descargar 166 MB. Está escrito en el formato de ONNX, que es protobuf.
 */
const varint = (n: number): number[] => { const r: number[] = []; for (; n > 127; n = Math.floor(n / 128)) r.push((n % 128) | 128); return [...r, n]; };
const numero = (campo: number, n: number): number[] => [...varint(campo * 8), ...varint(n)];
const dentro = (campo: number, x: number[] | string): number[] => { const b = typeof x === "string" ? [...Buffer.from(x)] : x; return [...varint(campo * 8 + 2), ...varint(b.length), ...b]; };
const forma = (nombre: string, dims: number[]) => [...dentro(1, nombre), ...dentro(2, dentro(1, [...numero(1, 1), ...dentro(2, dims.flatMap((d) => dentro(1, numero(1, d))))]))];
const N = 343_980;
export const modeloDePrueba = (): Buffer => Buffer.from([
  ...numero(1, 8), ...dentro(8, numero(2, 13)),
  ...dentro(7, [
    ...dentro(1, [...dentro(1, "mix"), ...dentro(1, "ejes"), ...dentro(2, "una"), ...dentro(4, "Unsqueeze")]),
    ...dentro(1, [...["una", "una", "una", "una"].flatMap((x) => dentro(1, x)), ...dentro(2, "stems"), ...dentro(4, "Concat"), ...dentro(5, [...dentro(1, "axis"), ...numero(3, 1), ...numero(20, 2)])]),
    ...dentro(2, "prueba"),
    ...dentro(5, [...numero(1, 1), ...numero(2, 7), ...dentro(7, [1]), ...dentro(8, "ejes")]),
    ...dentro(11, forma("mix", [1, 2, N])), ...dentro(12, forma("stems", [1, 4, 2, N])),
  ]),
]);
