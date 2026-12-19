/** La biblioteca ñ/osc. Lo que habla con la red está en JavaScript (ñ/motor_osc, en osc.ts). */
export const OSC = String.raw`
exportar usar "ñ/patrones"
exportar usar "ñ/motor_osc"

exportar ampliar Patrón<Sonido> {
    // En vez de sonar aquí, cada nota o golpe es un mensaje: qué suena, su volumen y los pulsos que dura.
    función por_osc(ruta: Texto, puerto: Número = 57120, equipo: Texto = "127.0.0.1"): Patrón<Sonido> {
        devolver este.con(s => {
            constante c = s.copia()
            c.por = (x, pulsos) => { osc(ruta, [x.muestra ?? x.tono, x.volumen, pulsos * x.largo], puerto, equipo) }
            devolver c
        })
    }
}
`;
