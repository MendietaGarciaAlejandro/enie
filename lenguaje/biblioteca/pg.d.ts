/** Lo que Ñ usa de la librería «pg», que no trae sus tipos. */
declare module "pg" {
  interface Consultable {
    query(consulta: { text: string; values: unknown[] }): Promise<{ rows?: Record<string, unknown>[]; rowCount: number | null }>;
  }
  interface Pool extends Consultable {
    connect(): Promise<Consultable & { release(tirar?: boolean): void }>;
    on(que: "error", f: (e: Error) => void): this;
    end(): Promise<void>;
  }
  interface Opciones {
    connectionString: string;
    max?: number;
    connectionTimeoutMillis?: number;
    allowExitOnIdle?: boolean;
    types?: { getTypeParser(oid: number, formato?: string): (texto: string) => unknown };
  }
  const pg: { Pool: new (o: Opciones) => Pool };
  export default pg;
}
